import { formaterDate } from "./ged";

// Affichage d'une échéance. Deux formes, parce que les deux endroits qui en
// parlent n'ont pas la même place :
//   - « court »  dans la colonne d'un tableau  → « Dépassée de 23 j », « Demain »
//   - « long »   dans une phrase               → « dépassée de 23 jours »
// Un retard doit se lire sans calcul mental, et le rouge reste réservé au
// dépassement pour ne pas perdre son sens.
/**
 * La date « d'aujourd'hui » qu'un composant client doit reprendre du serveur.
 *
 * Un composant rendu côté serveur puis hydraté qui calcule « Dépassée de N j »
 * avec `new Date()` compte deux fois : une fois sur le serveur (UTC), une fois
 * dans le navigateur (Paris) — à cheval sur minuit, ou d'un fuseau à l'autre,
 * N diffère, et React rejette tout l'arbre (relevé du 20/09 sur Alertes).
 * Le serveur passe donc sa date de Paris (« AAAA-MM-JJ ») ; midi local évite
 * qu'un décalage horaire ne fasse basculer le jour.
 */
export function dateDeReference(aujourdhui?: string | null): Date {
  return aujourdhui ? new Date(`${aujourdhui}T12:00:00`) : new Date();
}

export type EcheanceAffichee = {
  texte: string;
  classe: string;
  /** Vrai quand la date est passée : sert au regroupement et aux liserés. */
  depassee: boolean;
  /** Nombre de jours d'écart, négatif si dépassée. */
  jours: number;
};

export function afficherEcheance(
  echeance: string | null,
  aujourdhui: Date = new Date(),
  forme: "court" | "long" = "court"
): EcheanceAffichee | null {
  if (!echeance) return null;
  const j = new Date(new Date(aujourdhui).toDateString());
  const cible = new Date(new Date(echeance).toDateString());
  const jours = Math.round((cible.getTime() - j.getTime()) / 86400000);
  const long = forme === "long";

  if (jours < 0) {
    const n = -jours;
    return {
      texte: long
        ? `dépassée de ${n} jour${n > 1 ? "s" : ""}`
        : `Dépassée de ${n} j`,
      classe: "text-destructive",
      depassee: true,
      jours,
    };
  }
  if (jours === 0) {
    return {
      texte: long ? "à échéance aujourd'hui" : "Aujourd'hui",
      classe: "text-destructive",
      depassee: false,
      jours,
    };
  }
  if (jours === 1) {
    return {
      texte: long ? "à échéance demain" : "Demain",
      classe: "text-warning-soft-foreground",
      depassee: false,
      jours,
    };
  }
  if (jours <= 14) {
    return {
      texte: long ? `à échéance dans ${jours} jours` : `Dans ${jours} j`,
      classe: "text-warning-soft-foreground",
      depassee: false,
      jours,
    };
  }
  return {
    texte: long ? `à échéance le ${formaterDate(echeance)}` : formaterDate(echeance),
    classe: "text-muted-foreground",
    depassee: false,
    jours,
  };
}

/**
 * L'échéance d'une tâche du propriétaire, dite en mots (audit des écrans du 05/12/2026, P-30 et PRO-03 ; accord du
 * dirigeant le 05/12 : « Ok pour le plan »). « Dépassée de 39 j » et « 31/12/2026 » se distinguaient surtout par la
 * couleur : un retard doit se lire sans elle, en toutes lettres, et le mot « retard » doit y être.
 */
export function echeanceDeTache(
  echeance: string | null,
  aujourdhui: Date = new Date()
): { texte: string; enRetard: boolean; jours: number } | null {
  const e = afficherEcheance(echeance, aujourdhui);
  if (!e || !echeance) return null;
  const { jours } = e;
  if (jours < 0) {
    const n = -jours;
    return { texte: `En retard de ${n} jour${n > 1 ? "s" : ""}`, enRetard: true, jours };
  }
  if (jours === 0) return { texte: "À faire aujourd’hui", enRetard: false, jours };
  if (jours === 1) return { texte: "À faire demain", enRetard: false, jours };
  if (jours <= 14) return { texte: `À faire dans ${jours} jours`, enRetard: false, jours };
  return { texte: `À faire avant le ${formaterDate(echeance)}`, enRetard: false, jours };
}

