import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const sauvegarder = "select public.enregistrer_rapprochement_bancaire($1,$2,$3,$4,$5,$6,$7) id";
const etats = "select * from public.etats_rapprochements_bancaires($1, 2025)";

describe.skipIf(!url)("Pointage bancaire intégral en base fictive", () => {
  let db: Client;
  const [proprietaire, autre, org, autreOrg, entree, sortie, etrangere] = Array.from({ length: 7 }, () => randomUUID());
  const mois = "2025-11-01";
  const jour = "2025-11-04";
  const lignes = [
    { jour, centimes: 80000, ecritures: [entree], motif: null, libelle: "À ne pas conserver" },
    { jour, centimes: -15000, ecritures: [sortie], motif: null },
  ];
  const demande = [org, mois, 0, 100000, 165000, JSON.stringify(lignes), []];
  const as = async (id: string) => {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
  };
  async function refus(sql: string, args: unknown[], message: string) {
    await db.query("savepoint tentative");
    try { await expect(db.query(sql, args)).rejects.toThrow(message); }
    finally { await db.query("rollback to savepoint tentative"); await db.query("release savepoint tentative"); }
  }

  beforeAll(async () => {
    db = new Client({ connectionString: url });
    await db.connect();
    await db.query("begin");
    for (const id of [proprietaire, autre]) {
      await db.query("insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,'{}','{}')", [id, `compta-${id}@example.invalid`]);
    }
    await db.query("insert into organizations(id,name,status,type) values($1,'TEST pointage','active','proprietaire_direct'),($2,'TEST autre','active','proprietaire_direct')", [org, autreOrg]);
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [proprietaire, org, autre, autreOrg]);
    await db.query(`insert into ecritures(id,organization_id,date_piece,date_imputation,categorie,sens,montant) values
      ($1,$4,$6,$6,'Recette fictive','recette',800),($2,$4,$6,$6,'Dépense fictive','depense',150),($3,$5,$6,$6,'Hors espace','recette',800)`,
    [entree, sortie, etrangere, org, autreOrg, jour]);
  });

  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("contrôle les montants, la période et l’espace, déduplique et invalide après modification du journal", async () => {
    await as(proprietaire);
    await refus(sauvegarder, [org, mois, 0, 100000, 200000, JSON.stringify(lignes), []], "Les opérations ne justifient pas le solde de fin");
    await refus(sauvegarder, [org, mois, 0, 100000, 165000,
      JSON.stringify([{ ...lignes[0], ecritures: [etrangere] }, lignes[1]]), []], "des écritures restent à vérifier");
    await refus(sauvegarder, [org, mois, 0, 100000, 165000,
      JSON.stringify([{ ...lignes[0], jour: "2025-10-04" }, lignes[1]]), []], "Vérifiez toutes les lignes du relevé");
    await refus("delete from public.rapprochements_bancaires where organization_id = $1", [org], "permission denied");
    const premier = (await db.query(sauvegarder, demande)).rows[0].id;
    expect((await db.query(sauvegarder, demande)).rows[0].id).toBe(premier);
    expect((await db.query(etats, [org])).rows).toMatchObject([{ version: 1, a_revoir: false, mouvements_hors_journal: 0 }]);
    expect((await db.query("select mouvements from public.rapprochements_bancaires where id=$1", [premier])).rows[0].mouvements)
      .not.toContainEqual(expect.objectContaining({ libelle: expect.anything() }));
    await as(autre);
    await refus(etats, [org], "Accès refusé");
    await refus(sauvegarder, demande, "Accès refusé");
    expect((await db.query("select id from public.rapprochements_bancaires where organization_id=$1", [org])).rows).toEqual([]);
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','',true)");
    const ajout = (await db.query("insert into ecritures(organization_id,date_piece,date_imputation,categorie,sens,montant) values($1,$2,$2,'Frais','depense',20) returning id", [org, jour])).rows[0].id;
    await as(proprietaire);
    expect((await db.query(etats, [org])).rows).toMatchObject([{ version: 1, a_revoir: true }]);
    await refus(sauvegarder, [...demande.slice(0, 6), [ajout]], "Un autre pointage a été enregistré");
    await db.query(sauvegarder, [org, mois, 1, 100000, 165000, JSON.stringify(lignes), [ajout]]);
    expect((await db.query(etats, [org])).rows).toMatchObject([{ version: 2, a_revoir: false, ecritures_hors_releve: 1 }]);
  });

  it("ventile un prêt et ses qualifications en un seul geste sans accepter une pièce d’un autre espace", async () => {
    const [bien, lot, piece, echeance] = Array.from({ length: 4 }, () => randomUUID());
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','',true)");
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'TEST prêt','appartement','2 rue de recette','75001','Paris')", [bien, org]);
    await db.query("insert into lots(id,organization_id,bien_id,nom) values($1,$2,$3,'Studio test')", [lot, org, bien]);
    await db.query(`insert into fiscal_exercices_lots(organization_id,lot_id,annee,version,periodes,justification,regularisation230,quote_part230,justification230,auteur)
      values($1,$2,2025,1,'[{"debut":"2025-01-01","fin":"2025-12-31","regime":"nu","quote_part":100}]','Location nue fictive',0,100,'Pas de copropriété',$3)`, [org, lot, proprietaire]);
    await db.query(`insert into documents(id,organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
      values($1,$2,'autre','Justificatif fictif',$3,'application/pdf',10,$4)`, [piece, org, `${org}/justificatif.pdf`, piece]);
    await db.query("insert into document_liens(document_id,organization_id,entite,entite_id) values($1,$2,'lot',$3)", [piece, org, lot]);
    const sql = "select public.enregistrer_echeance_emprunt($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id";
    const args = [org, echeance, lot, piece, jour, 10000, 7000, 2000, 1000, true, "Prêt fictif"];
    await as(proprietaire);
    await refus(sql, [...args.slice(0, 5), 11000, ...args.slice(6)], "au centime près");
    await refus(sql, [...args.slice(0, 3), randomUUID(), ...args.slice(4)], "justificatif privé");
    expect((await db.query(sql, args)).rows[0].id).toBe(echeance);
    expect((await db.query(sql, args)).rows[0].id).toBe(echeance);
    expect((await db.query(`select e.montant::int montant,q.nature,q.rubrique
      from public.ecritures e join public.fiscal_qualifications_ecritures q on q.ecriture_id=e.id
      where e.echeance_emprunt_id=$1 order by e.montant`, [echeance])).rows).toEqual([
      { montant: 10, nature: "deductible", rubrique: "250" }, { montant: 20, nature: "deductible", rubrique: "250" },
      { montant: 70, nature: "non_deductible", rubrique: null },
    ]);
    await as(autre);
    await refus(sql, args, "Accès refusé");
    expect((await db.query("select id from echeances_emprunt where organization_id=$1", [org])).rowCount).toBe(0);
  });

  it("versionne les associés uniquement pour la SCI à l’IR de l’espace", async () => {
    const sci = randomUUID();
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims','',true)");
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'SCI de recette','SCI')", [sci, org]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'SCI','ir','reel','non_concerne','Données fictives',$3)`, [org, sci, proprietaire]);
    const sql = "select public.enregistrer_associes_sci($1,$2,$3,$4,$5,$6,$7,$8) id";
    const associes = JSON.stringify([{ nom: "Alice Exemple", parts: 60 }, { nom: "Bruno Exemple", parts: 40 }]);
    const modifiees = JSON.stringify([{ nom: "Alice Exemple", parts: 70 }, { nom: "Bruno Exemple", parts: 30 }]);
    const args = [org, sci, 2025, 0, 100, associes, true, true];
    await as(proprietaire);
    await refus(sql, [org, sci, 2025, 0, 101, associes, true, true], "doit correspondre au capital");
    await refus(sql, [org, sci, 2025, 0, 100, associes, true, false], "Confirmez cette répartition annuelle simple");
    const id = (await db.query(sql, args)).rows[0].id;
    expect((await db.query(sql, args)).rows[0].id).toBe(id);
    await refus(sql, [org,sci,2025,0,100,modifiees,true,true], "Une autre répartition a été enregistrée");
    await db.query(sql, [org, sci, 2025, 1, 100, modifiees, true, true]);
    expect((await db.query("select version,associes from sci_associes_exercices where person_id=$1 order by version", [sci])).rows)
      .toEqual([{ version: 1, associes: JSON.parse(associes) }, { version: 2, associes: JSON.parse(modifiees) }]);
    await as(autre);
    await refus(sql, args, "Accès refusé");
    expect((await db.query("select id from sci_associes_exercices where person_id=$1", [sci])).rowCount).toBe(0);
  });
});
