import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { ContexteBail } from "@/domaines/01-location/acces";
import { preparerCongeBailleur, type ProjetCongeBailleur } from "@/domaines/01-location/conge-bailleur";
import { alineasArticle15IIIntacts } from "@/lib/documents/modeles/article-15-ii";

const cible = { organisationId: randomUUID(), bailId: randomUUID() };
const auteurId = randomUUID();
const id = { organisationId: cible.organisationId, compteId: auteurId, role: "proprietaire_direct" as const };
const acces: ContexteBail = { compteId: auteurId, adhesion: { ...id, statut: "active" }, lien: { ...id, bailId: cible.bailId } };
const premier = {
  ...cible, personneId: randomUUID(), nom: "Camille Test", adresse: "1 rue de Test",
  receptionPrevue: "2026-12-31", protection: "non_protege" as const,
};
const second = { ...premier, personneId: randomUUID(), nom: "Dominique Exemple" };
const reprise = {
  nature: "reprise" as const, nom: "René Exemple", adresse: "3 rue de Test", lien: "descendant" as const,
  lienVerifie: true, lienDepuis: null, residencePrincipale: true, justification: "Mutation professionnelle à proximité.",
};
const vente = {
  nature: "vente" as const, preemption: "offre" as const, prixCentimes: 24500000, conditions: "Paiement à la signature.",
};
const legitime = { nature: "motif_legitime" as const, faits: "Faits fictifs documentés.", justificationVerifiee: true };
const dossier: ProjetCongeBailleur = {
  ...cible, auteurId, regime: "nu", terme: "2027-06-30", preparationLe: "2026-12-21",
  bailleur: "Anne Exemple", adresseBailleur: "2 rue de Test", designationLogement: "Appartement et cave, 1 rue de Test",
  qualite: "Personne physique", habilitationVerifiee: true, echeanceVerifiee: true, absenceSuspensionVerifiee: true,
  acquisition: { occupe: false }, destinataires: [premier, second], destinatairesRequis: [premier.personneId, second.personneId],
  notice: { ...cible, documentId: randomUUID(), verifiee: true }, motif: reprise,
};

const preparer = (modif: Partial<ProjetCongeBailleur> = {}) => preparerCongeBailleur(acces, { ...dossier, ...modif });
function bloque(modif: Partial<ProjetCongeBailleur>, raison: RegExp) {
  expect(preparer(modif)).toEqual({ etat: "bloque", raison: expect.stringMatching(raison) });
}

test("un projet distinct par destinataire, délai de six mois, justification et notice sans envoi", () => {
  const avant = structuredClone(dossier);
  const resultat = preparer();
  expect(resultat).toMatchObject({ etat: "projet", mois: 6, limite: "2026-12-31" });
  if (resultat.etat !== "projet") throw new Error("Projet manquant");
  expect(resultat.lettres).toHaveLength(2);
  const [un, deux] = resultat.lettres;
  expect(un.personneId).toBe(premier.personneId);
  expect(un.noticeId).toBe(dossier.notice?.documentId);
  for (const texte of [premier.nom, reprise.nom, reprise.adresse, reprise.lien, reprise.justification,
    "30/06/2027", dossier.designationLogement, "Notice d’information"]) expect(un.texte).toContain(texte);
  expect(un.texte).not.toContain(second.nom);
  expect(deux.texte).toContain(second.nom);
  expect(deux.texte).not.toContain(premier.nom);
  expect(dossier).toEqual(avant);
});

test("une seule réception trop tardive ou antidatée bloque toutes les lettres", () => {
  for (const receptionPrevue of ["2027-01-01", "2026-12-20"]) {
    bloque({ destinataires: [premier, { ...second, receptionPrevue }] }, /délai/);
  }
  expect(() => preparer({ terme: "2027-02-29" })).toThrow("invalide");
  bloque({ terme: "9999-12-31" }, /hors limites/);
  bloque({ terme: "2026-12-21" }, /atteinte/);
});

