import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { simulerFermeture } from "@/domaines/03-mise-en-location/fermeture";
import { appliquerFait } from "@/domaines/03-mise-en-location/vacance";
import { disponibilites, type AgendaVisites } from "@/domaines/03-mise-en-location/disponibilites";
import { voirDepot } from "@/domaines/03-mise-en-location/dossier";
import { cycle } from "./exemple-annonce";

const perimetre = { ...cycle, offreId: randomUUID() };
const offre = { ...perimetre, revisionOffre: 5, usage: "essai", etat: "ouverte" } as const;
const choix = {
  ...perimetre, revisionOffre: 5, candidatureId: randomUUID(), selectionId: randomUUID(),
  auteurId: randomUUID(), confirmeLe: "2027-01-05T10:00:00.000Z",
};
const future = {
  id: randomUUID(), etat: "reservee", debut: "2027-01-05T11:00:00.000Z", fin: "2027-01-05T11:30:00.000Z",
  courriel: "confidentiel@example.invalid",
} as const;
const agenda: AgendaVisites = {
  ...cycle, version: 3, usage: "essai", fuseau: "Europe/Paris",
  plages: [future, { ...future, id: randomUUID(), etat: "libre" },
    { ...future, id: randomUUID(), debut: choix.confirmeLe },
    { ...future, id: randomUUID(), debut: "2027-01-01T10:00:00.000Z", fin: "2027-01-01T11:00:00.000Z" }],
};
const manuelle = { ...perimetre, destinationId: randomUUID(), canal: "manuel", version: 3,
  site: "Les Lilas", etat: "publiee" } as const;
const partenaire = { ...perimetre, destinationId: randomUUID(), canal: "partenaire", version: 2, etat: "confirmee" } as const;
const incertaine = { ...partenaire, destinationId: randomUUID(), etat: "a_reprendre" } as const;
const diffusions = [
  manuelle, partenaire, incertaine,
  { ...manuelle, destinationId: randomUUID(), etat: "export" },
  { ...manuelle, destinationId: randomUUID(), etat: "retiree" },
  { ...partenaire, destinationId: randomUUID(), etat: "retiree" },
] as const;

test("le choix ferme réservations et candidatures, sans clore l'offre ni révéler les contacts", async () => {
  const suivi = simulerFermeture(offre, choix, agenda, diffusions);
  expect(suivi.offre.etat).toBe("retenue");
  expect(suivi.nouvellesReservations).toBe(false);
  expect(suivi.nouvellesCandidatures).toBe(false);
  expect(() => disponibilites(suivi.offre, agenda)).toThrow(/Actualisez/);
  const contexte = { ...perimetre, usage: "essai", candidatId: randomUUID(), acteur: "candidat" } as const;
  const depot = { ...contexte, version: 3, visiteEffectuee: true, autorise: true, piecesProposees: [], partage: null };
  expect(await voirDepot(contexte, async () => ({ ...depot, offreOuverte: true }))).not.toBeNull();
  expect(await voirDepot(contexte, async () => ({ ...depot, offreOuverte: suivi.nouvellesCandidatures }))).toBeNull();
  expect(suivi.annulations).toEqual([{
    plageId: future.id, versionAgenda: 3, informerVisiteur: true, cle: expect.stringContaining(future.id),
  }]);
  for (const prive of [future.courriel, choix.auteurId, choix.candidatureId]) {
    expect(JSON.stringify(suivi)).not.toContain(prive);
  }
  expect(offre.etat).toBe("ouverte");
});

test("J · retraits manuels et partenaires séparés, réponse perdue à vérifier, reprise sans doublon", () => {
  const suivi = simulerFermeture(offre, choix, agenda, diffusions);
  expect(suivi.retraitsManuels).toEqual([{ destinationId: manuelle.destinationId, site: manuelle.site }]);
  expect(suivi.retraitsPartenaires.map(r => [r.destinationId, r.aVerifier])).toEqual([
    [partenaire.destinationId, false], [incertaine.destinationId, true],
  ]);
  const faits = new Set<string>();
  for (const action of [...suivi.annulations, suivi.retraitsPartenaires[0]]) faits.add(action.cle);
  // Panne avant le dernier retrait. Les actions réservées gardent leurs clés.
  const reprise = simulerFermeture(offre, choix, agenda, diffusions);
  expect(reprise).toEqual(suivi);
  for (const action of [...reprise.annulations, ...reprise.retraitsPartenaires]) faits.add(action.cle);
  expect(faits.size).toBe(3);
  const relue = simulerFermeture(offre, choix, { ...agenda, version: 4 }, [
    { ...partenaire, etat: "retiree" }, { ...incertaine, etat: "confirmee" },
  ]);
  expect(relue.retraitsPartenaires).toEqual([{ ...suivi.retraitsPartenaires[1], aVerifier: false }]);
  expect(relue.annulations[0].cle).toBe(suivi.annulations[0].cle);
});

test("L · seule la signature du bail du cycle concerné clôt l'offre, même après rejeu", () => {
  const { offre: retenue } = simulerFermeture(offre, choix, agenda, []);
  const lot = { organisationId: cycle.organisationId, lotId: cycle.lotId };
  const ancienne = { ...lot, evenementVacanceId: randomUUID(), etat: "cloturee" } as const;
  const bail = { organization_id: cycle.organisationId, type: "bail.signe", version: 1, id: randomUUID(),
    donnees: { lot_id: cycle.lotId, bail_id: randomUUID() } } as const;
  const lien = { ...lot, bailId: bail.donnees.bail_id, evenementVacanceId: cycle.evenementVacanceId };
  const ancienBail = { ...bail, id: randomUUID(), donnees: { lot_id: cycle.lotId, bail_id: randomUUID() } };
  const historique = [ancienne, retenue];
  expect(appliquerFait(lot, historique, ancienBail, { ...lot, bailId: ancienBail.donnees.bail_id,
    evenementVacanceId: ancienne.evenementVacanceId })).toBe(historique);
  expect(() => appliquerFait(lot, historique, bail)).toThrow(/Corrélation/);
  const cloture = appliquerFait(lot, historique, bail, lien);
  expect(cloture.map(o => o.etat)).toEqual(["cloturee", "cloturee"]);
  expect(appliquerFait(lot, cloture, bail, lien)).toBe(cloture);
});

test("Q127, confirmation humaine, périmètre et cohérence avant toute préparation", () => {
  for (const changement of [{ auteurId: "" }, { selectionId: "" }, { confirmeLe: "inconnu" },
    { candidatureId: "" }, { revisionOffre: 4 }, { evenementVacanceId: randomUUID() }, { offreId: randomUUID() }]) {
    expect(() => simulerFermeture(offre, { ...choix, ...changement }, agenda, diffusions)).toThrow();
  }
  expect(() => simulerFermeture({ ...offre, usage: "reel" }, choix, agenda, [])).toThrow(/essais/);
  expect(() => simulerFermeture({ ...offre, etat: "retenue" }, choix, agenda, [])).toThrow(/Actualisez/);
  const autre = { organisationId: randomUUID() };
  expect(() => simulerFermeture(offre, { ...choix, ...autre }, agenda, [])).toThrow();
  expect(() => simulerFermeture(offre, choix, { ...agenda, ...autre }, [])).toThrow();
  expect(() => simulerFermeture(offre, choix, agenda, [partenaire, { ...manuelle, ...autre }])).toThrow();
  expect(() => simulerFermeture(offre, choix, agenda, [partenaire, partenaire])).toThrow(/destinations/);
});
