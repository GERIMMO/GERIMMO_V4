import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { verifierPageDevis } from "./raccord-devis";
import { verifierFicheExclusion } from "./raccord-exclusion";
import { verifierInscriptionReseau, verifierLimiteReseau } from "./inscription-reseau";
import { verifierChoixReseau } from "./raccord-reseau";
import { verifierDroitsEntretien, verifierEcranEntretien, verifierInversions } from "./entretiens-personnels";
import { chromium } from "@playwright/test";
import { avecBase, logement, session, url } from "./banc-intervention";
import { ecranDomaine } from "./navigateur";
import { entreprise, travaux } from "./banc-artisans";
import { pieceFacture } from "./banc-factures";
import { ouvrirAgenda, jourFutur, plages } from "./banc-planning";
import type { Signalement, Qualification } from "@/domaines/07-incidents/signalement";
import type { Choix } from "@/domaines/08-artisans/choix";
import type { Reponse, CompteRendu } from "@/domaines/08-artisans/mission";
import type { DecisionFacture } from "@/domaines/08-artisans/facture";
import {
  declarerIncident, apercuBailleur, qualifierIncident, type Dossier,
} from "@/socle/signalements";
import { livrerSuivi, consulterSuivi } from "@/socle/suivi-incidents";
import { livrerConsultation, solliciterArtisan } from "@/socle/consultations-artisans";
import { choisirArtisan, comparerDevis, deposerDevis } from "@/socle/choix-artisan";
import { repondreMission, livrerReservation, demarrerMission } from "@/socle/missions";
import { terminerMission } from "@/socle/rapport-mission";
import { traiterFacture, examinerFacture, deposerFacture } from "@/socle/factures-missions";
import { livrerFacture } from "@/socle/decompte-charges";
import { livrerPlanning } from "@/socle/planning-missions";

// Les deux CI installent Chromium après les tests du contrat SQL. Ce scénario
// fait partie du parcours commun de 00 chargé par la recette des trois espaces.
test.skipIf(!url)("devis SQL, la page de l’artisan transmet le prix corrigé à celle du bailleur", () =>
  avecBase(verifierPageDevis), 30000);
test.skipIf(!url)("fiche exclusion SQL, décision, reprise, refus entre organisations et levée", () =>
  avecBase(verifierFicheExclusion), 30000);

test.skipIf(!url)("08-05 SQL, publication après contrôle humain, retrait, rejet, doublon, autre organisation et retour", () =>
  avecBase(verifierInscriptionReseau), 30000);
test.skipIf(!url)("08-05 SQL, essais interdits sur une autre base", verifierLimiteReseau);
test.skipIf(!url)("08-05, formulaire, panne, reprise, retrait et refus du mode essai sur Vercel", verifierChoixReseau);

test.skipIf(!url)("07-06 SQL, preuve privée, autre bail, colocataire, organisation, double envoi et retour", () =>
  avecBase(verifierDroitsEntretien), 30000);
test.skipIf(!url)("07-06 SQL, deux inversions, dossier distinct, offres protégées et panne de livraison", () =>
  avecBase(verifierInversions), 30000);
test.skipIf(!url)("07-06 SQL, parcours locataire sur mobile, rechargement puis preuve partagée", () =>
  avecBase(verifierEcranEntretien), 30000);