const RANG_CRITICITE: Record<string, number> = { critique: 0, normale: 1, informative: 2 };

/**
 * L'ordre des tâches du propriétaire (P-30) : d'abord les retards, du plus ancien au plus récent — un retard de 39 jours
 * ne vient plus sous un retard de 3 jours —, puis le reste par niveau (critique en tête), puis par date, les tâches sans
 * date en dernier. À égalité, l'ordre reçu est gardé.
 */
export function trierTachesParRetard<T extends { echeance: string | null; criticite: string }>(
  taches: T[],
  aujourdhui: Date = new Date()
): T[] {
  const cle = (t: T) => {
    const e = afficherEcheance(t.echeance, aujourdhui);
    const rang = RANG_CRITICITE[t.criticite] ?? 3;
    if (e && e.jours < 0) return [0, e.jours, rang];
    return [1, rang, e ? e.jours : Number.POSITIVE_INFINITY];
  };
  return taches
    .map((t, i) => ({ t, i, k: cle(t) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || a.i - b.i)
    .map(({ t }) => t);
}

/**
 * Le premier jour du mois qui suit le jour donné (« AAAA-MM-JJ », le jour de Paris), en ISO UTC à minuit.
 * Sert à dire « prochaine échéance en novembre » à un locataire à jour : le mois se lit sur le jour de Paris que
 * le serveur passe, jamais sur `new Date()` (le serveur est en UTC : à cheval sur la fin du mois, il se tromperait).
 */
export function premierDuMoisSuivant(jour: string): string {
  const [annee, mois] = jour.slice(0, 7).split("-").map(Number); // mois de 1 à 12 : tel quel, c'est l'indice du mois suivant
  return new Date(Date.UTC(annee, mois, 1)).toISOString();
}

// Un rapport de gestion couvre un mois mais se rend le mois suivant, au jour
// convenu dans le mandat (le 10 par défaut, RM-5.3). Le mois couvert n'est donc
// pas une échéance : c'est un intitulé.
export function echeanceRapport(mois: string, jour: number): string {
  const [a, m] = mois.slice(0, 7).split("-").map(Number);
  const suivant = new Date(Date.UTC(a, m, 1)); // m, pas m-1 : le mois d'après
  // Un mandat au 31 tombe au 28 en février : on borne au dernier jour du mois.
  const dernier = new Date(
    Date.UTC(suivant.getUTCFullYear(), suivant.getUTCMonth() + 1, 0)
  ).getUTCDate();
  suivant.setUTCDate(Math.min(jour, dernier));
  return suivant.toISOString().slice(0, 10);
}

// Date courte pour une liste de rendez-vous : « lun 04 » se lit vite, mais ne
// suffit plus dès qu'on sort de la quinzaine — d'où le mois pour le reste.
export function dateRendezVous(date: string, aujourdhui: Date = new Date()): string {
  const e = afficherEcheance(date, aujourdhui);
  const proche = e !== null && !e.depassee && e.jours <= 15;
  return new Date(date)
    .toLocaleDateString("fr-FR", {
      ...(proche ? { weekday: "short" } : { month: "short" }),
      day: "2-digit",
      timeZone: "UTC",
    })
    .replace(".", "");
}

// Les blocages viennent de la base avec leur formulation complète, utile sur la
// fiche du lot mais trop longue en liste. Version courte pour le tableau de bord.
export function resumerBlocage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("détention")) return "Propriétaire mandant non rattaché";
  if (m.includes("dpe")) return "DPE absent";
  if (m.includes("erp")) return "État des risques absent";
  if (m.includes("clé de répartition")) return "Clé de répartition à valider";
  if (m.includes("surface")) return "Surface manquante";
  if (m.includes("nom du lot")) return "Nom du lot manquant";
  if (m.includes("diagnostic")) return "Diagnostic expiré";
  return message;
}
