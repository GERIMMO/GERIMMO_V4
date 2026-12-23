import type { Pool } from "pg";
import { expect } from "vitest";
import { executer } from "@/socle/interventions/commandes";
import { lireEspace } from "@/socle/interventions/lecture";
import { session, logement } from "./banc-intervention";
import { consultationTest } from "./banc-artisans";

// Entrée commune à la page d’intervention et au banc. La session vient du
// compte du serveur, jamais du rôle revendiqué par la personne dans la page.
export async function verifierRaccordSeuil(pool: Pool) {
  const autre = await logement(pool);
  const b = await consultationTest(pool);
  const espace = { role: "bailleur" as const, organisationId: b.org };
  const commande = { action: "seuil" as const, dossier: b.dossier, centimes: 10000, version: 0 };
  const enregistrer = () => executer(pool, commande);
  const lecture = () => lireEspace(pool, espace);

  expect(await lecture()).toMatchObject({ dossiers: [{ seuil: { centimes: null, version: 0 } }] });
  await expect(enregistrer().then(() => { throw new Error("réponse perdue"); })).rejects.toThrow("perdue");
  const seuil = { centimes: 10000, version: 1 };
  expect(await enregistrer()).toEqual(seuil);
  expect(await lecture()).toMatchObject({ dossiers: [{ seuil, offres: [] }] });
  const a = await b.devis("Alpha", 10001);
  expect(await lecture()).toMatchObject({ dossiers: [{ seuil, offres: [{ versionSeuil: 1, seuilCentimes: 10000 }] }] });

  for (const compte of [autre.bailleur, b.locataire, a.compte]) {
    session.compte = compte;
    await expect(enregistrer()).rejects.toThrow();
    expect(await lecture()).toMatchObject({ dossiers: [] });
  }
  session.compte = b.locataire;
  const locataire = await lireEspace(pool, { ...espace, role: "locataire" });
  expect(JSON.stringify(locataire)).not.toMatch(/seuil/i);
  session.compte = a.compte;
  expect(JSON.stringify(await lireEspace(pool, { role: "artisan" }))).not.toMatch(/seuil/i);

  session.compte = b.bailleur;
  const choix = { ...a.choix, versionSeuil: 1 };
  const decision = { action: "choisir" as const, dossier: b.dossier, choix };
  await expect(executer(pool, decision)).rejects.toThrow("dépassement");
  expect(await b.faits()).toEqual([]);
  const accord = { ...decision, choix: { ...choix, depassementAccepte: 10000 } };
  await executer(pool, accord);
  await executer(pool, accord);
  expect(await b.missions()).toHaveLength(1);
  expect(await b.faits()).toHaveLength(1);
  expect(await lecture()).toMatchObject({ dossiers: [{ seuil: null, offres: null }] });
}
