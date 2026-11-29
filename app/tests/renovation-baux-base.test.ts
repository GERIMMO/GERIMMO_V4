import { config } from "dotenv";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";
import { lendemain, situationBail, veille } from "../src/lib/renovation/regles";

config({ path: ".env.local" });
const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

/**
 * RÉNOVATION — le terme du bail rendu par la base, tel que l'écran « Rénovation et aides » le lit (29/11/2026).
 *
 * L'écran demande à la base `terme_bail(bail, veille de l'échéance)` et lit « terme + 1 jour » comme la date de la
 * reconduction (lib/renovation/regles.ts, `situationBail`). Ce contrat n'était écrit nulle part (relecture indépendante du
 * 29/11) : ce fichier le fixe sur la vraie fonction. Si la base changeait de convention (terme au jour anniversaire, autre
 * durée), ces attendus le diraient avant l'écran. Tout est joué dans une transaction annulée.
 */
describe.skipIf(!url)("Rénovation : le terme du bail calculé par la base (contrat lu par l'écran)", () => {
  let db: Client, org: string;
  const lots: Record<string, string> = {};
  const G = "2025-01-01", F = "2028-01-01", JOUR = "2026-11-29";

  async function bail(lot: string, debut: string, extra: Record<string, unknown> = {}): Promise<string> {
    const v = { type: "nu", meuble_etudiant: false, duree_reduite_evenement: null, ...extra };
    return (await db.query("insert into baux(organization_id,lot_id,type,date_debut,meuble_etudiant,duree_reduite_evenement) values($1,$2,$3,$4,$5,$6) returning id", [org, lots[lot], v.type, debut, v.meuble_etudiant, v.duree_reduite_evenement])).rows[0].id;
  }
  /** Le terme rendu par la base pour la veille de l'échéance : ce que l'écran reçoit. */
  const terme = async (id: string, seuil: string): Promise<string | null> => (await db.query("select public.terme_bail_calcule($1, $2::date)::text t", [id, veille(seuil)])).rows[0].t;

  beforeAll(async () => {
    if (!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:127\.0\.0\.1|localhost):[0-9]{1,5}\/gerimmo_ci_[a-z_]+$/.test(url)) throw Error("Base locale dédiée requise");
    db = new Client({ connectionString: url }); await db.connect(); await db.query("begin");
    org = (await db.query("insert into organizations(name,status,type) values('TEST RENOVATION BAUX','active','proprietaire_direct') returning id")).rows[0].id;
    const bien = (await db.query("insert into biens(organization_id,nom,type,address_line1,postal_code,city) values($1,'TEST Immeuble','immeuble','1 rue TEST','69003','Lyon') returning id", [org])).rows[0].id;
    const creerLot = async (nom: string, meuble: boolean, qualite: string | null) => {
      const id = (await db.query("insert into lots(organization_id,bien_id,nom,meuble) values($1,$2,$3,$4) returning id", [org, bien, `TEST ${nom}`, meuble])).rows[0].id as string;
      if (qualite !== null) {
        const personne = (await db.query("insert into persons(organization_id,nom,qualite) values($1,$2,$3) returning id", [org, `TEST bailleur ${nom}`, qualite])).rows[0].id;
        await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$3,100,'2020-01-01')", [org, id, personne]);
      }
      lots[nom] = id;
    };
    await creerLot("physique", false, "Personne physique");
    await creerLot("societe", false, "Personne morale");
    await creerLot("sans-qualite", false, null);
    await creerLot("meuble", true, "Personne physique");
  });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("location nue, personne physique : 3 ans ; le terme est le DERNIER JOUR de la période, la reconduction commence le lendemain", async () => {
    const id = await bail("physique", "2022-03-15");
    const t = await terme(id, G);
    expect(t).toBe("2025-03-14");
    // Terme + 1 jour = jour anniversaire du début : c'est la date que l'écran appelle « reconduit le ».
    expect(lendemain(t!)).toBe("2025-03-15");
    expect(situationBail({ debut: "2022-03-15", seuil: G, premierTerme: t, reconductible: true, jour: JOUR })).toEqual({ etat: "concerne", motif: "reconduction", depuis: "2025-03-15" });
  });

  it("terme la veille de l'échéance : la base le rend (date passée = la veille), la reconduction tombe le jour de l'échéance", async () => {
    const id = await bail("physique", "2022-01-01");
    const t = await terme(id, G);
    expect(t).toBe("2024-12-31");
    expect(situationBail({ debut: "2022-01-01", seuil: G, premierTerme: t, reconductible: true, jour: JOUR })).toEqual({ etat: "concerne", motif: "reconduction", depuis: "2025-01-01" });
    // Avec le jour de l'échéance au lieu de sa veille, la base sauterait cette reconduction : c'est pourquoi l'écran passe la veille.
    expect((await db.query("select public.terme_bail_calcule($1, $2::date)::text t", [id, G])).rows[0].t).toBe("2027-12-31");
  });

  it("bailleur personne morale : 6 ans ; propriétaire sans qualité enregistrée : la base retient 3 ans (d'où « sauf durée différente au contrat » à l'écran)", async () => {
    const societe = await terme(await bail("societe", "2022-03-15"), G);
    expect(societe).toBe("2028-03-14");
    expect(situationBail({ debut: "2022-03-15", seuil: G, premierTerme: societe, reconductible: true, jour: JOUR })).toEqual({ etat: "a_la_reconduction", terme: "2028-03-14", reconduction: "2028-03-15" });
    expect(await terme(await bail("sans-qualite", "2022-03-15"), G)).toBe("2025-03-14");
  });

  it("meublé d'un an et échéance à venir : la base rend le premier terme à compter de la veille, pas le terme en cours", async () => {
    const id = await bail("meuble", "2026-03-01", { type: "meuble" });
    const t = await terme(id, F);
    // Terme en cours : 28/02/2027 ; premier terme à compter du 31/12/2027 : 29/02/2028 (année bissextile).
    expect(t).toBe("2028-02-29");
    expect((await db.query("select public.terme_bail_calcule($1, $2::date)::text t", [id, JOUR])).rows[0].t).toBe("2027-02-28");
    expect(situationBail({ debut: "2026-03-01", seuil: F, premierTerme: t, reconductible: true, jour: JOUR })).toEqual({ etat: "a_la_reconduction", terme: "2028-02-29", reconduction: "2028-03-01" });
  });

  it("bail meublé étudiant : un seul terme, neuf mois après le début, quelle que soit la date demandée ; la case cochée sur un bail NU est ignorée", async () => {
    const etudiant = await bail("meuble", "2025-09-01", { type: "meuble", meuble_etudiant: true });
    expect(await terme(etudiant, F)).toBe("2026-05-31");
    expect(await terme(etudiant, G)).toBe("2026-05-31");
    expect(situationBail({ debut: "2025-09-01", seuil: F, premierTerme: "2026-05-31", reconductible: false, jour: JOUR })).toEqual({ etat: "sans_reconduction", terme: "2026-05-31", echu: true });
    // Même règle que l'écran (lib/renovation/lecture.ts) : « étudiant » seulement si le bail est meublé.
    expect(await terme(await bail("physique", "2022-03-15", { meuble_etudiant: true }), G)).toBe("2025-03-14");
  });

  it("location nue à durée réduite, ou sans date de début : la base ne calcule pas de terme", async () => {
    expect(await terme(await bail("physique", "2024-06-01", { duree_reduite_evenement: "Reprise pour raisons professionnelles" }), G)).toBeNull();
    const sansDebut = (await db.query("insert into baux(organization_id,lot_id,type) values($1,$2,'nu') returning id", [org, lots.physique])).rows[0].id;
    expect(await terme(sansDebut, G)).toBeNull();
    expect(situationBail({ debut: "2024-06-01", seuil: G, premierTerme: null, reconductible: true, jour: JOUR })).toEqual({ etat: "terme_inconnu" });
  });

  it("fins de mois : le terme reste le dernier jour de la période", async () => {
    // Début le 31/08 : terme le 30/08, reconduction le 31/08.
    expect(await terme(await bail("physique", "2022-08-31"), G)).toBe("2025-08-30");
    // Début le 29/02/2024, meublé d'un an : pas de 29/02/2025, terme le 28/02/2025, reconduction le 01/03/2025.
    const bissextile = await terme(await bail("meuble", "2024-02-29", { type: "meuble" }), G);
    expect(bissextile).toBe("2025-02-28");
    expect(lendemain(bissextile!)).toBe("2025-03-01");
  });
});