test("meublé, délai de trois mois sans ajouter la notice du nu", () => {
  const meuble = { regime: "meuble" as const, notice: null, acquisition: null };
  expect(preparer(meuble)).toMatchObject({ etat: "projet", mois: 3, limite: "2027-03-31" });
  bloque({ ...meuble, destinataires: [premier, { ...second, receptionPrevue: "2027-04-01" }] }, /délai/);
});

test("une échéance non vérifiée, une suspension ou un pouvoir manquant empêche l’édition", () => {
  bloque({ echeanceVerifiee: false }, /échéance/);
  bloque({ absenceSuspensionVerifiee: false }, /suspension/);
  bloque({ regime: "meuble_etudiant" }, /régime/);
  bloque({ habilitationVerifiee: false }, /pouvoir/);
  bloque({ qualite: null }, /bailleur/);
  bloque({ designationLogement: "" }, /logement/);
});

test("un destinataire manquant, en double, incomplet ou inattendu bloque la préparation", () => {
  bloque({ destinataires: [premier] }, /destinataires/);
  bloque({ destinataires: [premier, premier] }, /double/);
  bloque({ destinataires: [{ ...premier, adresse: " " }, second] }, /incomplet/);
  bloque({ destinatairesRequis: [] }, /titulaires/);
  bloque({ destinatairesRequis: [premier.personneId] }, /inattendu/);
});

test("protection contrôlée pour chaque personne, sans divulguer le motif de protection", () => {
  for (const protection of ["a_verifier", "protege"] as const) {
    bloque({ destinataires: [premier, { ...second, protection }] }, /protection/);
  }
  for (const protection of ["exception_verifiee", "relogement_verifie"] as const) {
    const projet = preparer({ destinataires: [premier, { ...second, protection }] });
    expect(projet.etat).toBe("projet");
    expect(JSON.stringify(projet)).not.toContain(protection);
  }
});

test("Q106, pas de reprise par une SCI non familiale ou une autre personne morale", () => {
  for (const qualite of ["SCI", "Personne morale"] as const) bloque({ qualite }, /reprise/);
});

test("en nu, la SCI familiale vérifiée ne bénéficie de la reprise que pour son associé", () => {
  const qualite = "SCI familiale";
  bloque({ qualite }, /reprise/);
  const motif = { ...reprise, lien: "associe" as const };
  expect(preparer({ qualite, motif }).etat).toBe("projet");
  bloque({ qualite, motif: { ...motif, lienVerifie: false } }, /reprise/);
  bloque({ qualite, motif, regime: "meuble" }, /reprise/);
});

test("indivision vérifiée et reprise pour un indivisaire en nu", () => {
  expect(preparer({ qualite: "Indivision (personnes physiques)", motif: { ...reprise, lien: "indivisaire" } }).etat)
    .toBe("projet");
  bloque({ motif: { ...reprise, lien: "autre" } }, /reprise/);
});

test("les conditions du lien sont contrôlées à la préparation de la lettre", () => {
  const motif = { ...reprise, lien: "concubin_notoire" as const };
  bloque({ motif: { ...motif, lienDepuis: "2025-12-22" } }, /reprise/);
  expect(preparer({ motif: { ...motif, lienDepuis: "2025-12-21" } }).etat).toBe("projet");
  bloque({ motif: { ...reprise, lien: "partenaire_pacs", lienDepuis: "2026-12-22" } }, /reprise/);
  expect(preparer({ motif: { ...reprise, lien: "partenaire_pacs", lienDepuis: "2026-12-21" } }).etat).toBe("projet");
});

test("aucune reprise si le projet ou les mentions du bénéficiaire sont incomplets", () => {
  for (const modif of [{ nom: "" }, { adresse: "" }, { justification: "" }, { lienVerifie: false }, { residencePrincipale: false }]) {
    bloque({ motif: { ...reprise, ...modif } }, /reprise/);
  }
});

