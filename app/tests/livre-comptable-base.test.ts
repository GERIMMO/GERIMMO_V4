import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const ouvrir = "select public.ouvrir_exercice_comptable($1,$2,$3,$4,$5,$6,$7) id";
const valider = "select public.valider_ecriture_comptable($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id";
const fermer = "select public.cloturer_exercice_comptable($1,$2,$3)";
const apport = [{ compte: "512", intitule: "Banque", debit: 100000, credit: 0 }, { compte: "101", intitule: "Capital", debit: 0, credit: 100000 }];
const recette = [{ compte: "512", intitule: "Banque", debit: 60000, credit: 0 }, { compte: "706", intitule: "Locations", debit: 0, credit: 60000 }];
const depense = [{ compte: "615", intitule: "Entretien", debit: 15000, credit: 0 }, { compte: "512", intitule: "Banque", debit: 0, credit: 15000 }];

describe.skipIf(!url)("Livre comptable sur base fictive", () => {
  let db: Client;
  const [owner, autre, org, autreOrg, entite, autreEntite, loueur] = Array.from({ length: 7 }, () => randomUUID());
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
    for (const id of [owner, autre]) {
      await db.query("insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,'{}','{}')", [id, `livre-${id}@example.invalid`]);
    }
    await db.query("insert into organizations(id,name,status,type) values($1,'TEST livre','active','proprietaire_direct'),($2,'TEST autre livre','active','proprietaire_direct')", [org, autreOrg]);
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct'),($3,$4,'proprietaire_direct')", [owner, org, autre, autreOrg]);
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'SCI de recette','SCI'),($3,$4,'Autre SCI de recette','SCI'),($5,$2,'Loueur de recette','Personne physique')", [entite, org, autreEntite, autreOrg, loueur]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      select $1,$2,a,1,'SCI','is','reel','non_concerne','Données fictives',$3 from (values (2024),(2025),(2026)) as exercices(a)`, [org, entite, owner]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'Personne physique','ir','non_concerne','reel','Données fictives',$3)`, [org, loueur, owner]);
  });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("valide, numérote, corrige, clôture et reporte les soldes avec le résultat", async () => {
    await as(owner);
    await refus(ouvrir, [org, autreEntite, "123456782", "is", "2024-01-01", "2024-12-31", true], "Choisissez une entité de cet espace");
    const args = [org, entite, "123456782", "is", "2024-01-01", "2024-12-31", true];
    const exercice = (await db.query(ouvrir, args)).rows[0].id;
    expect((await db.query(ouvrir, args)).rows[0].id).toBe(exercice);
    const ecrire = (jour: string, lignes: object[], journal = "BQ", id = randomUUID()) => [
      org, exercice, id, journal, jour, jour, "Justificatif fictif", null, "Opération fictive", JSON.stringify(lignes),
    ];
    await refus(valider, ecrire("2024-01-05", recette), "Validez d’abord les soldes d’ouverture");
    await db.query(valider, ecrire("2024-01-01", apport, "AN"));
    await refus(valider, ecrire("2024-01-05", [recette[0], { ...recette[1], credit: 60001 }]), "Le total des débits doit égaler le total des crédits");
    await refus(valider, ecrire("2024-01-05", [{ ...recette[0], compte: "51B" }, recette[1]]), "compte commençant par trois chiffres");
    await refus(valider, ecrire("2024-01-05", [{ ...recette[0], intitule: "Nom différent" }, recette[1]]), "Un compte doit garder le même intitulé");
    await refus(valider, ecrire("2024-01-05", apport, "AN"), "Les soldes d’ouverture doivent être la première écriture");
    const operation = ecrire("2024-01-05", recette);
    const encaissement = (await db.query(valider, operation)).rows[0].id;
    expect((await db.query(valider, operation)).rows[0].id).toBe(encaissement);
    const mauvaisFrais = (await db.query(valider, ecrire("2024-02-01", depense))).rows[0].id;
    const extourner = "select public.extourner_ecriture_comptable($1,$2,$3,$4,$5,$6)";
    const correction = [org, exercice, mauvaisFrais, randomUUID(), "2024-02-02", "Erreur de ventilation"];
    await db.query(extourner, correction);
    await db.query(extourner, correction);
    await refus(extourner, [org, exercice, mauvaisFrais, randomUUID(), "2024-02-02", "Autre erreur"], "Une contre-écriture a déjà été validée");
    const numero = (await db.query("select numero from compta_ecritures_validees where exercice_id=$1 order by numero", [exercice])).rows;
    expect(numero).toEqual([{ numero: 1 }, { numero: 2 }, { numero: 3 }, { numero: 4 }]);
    await refus("delete from compta_ecritures_validees where id=$1", [encaissement], "permission denied");
    await refus(fermer, [org, exercice, false], "Confirmez la vérification");
    await db.query(fermer, [org, exercice, true]);
    expect((await db.query("select clos_le is not null clos from compta_exercices where id=$1", [exercice])).rows).toEqual([{ clos: true }]);
    await refus(valider, ecrire("2024-12-01", depense), "Cet exercice est clôturé");
    await refus(ouvrir, [org, entite, "123456782", "is", "2025-02-01", "2025-12-31", false], "Ouvrez le nouvel exercice après");
    const suivant = (await db.query(ouvrir, [org, entite, "123456782", "is", "2025-01-01", "2025-12-31", false])).rows[0].id;
    expect((await db.query("select numero,journal,lignes from compta_ecritures_validees where exercice_id=$1", [suivant])).rows)
      .toEqual([{ numero: 1, journal: "AN", lignes: [
        { compte: "101", intitule: "Capital", debit: 0, credit: 100000 },
        { compte: "120", intitule: "Résultat de l’exercice – bénéfice", debit: 0, credit: 60000 },
        { compte: "512", intitule: "Banque", debit: 160000, credit: 0 },
      ] }]);
    const dossier = "select public.preparer_resultat_fiscal_comptable($1,$2,$3,$4,$5,$6,$7,$8) id";
    await refus(dossier, [org, suivant, 0, 1000, 0, 0, "Retraitement fictif", true], "Clôturez l’exercice");
    const venteSuivante = [org, suivant, randomUUID(), "BQ", "2025-01-05", "2025-01-05", "Loyer 2025", null, "Recette suivante", JSON.stringify(recette)];
    await db.query(valider, venteSuivante);
    await db.query(fermer, [org, suivant, true]);
    await refus(dossier, [org, suivant, 0, 1000, 0, 62000, "Retraitement fictif", true], "Les déficits imputés dépassent");
    await refus(dossier, [org, suivant, 0, 200000000, 0, 150030001, "Retraitement fictif", true], "Les déficits imputés dépassent le plafond");
    const dossierParams = [org, suivant, 0, 1000, 0, 21000, "Retraitement fictif", true];
    const resultat = (await db.query(dossier, dossierParams)).rows[0].id;
    expect((await db.query(dossier, dossierParams)).rows[0].id).toBe(resultat);
    await refus(dossier, [org, suivant, 0, 2000, 0, 21000, "Autre retraitement", true], "Un autre dossier a été enregistré");
    await as(autre);
    expect((await db.query("select id from compta_exercices where organization_id=$1", [org])).rows).toEqual([]);
    expect((await db.query("select id from compta_ecritures_validees where exercice_id=$1", [suivant])).rows).toEqual([]);
    expect((await db.query("select id from compta_dossiers_fiscaux where exercice_id=$1", [suivant])).rows).toEqual([]);
    await refus(fermer, [org, suivant, true], "Accès refusé");
  });

  it("protège la dotation annuelle LMNP des doubles saisies, puis permet une correction", async () => {
    await as(owner);
    const exercice = (await db.query(ouvrir, [org, loueur, "987654324", "bic_reel", "2025-01-01", "2025-12-31", false])).rows[0].id;
    const operer = () => [org, exercice, randomUUID(), "OD", "2025-12-31", "2025-12-31", "AMORT-LMNP-2025", null, "Dotation fictive", JSON.stringify([
      { compte: "68112", intitule: "Dotation", debit: 12000, credit: 0 },
      { compte: "28184", intitule: "Amortissement du mobilier", debit: 0, credit: 12000 },
    ])];
    const operation = operer();
    const originale = (await db.query(valider, operation)).rows[0].id;
    expect((await db.query(valider, operation)).rows[0].id).toBe(originale);
    await refus(valider, operer(), "La dotation annuelle est déjà validée");
    await db.query("select public.extourner_ecriture_comptable($1,$2,$3,$4,$5,$6)",
      [org, exercice, originale, randomUUID(), "2025-12-31", "Plan corrigé"]);
    expect((await db.query(valider, operer())).rows[0].id).not.toBe(originale);
    await db.query(fermer, [org, exercice, true]);
    const dossier = "select public.preparer_resultat_fiscal_comptable($1,$2,$3,$4,$5,$6,$7,$8) id";
    await refus(dossier, [org, exercice, 0, 15000, 0, 1, "Dossier LMNP fictif", true], "reportez les déficits antérieurs dans la déclaration personnelle");
    expect((await db.query(dossier, [org, exercice, 0, 15000, 0, 0, "Dossier LMNP fictif", true])).rows[0].id).toBeTruthy();
  });
});
