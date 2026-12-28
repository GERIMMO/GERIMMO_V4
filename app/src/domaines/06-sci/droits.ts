import "server-only";
import { isDeepStrictEqual } from "node:util";
import { droitsCloture, type DroitsSci } from "@/lib/fiscal-2072/droits";
import { estUuid } from "@/lib/identifiants";

type Identite = {
  id: string;
  organization_id: string;
  person_id: string;
  annee: number;
  version: number;
};

// Les deux registres existants ont chacun leur propre numérotation.
export type Registre = Identite & (
  | { nature: "simple"; total_parts: number; associes: { nom: string; parts: number }[] }
  | ({ nature: "detail" } & DroitsSci)
);

type Titulaire = { nom: string; pleine: number; nue: number; usufruit: number };
type Fiche = { capital: number; associes: Titulaire[] };
export type ControleDroits =
  | { etat: "absent" | "incoherent" }
  | { etat: "verifie"; reference: string; version: number; fiche: Fiche };

function entier(n: number, min = 1, max = 999_999_999) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}

function nomCle(nom: string) {
  return nom.trim().normalize("NFC").toLocaleLowerCase("fr").replace(/\s+/gu, " ");
}

function nomsDistincts(associes: readonly { nom: string }[]) {
  return associes.every(a => typeof a?.nom === "string" && a.nom.trim().length >= 2 &&
    a.nom.trim().length <= 120 && !/[\u0000-\u001f]/.test(a.nom)) &&
    new Set(associes.map(a => nomCle(a.nom))).size === associes.length;
}

// Vérifier les actes à partir de la clôture. Les mouvements déjà inclus dans
// les droits enregistrés ne doivent pas être appliqués une deuxième fois.
function lireDetail(r: Extract<Registre, { nature: "detail" }>): Titulaire[] | null {
  if (r.associes.length < 2 || !Array.isArray(r.demembrements) || r.demembrements.length > 80 ||
      !Array.isArray(r.cessions) || r.cessions.length > 100 ||
      typeof r.justification !== "string" || r.justification.trim().length < 6 || r.justification.length > 1800 ||
      r.associes.some(a => !entier(a.code, 1, 40) || !entier(a.pleine, 0))) return null;
  const codes = new Set(r.associes.map(a => a.code));
  if (codes.size !== r.associes.length || r.demembrements.some(d =>
    !d || !codes.has(d.nu) || !codes.has(d.usufruitier) || d.nu === d.usufruitier || !entier(d.parts))) return null;

  const droits = droitsCloture(r);
  const aLaCloture = r.associes.map(a => ({ nom: a.nom.trim(), ...droits.get(a.code)! }));
  let limite = r.annee + "-12-31";
  for (const c of [...r.cessions].reverse()) {
    if (!c || !codes.has(c.cedant) || !codes.has(c.acheteur) || c.cedant === c.acheteur ||
        !["pleine", "nue", "usufruit"].includes(c.droit) || !entier(c.parts) ||
        typeof c.acte !== "string" || c.acte.trim().length < 3 || c.acte.length > 120 || typeof c.jour !== "string" ||
        c.jour.length !== 10 || !c.jour.startsWith(r.annee + "-") || c.jour > limite) return null;
    const jour = new Date(c.jour + "T00:00:00Z");
    if (!Number.isFinite(jour.getTime()) || jour.toISOString().slice(0, 10) !== c.jour) return null;
    limite = c.jour;
    const acheteur = droits.get(c.acheteur)!;
    if (acheteur[c.droit] < c.parts) return null;
    acheteur[c.droit] -= c.parts;
    droits.get(c.cedant)![c.droit] += c.parts;
  }
  return aLaCloture;
}

export function controlerDroitsSci(
  organisationId: string,
  sciId: string,
  annee: number,
  registres: readonly Registre[],
): ControleDroits {
  if (!estUuid(organisationId) || !estUuid(sciId) || registres.some(r => r.organization_id !== organisationId)) {
    throw new Error("Accès refusé.");
  }
  const refus = { etat: "incoherent" } as const;
  if (!entier(annee, 1990, 2100)) return refus;
  const versions = registres.filter(r => r.person_id === sciId && r.annee === annee);
  if (!versions.length) return { etat: "absent" };
  if (versions.some(r => !estUuid(r.id) || !entier(r.version, 1, 2_147_483_647) ||
      !["simple", "detail"].includes(r.nature))) return refus;

  // Comme sur la fiche simple, dès qu'un registre détaillé existe pour
  // cette année, il prime. Aucun repli sur une version antérieure en cas d'erreur.
  const detail = versions.filter(r => r.nature === "detail");
  const candidats = detail.length ? detail : versions;
  const dernier = candidats.reduce((a, b) => a.version > b.version ? a : b);
  if (candidats.some(r => (r.version === dernier.version || r.id === dernier.id) && !isDeepStrictEqual(r, dernier))) {
    return refus;
  }
  const capital = dernier.total_parts;
  if (!entier(capital, 1, 999_999_999) || !Array.isArray(dernier.associes) ||
      !entier(dernier.associes.length, 1, 40) || !nomsDistincts(dernier.associes)) return refus;

  // La fiche complète accepte neuf chiffres. Ne jamais tronquer un capital plus grand.
  let associes: Titulaire[] | null;
  if (dernier.nature === "detail") {
    associes = lireDetail(dernier);
  } else {
    if (dernier.associes.some(a => !entier(a.parts))) return refus;
    associes = dernier.associes.map(a => ({ nom: a.nom.trim(), pleine: a.parts, nue: 0, usufruit: 0 }));
  }
  if (!associes) return refus;
  const somme = (droit: "pleine" | "nue" | "usufruit") => associes.reduce((n, a) => n + a[droit], 0);
  if (somme("pleine") + somme("nue") !== capital || somme("nue") !== somme("usufruit")) return refus;
  return { etat: "verifie", reference: dernier.id, version: dernier.version, fiche: { capital, associes } };
}

// Relire le registre côté serveur au dépôt du formulaire. Une ancienne page
// ouverte avant une correction ne peut valider une autre répartition.
export function droitsConformes(controle: ControleDroits, reference: string, saisie: Fiche) {
  if (controle.etat !== "verifie" || controle.reference !== reference ||
      controle.fiche.capital !== saisie.capital || !Array.isArray(saisie.associes) ||
      controle.fiche.associes.length !== saisie.associes.length || !nomsDistincts(saisie.associes)) return false;
  const attendus = new Map(controle.fiche.associes.map(a => [nomCle(a.nom), a]));
  return saisie.associes.every(a => {
    const b = attendus.get(nomCle(a.nom));
    return b && b.pleine === a.pleine && b.nue === a.nue && b.usufruit === a.usufruit;
  });
}