test("Q104, une acquisition occupée récente ou non renseignée exige une vérification", () => {
  bloque({ acquisition: null }, /acquisition/);
  const achat = (le: string) => ({ occupe: true as const, le });
  bloque({ acquisition: achat("2025-07-01") }, /occupé/);
  bloque({ acquisition: achat("2025-06-30") }, /occupé/);
  expect(preparer({ acquisition: achat("2025-06-29") }).etat).toBe("projet");
  bloque({ motif: vente, acquisition: achat("2024-06-30") }, /occupé/);
  expect(preparer({ motif: vente, acquisition: achat("2024-06-29") }).etat).toBe("projet");
});

test("vente nue, offre chiffrée, conditions et cinq alinéas intacts", () => {
  const resultat = preparer({ motif: vente });
  if (resultat.etat !== "projet") throw new Error("Projet manquant");
  const lettre = resultat.lettres[0];
  expect(lettre.texte.replace(/\s/g, "")).toContain("245000,00€");
  expect(lettre.texte).toContain(vente.conditions);
  const alineas = alineasArticle15IIIntacts();
  expect(alineas).toHaveLength(5);
  for (const texte of alineas!) expect(lettre.texte).toContain(texte);
});

test("en nu, offre ou notice incomplète bloque l'édition", () => {
  for (const motif of [vente, reprise]) {
    bloque({ motif, notice: null }, /notice/);
    bloque({ motif, notice: { ...dossier.notice!, verifiee: false } }, /notice/);
  }
  for (const modif of [{ prixCentimes: null }, { prixCentimes: 0 }, { prixCentimes: 5.2 },
    { conditions: "" }, { preemption: "a_verifier" as const }]) {
    bloque({ motif: { ...vente, ...modif } }, /offre/);
  }
});

test("vente meublée, aucun droit supposé, aucune offre automatique", () => {
  const regime = "meuble";
  bloque({ regime, motif: vente }, /préemption/);
  const motif = { ...vente, preemption: "non_applicable_verifiee" as const };
  const resultat = preparer({ regime, motif, notice: null });
  expect(resultat.etat).toBe("projet");
  expect(JSON.stringify(resultat)).not.toContain("Offre de vente");
});

test("motif légitime et sérieux, faits précis et contrôlés", () => {
  bloque({ motif: null }, /motif/);
  bloque({ motif: { ...legitime, faits: "" } }, /faits/);
  bloque({ motif: { ...legitime, justificationVerifiee: false } }, /faits/);
  const resultat = preparer({ motif: legitime, notice: null });
  expect(resultat.etat).toBe("projet");
  expect(JSON.stringify(resultat)).toContain(legitime.faits);
});

test("R4, ni locataire, ni garant, ni autre bailleur, ni compte désactivé", () => {
  for (const role of ["locataire", "garant"] as const) {
    const autre = { ...acces, adhesion: { ...acces.adhesion!, role }, lien: { ...acces.lien!, role } };
    expect(() => preparerCongeBailleur(autre, dossier)).toThrow("Accès refusé");
  }
  expect(() => preparerCongeBailleur(null, dossier)).toThrow("Accès refusé");
  expect(() => preparerCongeBailleur({ ...acces, adhesion: null }, dossier)).toThrow("Accès refusé");
  expect(() => preparer({ auteurId: randomUUID() })).toThrow("Accès refusé");
});

test("R4, substitution de l’organisation ou du bail dans chaque objet", () => {
  for (const changement of [{ organisationId: randomUUID() }, { bailId: randomUUID() }]) {
    expect(() => preparer(changement)).toThrow("Accès refusé");
    expect(() => preparer({ notice: { ...dossier.notice!, ...changement } })).toThrow("Accès refusé");
    expect(() => preparer({ destinataires: [premier, { ...second, ...changement }] })).toThrow("Accès refusé");
  }
});
