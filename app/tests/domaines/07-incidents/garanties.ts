import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { expect, test } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { missionTest } from "../../socle/banc-missions";
import { declarerIncident } from "@/socle/signalements";
import { changerCloture } from "@/socle/recidives";
import { distribuer } from "@/socle/interventions/distribution";
import { enregistrerGarantie, garantiesDuBailleur, lirePreuve } from "@/socle/garanties-travaux";
import { intitules, situerRecidive, suggererEcheance, verifierGarantie } from "@/domaines/07-incidents/garanties";

const familles = ["achevement","biennale","decennale"] as const;
const localisation = { piece: "Cuisine", element: "Robinet" };
test("repères civils • 1, 2 et 10 ans, date ajustable, jour même et aucune date inventée", () => {
  expect(familles.map(f => suggererEcheance(f,"2024-02-29"))).toEqual(["2025-02-28","2026-02-28","2034-02-28"]);
  expect(suggererEcheance("decennale","2025-02-29")).toBe("");
  const ligne = { famille: "biennale" as const, reception: "2024-02-29", echeance: "2027-02-28" };
  const repere = (jour: string) => situerRecidive({ aucune: false, lignes: [ligne] },jour).lignes[0];
  expect(repere("2027-02-28")).toContain("le jour du repère");
  expect(repere("2023-02-28")).toContain("avant la réception");
  const verifier = (jour: string) => verifierGarantie({ ...ligne, fichier: new File([],"x") },jour);
  expect(() => verifier("2024-03-01")).not.toThrow();
  expect(() => verifier("2024-02-28")).toThrow("Dates");
});

async function travaux(pool: Pool) {
  const t = await missionTest(pool,localisation);
  await t.repondre({ accepte: true });
  await t.planifier();
  await t.commencer();
  await t.finir();
  const { b } = t;
  session.compte = b.bailleur;
  const aucune = () => enregistrerGarantie(pool,b.dossier,{ famille: "aucune" });
  await expect(aucune()).rejects.toThrow("Compte rendu attendu");
  await distribuer(pool,b.org);
  const voir = async (d = b.dossier) => (await garantiesDuBailleur(pool,d)).garanties;
  expect((await voir()).dossier).toEqual({ aucune: false, lignes: [] });
  const fichier = new File([new Uint8Array(b.piece.contenu)],"preuve.png");
  const recidive = async () => {
    await changerCloture(pool,b.dossier,{ numero: 1,geste: "resolu" });
    const suite = await declarerIncident(pool,{ ...b.proprietaire,cle: randomUUID(),localisation },b.depot);
    return (await voir(suite)).precedent;
  };
  return { ...b,voir,fichier,recidive,aucune };
}

for (const quand of ["avant","après"]) {
  test.skipIf(!url)("récidive "+quand+" les trois échéances • même lot, bail, pièce et élément, un justificatif par famille", () =>
    avecBase(async pool => {
      const b = await travaux(pool);
      const { rows: [{ reception }] } = await pool.query<{ reception: string }>(
        "select (public.aujourdhui_paris()-$1::interval)::date::text reception",[quand === "avant" ? "6 months" : "12 years"]);
      const lignes = familles.map(famille => ({ famille, reception, echeance: suggererEcheance(famille,reception) }));
      for (const ligne of lignes) {
        const ajouter = () => enregistrerGarantie(pool,b.dossier,{ ...ligne, fichier: b.fichier });
        await Promise.all([ajouter(),ajouter()]);
        expect(await lirePreuve(pool,b.dossier,ligne.famille)).toMatch(/^data:image\/jpeg;base64,/);
      }
      expect((await b.voir()).dossier).toEqual({ aucune: false,lignes });
      await expect(b.aucune()).rejects.toThrow("incompatibles");
      expect(await b.recidive()).toEqual({ aucune: false,
        lignes: lignes.map(l => intitules[l.famille]+" · "+quand+" le repère ("+l.echeance+")") });
    }));
}

test.skipIf(!url)("sans garantie • décision explicite et distincte d’un dossier non examiné, pas de pièce fictive", () =>
  avecBase(async pool => {
    const b = await travaux(pool);
    await b.aucune();
    await b.aucune();
    await expect(enregistrerGarantie(pool,b.dossier,{ famille: "achevement", reception: "2023-03-01",
      echeance: "2024-03-01", fichier: b.fichier })).rejects.toThrow("incompatibles");
    expect(await b.recidive()).toEqual({ aucune: true,lignes: [] });
  }));

test.skipIf(!url)("justificatif privé • ni usurpation, ni substitution, ni lecture directe", () =>
  avecBase(async pool => {
    const autre = await logement(pool);
    const b = await travaux(pool);
    const ligne = { famille: "biennale" as const, reception: "2023-03-01", echeance: "2026-03-01", fichier: b.fichier };
    const lire = () => lirePreuve(pool,b.dossier,ligne.famille);
    await expect(enregistrerGarantie(pool,b.dossier,{ ...ligne, fichier: new File(["faux"],"x.jpg") })).rejects.toThrow();
    await enregistrerGarantie(pool,b.dossier,ligne);
    await expect(enregistrerGarantie(pool,b.dossier,{ ...ligne, echeance: "2027-01-02" })).rejects.toThrow("déjà");
    await expect(enregistrerGarantie(pool,b.dossier,{ ...ligne, famille: "decennale",reception: "2022-01-01" }))
      .rejects.toThrow("incompatibles");
    await expect(lirePreuve(pool,{ ...b.dossier, organisationId: autre.organisationId },"biennale")).rejects.toThrow();
    for (const compte of [b.locataire,autre.bailleur]) {
      session.compte = compte;
      await expect(lire()).rejects.toThrow();
      await expect(b.voir()).rejects.toThrow();
      await expect(enregistrerGarantie(pool,b.dossier,ligne)).rejects.toThrow("refusé");
    }
    const { rows: [droits] } = await pool.query(
      `select relrowsecurity,has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') acces
       from pg_class where oid='socle.reperes_garanties'::regclass`);
    expect(droits).toEqual({ relrowsecurity: true,acces: false });
    await expect(pool.query(readFileSync("supabase/retours-arriere/20261222142725_socle_reperes_garanties.retour.sql","utf8")))
      .rejects.toThrow("Retour refusé");
    session.compte = b.bailleur;
    expect(await lire()).toMatch(/^data:image\/jpeg;base64,/);
  }));
