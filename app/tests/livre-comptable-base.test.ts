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
  const [owner, autre, org, autreOrg, entite, autreEntite, loueur, societe, sciIr] = Array.from({ length: 9 }, () => randomUUID());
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
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'SCI de recette','SCI'),($3,$4,'Autre SCI de recette','SCI'),($5,$2,'Loueur de recette','Personne physique'),($6,$2,'Société d’inventaire fictive','SCI'),($7,$2,'SCI à l’IR fictive','SCI')", [entite, org, autreEntite, autreOrg, loueur, societe, sciIr]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      select $1,$2,a,1,'SCI','is','reel','non_concerne','Données fictives',$3 from (values (2024),(2025),(2026)) as exercices(a)`, [org, entite, owner]);
    await db.query(`insert into fiscal_profils_detenteurs(organization_id,person_id,annee,version,qualite,imposition,location_nue,location_meublee,justification,auteur)
      values($1,$2,2025,1,'Personne physique','ir','non_concerne','reel','Données fictives',$3),
      ($1,$4,2025,1,'SCI','is','reel','non_concerne','Données fictives',$3),
      ($1,$5,2025,1,'SCI','ir','reel','non_concerne','Données fictives',$3)`, [org, loueur, owner, societe, sciIr]);
  });
  afterAll(async () => { await db?.query("rollback"); await db?.end(); });

  it("réconcilie les fonds d’un mandat au centime et invalide le pointage après correction", async () => {
    const [agence, mandant, mandat] = Array.from({ length: 3 }, () => randomUUID());
    await db.query("reset role");
    await db.query("insert into organizations(id,name,status,type) values($1,'TEST fonds mandants','active','agence')", [agence]);
    await db.query("insert into memberships(account_id,organization_id,role) values($1,$2,'admin_agence')", [owner, agence]);
    await db.query("insert into persons(id,organization_id,nom,qualite) values($1,$2,'Mandant fictif','Personne physique')", [mandant, agence]);
    await db.query("insert into mandats(id,organization_id,person_id,etat,date_debut) values($1,$2,$3,'actif','2025-01-01')", [mandat, agence, mandant]);
    const ouvrirFonds = "select public.ouvrir_compte_fonds_mandants($1,$2,$3) id";
    const mouvement = "select public.enregistrer_mouvement_fonds($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id";
    const pointage = "select public.rapprocher_fonds_mandants($1,$2,$3,$4,$5,$6,$7) id";
    await as(owner);
    const compte = (await db.query(ouvrirFonds, [agence, "Banque de recette", "2025-07-01"])).rows[0].id;
    expect((await db.query(ouvrirFonds, [agence, "Banque de recette", "2025-07-01"])).rows[0].id).toBe(compte);
    const saisir = (jour: string, type: string, montant: number, ref: string, tva = 0) =>
      [agence, compte, randomUUID(), mandat, jour, type, "proprietaire", montant, tva, ref, null];
    await db.query(mouvement, saisir("2025-07-01", "solde_ouverture", 100000, "Solde vérifié"));
    const loyer = saisir("2025-07-03", "encaissement_loyer", 80000, "LO-3");
    const versement = saisir("2025-07-15", "versement_proprietaire", 10000, "VP-15");
    await db.query(mouvement, loyer);
    await db.query(mouvement, versement);
    expect((await db.query(mouvement, loyer)).rows[0].id).toBe(loyer[2]);
    await refus(mouvement, saisir("2025-07-03", "encaissement_loyer", 80000, "LO-3"), "existe déjà");
    await refus(mouvement, saisir("2025-07-13", "versement_proprietaire", 10000, "TVA fictive", 2000), "Vérifiez le type");
    const lignes = [{ jour: "2025-07-03", centimes: 80000, ecritures: [loyer[2]] },
      { jour: "2025-07-15", centimes: -10000, ecritures: [versement[2]] }];
    const base = [agence, compte, "2025-07-01", 0, 100000, 170000];
    await refus(pointage, [...base.slice(0, 4), 99000, 170000, JSON.stringify(lignes)], "Le solde d’ouverture");
    await refus(pointage, [...base.slice(0, 5), 170001, JSON.stringify(lignes)], "Le solde de fin");
    await refus(pointage, [...base, JSON.stringify([lignes[0], { ...lignes[1], ecritures: [loyer[2]] }])], "Rapprochez chaque mouvement actif");
    const controle = [...base, JSON.stringify(lignes)];
    expect((await db.query(pointage, controle)).rows[0].id).toBe((await db.query(pointage, controle)).rows[0].id);
    const lire = async () => (await db.query("select version,a_revoir from public.pointages_fonds_mandants($1,$2,2025)", [agence, compte])).rows;
    expect(await lire()).toEqual([{ version: 1, a_revoir: false }]);
    await db.query(mouvement, [agence, compte, randomUUID(), null, null, null, null, 0, 0, "Versement corrigé", versement[2]]);
    expect(await lire()).toEqual([{ version: 1, a_revoir: true }]);
    expect((await db.query("select id from mouvements_mandants where compte_fonds_id=$1", [compte])).rowCount).toBe(4);
    await as(autre);
    await refus(ouvrirFonds, [agence, "Autre compte", "2025-07-01"], "Accès refusé");
    expect((await db.query("select id from mouvements_mandants where compte_fonds_id=$1", [compte])).rows).toEqual([]);
  });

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
    const annexe = "select public.preparer_annexes_simplifiees($1,$2,$3,$4,$5) id";
    const valeurs = { cvae: { mode: "neant", cases: {}, debut: "", fin: "", cessation: "" }, societe: true,
      capital: [{ nature: "morale", nom: "Associé fictif", parts: 100 }], filiales: [], justification: "Pièces fictives" };
    const cadre = [org, suivant, 0, JSON.stringify(valeurs), true];
    await refus(annexe, [org, exercice, 0, JSON.stringify(valeurs), true], "Confirmez le dossier fiscal simplifié");
    expect((await db.query(dossier, [org, exercice, 0, 0, 0, 0, "Exercice historique fictif", true])).rows[0].id).toBeTruthy();
    const donneesHistoriques = { ...valeurs, cvae: { mode: "calcul", cases: { "105": 1000, "116": 2000 }, debut: "", fin: "", cessation: "" } };
    expect((await db.query(annexe, [org, exercice, 0, JSON.stringify(donneesHistoriques), true])).rows[0].id).toBeTruthy();
    await refus(annexe, [org, suivant, 0, JSON.stringify({ ...valeurs, capital: [] }), true], "Vérifiez le détail du capital");
    expect((await db.query(annexe, cadre)).rows[0].id).toBe((await db.query(annexe, cadre)).rows[0].id);
    await refus(annexe, [org, suivant, 0, JSON.stringify({ ...valeurs, justification: "Autres pièces fictives" }), true], "Une autre version");
    await as(autre);
    expect((await db.query("select id from compta_annexes_simplifiees where exercice_id=$1", [suivant])).rows).toEqual([]);
    await refus(annexe, cadre, "Accès refusé");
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

  it("comptabilise une vente en un seul geste et conserve son historique si elle est corrigée", async () => {
    await as(owner);
    const exercice = (await db.query(ouvrir, [org, societe, "987654320", "is", "2025-01-01", "2025-12-31", true])).rows[0].id;
    await db.query(valider, [org, exercice, randomUUID(), "AN", "2025-01-01", "2025-01-01", "Reprise fictive", null, "Balance d’ouverture", JSON.stringify([
      { compte: "2184", intitule: "Mobilier", debit: 100000, credit: 0 },
      { compte: "28184", intitule: "Amortissement du mobilier", debit: 0, credit: 40000 },
      { compte: "29184", intitule: "Dépréciation du mobilier", debit: 0, credit: 5000 },
      { compte: "101", intitule: "Capital", debit: 0, credit: 55000 },
    ])]);
    const sortie = "select public.comptabiliser_sortie_immobilisation($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) id";
    const params = [org, exercice, randomUUID(), "2025-05-03", "2025-05-03", "VENTE-TEST", null, "MOB-1", "Cession fictive", "cession",
      "2184", "28184", "29184", 100000, 40000, 5000, 80000, 16000, true];
    const modifier = (i: number, valeur: unknown) => params.map((p, index) => index === i ? valeur : p);
    await refus(sortie, modifier(13, 100001), "Les soldes à la date de sortie ne couvrent pas");
    const id = (await db.query(sortie, params)).rows[0].id;
    expect((await db.query(sortie, params)).rows[0].id).toBe(id);
    await refus(sortie, modifier(2, randomUUID()), "Une sortie existe déjà");
    const { lignes } = (await db.query("select lignes from compta_ecritures_validees where id=$1", [id])).rows[0];
    expect(lignes).toEqual(expect.arrayContaining([
      expect.objectContaining({ compte: "2184", intitule: "Mobilier", credit: 100000 }),
      expect.objectContaining({ compte: "657", debit: 60000 }),
      expect.objectContaining({ compte: "7816", credit: 5000 }),
      expect.objectContaining({ compte: "462", debit: 96000 }),
      expect.objectContaining({ compte: "44571", credit: 16000 }),
    ]));
    await db.query("select public.extourner_ecriture_comptable($1,$2,$3,$4,$5,$6)",
      [org, exercice, id, randomUUID(), "2025-05-03", "Correction de la pièce"]);
    expect((await db.query(sortie, modifier(2, randomUUID()))).rows[0].id).not.toBe(id);
    expect((await db.query("select ecriture_id from compta_sorties_immobilisations where exercice_id=$1", [exercice])).rows).toHaveLength(2);
    await as(autre);
    expect((await db.query("select * from compta_sorties_immobilisations where exercice_id=$1", [exercice])).rows).toEqual([]);
    await refus(sortie, params, "Accès refusé");
  });

  it("versionne les cessions et droits d’une SCI fictive en contrôlant les parts à chaque acte", async () => {
    await as(owner);
    const enregistrer = "select public.enregistrer_droits_sci($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) id";
    const associes = [{ code: 1, nom: "Alex Fictif", pleine: 20 }, { code: 2, nom: "Camille Fictif", pleine: 50 },
      { code: 3, nom: "Morgan Fictif", pleine: 0 }, { code: 4, nom: "Sacha Fictif", pleine: 0 }];
    const demembrements = [{ nu: 3, usufruitier: 4, parts: 30 }];
    const cession = { jour: "2025-03-08", cedant: 1, acheteur: 2, droit: "pleine", parts: 10, acte: "Acte de recette" };
    const args = [org, sciIr, 2025, 0, 100, "Acte et statuts fictifs", JSON.stringify(associes), JSON.stringify(demembrements), JSON.stringify([cession]), true];
    const modifier = (i: number, valeur: unknown) => args.map((p, index) => index === i ? valeur : p);
    await refus(enregistrer, modifier(4, 130), "doivent correspondre au capital");
    await refus(enregistrer, modifier(8, JSON.stringify([{ ...cession, parts: 60 }])), "ne correspond pas aux droits détenus");
    await refus(enregistrer, modifier(8, JSON.stringify([{ ...cession, jour: "2025-02-31" }])), "Vérifiez les dates");
    await refus(enregistrer, modifier(1, societe), "Vérifiez la SCI et son régime");
    const id = (await db.query(enregistrer, args)).rows[0].id;
    expect((await db.query(enregistrer, args)).rows[0].id).toBe(id);
    await refus(enregistrer, modifier(5, "Autres statuts fictifs"), "Un autre dossier a été enregistré");
    const suivante = [...args];
    suivante[3] = 1;
    suivante[5] = "Autres statuts fictifs";
    expect((await db.query(enregistrer, suivante)).rows[0].id).not.toBe(id);
    expect((await db.query("select version from sci_droits_exercices where person_id=$1 order by version", [sciIr])).rows).toEqual([{ version: 1 }, { version: 2 }]);
    await as(autre);
    expect((await db.query("select id from sci_droits_exercices where person_id=$1", [sciIr])).rows).toEqual([]);
    await refus(enregistrer, args, "Accès refusé");
  });
});
