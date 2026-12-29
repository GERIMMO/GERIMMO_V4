import "server-only";
import { estUuid } from "@/lib/identifiants";
import { noteHoraire, type Fuseau } from "./heures-visites";
import type { Offre } from "./vacance";

// Q127. Aucun accès aux visites réelles tant que les finalités et les
// échéances ne sont pas confirmées. Le contexte est fourni côté serveur.
const visitesReellesOuvertes = false;

export type AgendaVisites = Omit<Offre,"etat"> & {
  usage:"essai" | "reel";
  version:number;
  fuseau:Fuseau;
  plages:readonly { id:string; debut:string; fin:string; etat:"libre" | "reservee" }[];
};

export type DemandePlage = { version:number } & (
  | { action:"ajouter"; debut:string; fin:string }
  | { action:"retirer" | "annuler"; id:string }
);

export function verifierAgenda(offre: Offre, agenda: AgendaVisites) {
  if (agenda.usage !== "essai" && !(visitesReellesOuvertes && agenda.usage === "reel")) {
    throw new Error("Les visites ne sont pas encore ouvertes.");
  }
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    if (!estUuid(offre[cle]) || offre[cle] !== agenda[cle]) throw new Error("Ce planning ne correspond pas à l’annonce.");
  }
  if (offre.etat !== "ouverte" || !Number.isSafeInteger(agenda.version) || agenda.version < 1) {
    throw new Error("Actualisez l’annonce pour consulter les visites.");
  }
  noteHoraire(agenda.fuseau);
  const ids = new Set<string>();
  for (const plage of agenda.plages) {
    if (!estUuid(plage.id) || ids.has(plage.id) || !["libre","reservee"].includes(plage.etat)
      || !instantValide(plage.debut) || !instantValide(plage.fin) || plage.fin <= plage.debut) {
      throw new Error("Vérifiez les disponibilités de cette annonce.");
    }
    ids.add(plage.id);
  }
}

function instantValide(iso: string) {
  const d = new Date(iso);
  return typeof iso === "string" && Number.isFinite(d.getTime()) && d.toISOString() === iso;
}

// Les libellés de créneau sont les seuls renseignements nécessaires au
// propriétaire à ce stade. Ne pas transmettre les coordonnées du visiteur.
export function disponibilites(offre: Offre, agenda: AgendaVisites): VuePlages {
  verifierAgenda(offre, agenda);
  const plages = agenda.plages.map(({ id, debut, fin, etat }) => ({ id, debut, fin, etat }));
  return { version:agenda.version, fuseau:agenda.fuseau, plages:plages.sort((a,b) => a.debut.localeCompare(b.debut)) };
}

export type VuePlages = Pick<AgendaVisites, "version" | "fuseau" | "plages">;
export type RetourPlage = { vue:VuePlages; succes:boolean; message:string };

function heureLocale(saisie: string, fuseau: Fuseau) {
  if (typeof saisie !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(saisie)) return null;
  const repere = Date.parse(saisie + ":00Z");
  if (!Number.isFinite(repere) || new Date(repere).toISOString().slice(0,16) !== saisie) return null;
  // Avant et après un changement d'heure, essayer les deux décalages du
  // calendrier. Zéro correspondance indique une heure absente, deux un doublon.
  const format = new Intl.DateTimeFormat("en-US", { timeZone:fuseau, timeZoneName:"longOffset" });
  const decalage = (ms: number) => format.formatToParts(ms).find(p => p.type === "timeZoneName")?.value.slice(3);
  const possibles = new Set([decalage(repere - 86400000), decalage(repere + 86400000)]);
  const instants: string[] = [];
  for (const zone of possibles) {
    if (!zone) continue;
    const instant = Date.parse(saisie + ":00" + zone);
    if (Number.isFinite(instant) && decalage(instant) === zone) instants.push(new Date(instant).toISOString());
  }
  return instants.length === 1 ? instants[0] : null;
}

// La réservation et l'envoi ne sont jamais exécutés ici. Le futur service
// d'agenda vérifiera à nouveau la version sous verrou, avant toute écriture.
export function preparerPlage(offre: Offre, agenda: AgendaVisites, demande: DemandePlage, maintenant: Date) {
  verifierAgenda(offre, agenda);
  if (!Number.isFinite(maintenant.getTime()) || demande.version !== agenda.version) {
    throw new Error("Le planning a changé. Actualisez-le avant de continuer.");
  }
  const version = agenda.version;
  if (demande.action === "ajouter") {
    const debut = heureLocale(demande.debut, agenda.fuseau);
    const fin = heureLocale(demande.fin, agenda.fuseau);
    if (!debut || !fin) throw new Error("Choisissez une date et une heure sans ambiguïté.");
    if (fin <= debut) throw new Error("La fin doit être après le début.");
    if (debut <= maintenant.toISOString()) throw new Error("Choisissez une disponibilité à venir.");
    const doublon = agenda.plages.find(p => p.debut === debut && p.fin === fin);
    if (doublon) return { action:"connue", version, id:doublon.id } as const;
    if (agenda.plages.some(p => p.debut < fin && debut < p.fin)) {
      throw new Error("Cette disponibilité chevauche une plage existante.");
    }
    return { action:"ajouter", version, debut, fin } as const;
  }
  const plage = agenda.plages.find(p => p.id === demande.id);
  if (!plage || plage.debut <= maintenant.toISOString()) throw new Error("Cette disponibilité n’est plus proposée.");
  if (demande.action === "retirer" && plage.etat === "libre") return { action:"retirer", version, id:plage.id } as const;
  if (demande.action === "annuler" && plage.etat === "reservee") {
    return { action:"annuler", version, id:plage.id, prevenirVisiteur:true } as const;
  }
  throw new Error("La disponibilité a changé. Vérifiez si la visite est réservée.");
}