// 00 pilote les vrais composants et services sur la même base. Seules
// les identités, le coffre et les pièces de ces comptes sont fictifs.
export async function interventionMobile(pool: Pool) {
  const b = await logement(pool), autre = await logement(pool);
  const org = b.organisationId;
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  const telephone = async () => {
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    return page;
  };
  try {
    session.compte = b.locataire;
    const signaler = await telephone();
    const afficherIncident = await ecranDomaine("07-incidents","banc-signalement.tsx");
    let dossier: Dossier | undefined;
    await signaler.exposeFunction("initialiser", () => dossier ? apercuBailleur(pool,dossier,b.depot) : b.saisie);
    await signaler.exposeFunction("image", (octets: number[]) => {
      b.piece.contenu = Buffer.from(octets);
      return b.piece.photoId;
    });
    await signaler.exposeFunction("envoyer", async (s: Signalement) => {
      dossier = await declarerIncident(pool,s,b.depot);
      expect(await declarerIncident(pool,s,b.depot)).toEqual(dossier);
    });
    await signaler.exposeFunction("confirmer", (q: Qualification) => qualifierIncident(pool,dossier!,q));
    await afficherIncident(signaler);
    await signaler.locator('input[type="file"]').setInputFiles({
      name: "avant.png", mimeType: "image/png", buffer: b.piece.contenu,
    });
    await signaler.getByRole("button",{ name: "Envoyer le signalement" }).click();
    await signaler.getByText(/Signalement enregistré/).waitFor();
    const incident = dossier!;
    expect(await livrerConsultation(pool,org,"incident.signale")).toBe("succes");
    session.compte = autre.bailleur;
    await expect(apercuBailleur(pool,incident,b.depot)).rejects.toThrow("refusé");
    session.compte = b.bailleur;
    await afficherIncident(signaler);
    await signaler.getByRole("combobox").selectOption("bailleur");
    await signaler.getByLabel("Justification").fill("Joint usé");
    await signaler.getByRole("button",{ name: "Confirmer l’imputation" }).click();
    await signaler.getByText(/Imputation enregistrée/).waitFor();
    expect(await livrerConsultation(pool,org,"incident.qualifie")).toBe("succes");

    const alpha = await entreprise(pool,"Alpha");
    const proposer = async (a: typeof alpha, centimes: number) => {
      session.compte = b.bailleur;
      const demande = await solliciterArtisan(pool,incident,a.artisanId,travaux);
      session.compte = a.compte;
      const jour = (await pool.query("select public.aujourdhui_paris()::text as jour")).rows[0].jour;
      await deposerDevis(pool,incident,demande,{ centimes, emisLe: jour, valableJusquAu: jour });
    };
    await proposer(alpha,11000);
    await proposer(await entreprise(pool,"Bravo"),12000);
    session.compte = b.bailleur;
    const choix = await telephone();
    let interventionId = "";
    await choix.exposeFunction("comparer", () => comparerDevis(pool,incident));
    await choix.exposeFunction("confirmer", async (d: Choix) => {
      interventionId = await choisirArtisan(pool,incident,d);
    });
    await (await ecranDomaine("08-artisans","banc-choix.tsx"))(choix);
    await choix.getByRole("radio",{ name: /Alpha/ }).check();
    await choix.getByRole("checkbox").check();
    await choix.getByRole("button",{ name: "Confirmer le choix" }).click();
    await choix.getByText(/Choix enregistré/).waitFor();
    const mission = { organisationId: org, interventionId };
    expect(await livrerSuivi(pool,org,"artisan.choisi")).toBe("succes");

    const atelier = await telephone();
    const afficherMission = await ecranDomaine("08-artisans","banc-mission.tsx");
    session.compte = alpha.compte;
    let date = "";
    const apres = { ...mission, auteurId: alpha.compte, photoId: randomUUID(), etape: "apres" as const,
      prive: true, imageVerifiee: true, contenu: Buffer.alloc(0) };
    const pieces = pieceFacture(mission,alpha.compte,async (_,id) => id === apres.photoId ? apres : null);
    await atelier.exposeFunction("etat", () => date ? "confirmee" : "proposee");
    await atelier.exposeFunction("repondre", (d: Reponse) => repondreMission(pool,mission,d));
    await atelier.exposeFunction("commencer", () => demarrerMission(pool,mission,date));
    await atelier.exposeFunction("photo", (octets: number[]) => {
      apres.contenu = Buffer.from(octets);
      return apres.photoId;
    });
    await atelier.exposeFunction("finir", (r: CompteRendu) => terminerMission(pool,mission,r,pieces.pieces.photo));
    await afficherMission(atelier);
    await atelier.getByLabel("Accepter la mission").check();
    await atelier.getByRole("button",{ name: "Confirmer la réponse" }).click();
    await atelier.getByText(/Mission acceptée/).waitFor();
    expect(await livrerSuivi(pool,org,"intervention.acceptee")).toBe("succes");

    const agenda = await ouvrirAgenda(pool,mission);
    await agenda.proposer(plages());
    session.compte = autre.locataire;
    await expect(agenda.consulter()).rejects.toThrow("refusé");
    await expect(agenda.deposer()).rejects.toThrow("refusé");
    session.compte = b.locataire;
    const calendrier = await telephone();
    await calendrier.exposeFunction("agenda", async () => ({ artisan: false, planning: await agenda.consulter() }));
    const cle = randomUUID();
    await calendrier.exposeFunction("deposer", async (p: ReturnType<typeof plages>) => agenda.deposer({ ...p, cle }));
    await (await ecranDomaine("09-rendez-vous","banc-reservation.tsx"))(calendrier);
    await calendrier.getByLabel("Date", { exact: true }).fill(jourFutur(15));
    await calendrier.getByLabel("Début").fill("09:00");
    await calendrier.getByLabel("Fin").fill("11:00");
    await calendrier.getByRole("button",{ name: "Enregistrer mes disponibilités" }).click();
    await calendrier.getByText("Rendez-vous confirmé").waitFor();
    date = (await agenda.consulter()).confirme!.id;
    const [plage] = plages(15,"09:00","11:00").dates;
    expect((await agenda.deposer({ cle, dates: [plage] })).confirme?.id).toBe(date);

    // 08 reçoit la date. La livraison à 07 est volontairement retardée.
    expect(await livrerReservation(pool,org,"intervention.planifiee")).toBe("succes");
    session.compte = alpha.compte;
    await afficherMission(atelier);
    await atelier.getByRole("button",{ name: "Commencer les travaux" }).click();
    await atelier.getByLabel("Travaux réalisés").fill("Remplacement du joint");
    await atelier.getByLabel("Cause constatée").fill("Usure");
    await atelier.getByRole("combobox").selectOption("non");
    await atelier.getByLabel("Montant final TTC en euros").fill("110,00");
    await atelier.getByLabel("Photo après travaux").setInputFiles({
      name: "apres.png", mimeType: "image/png", buffer: await atelier.screenshot(),
    });
    await atelier.getByRole("button",{ name: "Enregistrer le compte rendu" }).click();
    await atelier.getByText("Compte rendu enregistré.").waitFor();
    expect(await livrerPlanning(pool,org,"intervention.demarree")).toBe("succes");

    const facture = await deposerFacture(pool,mission,pieces.documentId,pieces.pieces);
    session.compte = autre.bailleur;
    await expect(examinerFacture(pool,mission,pieces.pieces)).rejects.toThrow("refusé");
    const examiner = await telephone();
    session.compte = b.bailleur;
    await examiner.exposeFunction("depot", () => null);
    await examiner.exposeFunction("examiner", () => examinerFacture(pool,mission,pieces.pieces));
    await examiner.exposeFunction("traiter", async (d: DecisionFacture) => {
      const rep = await traiterFacture(pool,mission,d,pieces.pieces);
      expect(await traiterFacture(pool,mission,d,pieces.pieces)).toBe(rep);
      return rep;
    });
    await (await ecranDomaine("08-artisans","banc-facture.tsx"))(examiner);
    await examiner.getByLabel("Valider la facture").check();
    await examiner.getByLabel(/Je confirme la version/).check();
    await examiner.getByRole("button",{ name: "Enregistrer la décision" }).click();
    await examiner.getByText(/Facture validée/).waitFor();

    expect(await livrerSuivi(pool,org,"facture.validee")).toBe("echec");
    expect(await livrerFacture(pool,org)).toBe("succes");
    expect(await livrerSuivi(pool,org,"intervention.planifiee")).toBe("succes");
    const faits = await pool.query(
      "select id,donnees from socle.evenements where organization_id=$1 and type='facture.validee'", [org]);
    expect(faits.rows.map(f => f.donnees)).toEqual([{ intervention_id: interventionId, facture_id: facture }]);
    const id = faits.rows[0].id;
    await pool.query("select socle.reprendre($1,$2,'07','R4-REPRISE')", [org,id]);
    expect(await livrerSuivi(pool,org,"facture.validee")).toBe("succes");
    expect(await livrerSuivi(pool,org,"facture.validee")).toBe("vide");
    expect(await livrerFacture(pool,org)).toBe("vide");
    const trace = await pool.query(
      "select etat,ticket from socle.journal where organization_id=$1 and evenement_id=$2 and domaine='07' order by numero",[org,id]);
    expect(trace.rows).toEqual([{ etat: "attente",ticket: null },{ etat: "echec",ticket: null },
      { etat: "reprise",ticket: "R4-REPRISE" },{ etat: "succes",ticket: null }]);
    expect((await pool.query("select reference_id from socle.suivi_incidents where organization_id=$1 and nature='facture.validee'",
      [org])).rows).toEqual([{ reference_id: facture }]);
    expect((await pool.query("select facture_id from socle.references_facture where organization_id=$1",[org])).rows)
      .toEqual([{ facture_id: facture }]);
    // Depuis le raccordement du livre, la décision humaine livre aussi la référence
    // à 05. Même après deux validations, une seule trace aboutit à une seule pièce.
    expect((await pool.query(`select etat from socle.journal
      where organization_id=$1 and evenement_id=$2 and domaine='05' order by numero`,
      [org,id])).rows).toEqual([{ etat: "attente" }, { etat: "succes" }]);
    expect((await pool.query(`select l.etat,p.piece_id,p.dossier_id from socle.livraisons l
      join socle.pieces_livre p using (organization_id,evenement_id)
      where l.organization_id=$1 and l.evenement_id=$2 and l.domaine='05' and p.type='facture.validee'`,
      [org,id])).rows).toEqual([{ etat: "succes", piece_id: facture, dossier_id: interventionId }]);

    session.compte = b.locataire;
    const suivi = await telephone();
    await suivi.exposeFunction("consulter", () => consulterSuivi(pool,incident,"locataire"));
    await (await ecranDomaine("07-incidents","banc-suivi.tsx"))(suivi);
    expect(await suivi.getByRole("status").innerText()).toBe("Facture validée");
    expect((await suivi.getByRole("listitem").allTextContents()).filter(e => e === "Facture validée")).toHaveLength(1);
    expect(await suivi.locator("main").textContent()).not.toContain(facture);
    session.compte = autre.locataire;
    await expect(consulterSuivi(pool,incident,"locataire")).rejects.toThrow("refusé");
  } finally { await navigateur.close(); }
}
