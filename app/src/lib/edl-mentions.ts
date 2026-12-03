/**
 * Les mentions d'un état des lieux telles que le formulaire les affiche (audit Codex du 02/12/2026, PA-EDL-11).
 *
 * L'action d'enregistrement relit la ligne qu'elle vient d'écrire et rend ces valeurs au formulaire : après la remise à
 * zéro que React applique à un formulaire dont l'action a réussi, chaque champ (sélecteurs « Présent / Absent » et
 * « Oui / Non » compris) montre ce que la base contient, sans rechargement.
 */
export type LigneMentionsEdl = {
  date_edl?: string | null;
  personnes_presentes?: string | null;
  observations?: string | null;
  detecteur_fumee_present?: boolean | null;
  detecteur_fumee_etat?: string | null;
  attestation_assurance_fournie?: boolean | null;
  adresse_restitution_depot?: string | null;
};

const ouiNon = (valeur: boolean | null | undefined) => (valeur == null ? "" : valeur ? "oui" : "non");
const texte = (valeur: string | null | undefined) => valeur ?? "";

export function mentionsRelues(ligne: LigneMentionsEdl, type: "entree" | "sortie"): Record<string, string> {
  const communes = {
    // Une date relue au format long (« 2026-03-02T00:00:00 ») est ramenée au jour, seul format du champ date.
    date_edl: texte(ligne.date_edl).slice(0, 10),
    personnes_presentes: texte(ligne.personnes_presentes),
    observations: texte(ligne.observations),
  };
  return type === "entree"
    ? {
        ...communes,
        detecteur_fumee_present: ouiNon(ligne.detecteur_fumee_present),
        detecteur_fumee_etat: texte(ligne.detecteur_fumee_etat),
        attestation_assurance_fournie: ouiNon(ligne.attestation_assurance_fournie),
      }
    : { ...communes, adresse_restitution_depot: texte(ligne.adresse_restitution_depot) };
}
