import { createHash } from "node:crypto";
import { Client } from "pg";
import { expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);
const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest("hex");

it.skipIf(!url)("immeuble fictif : trois appartements, deux caves, deux garages et trois régularisations annuelles", async () => {
  const db = new Client({ connectionString: url });
  await db.connect();
  const id = async (sql: string, args: unknown[] = []) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
  async function compte() {
    return id(`insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values(gen_random_uuid(),'00000000-0000-0000-0000-000000000000','authenticated','authenticated',gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
  }
  async function session(compte: string) {
    await db.query("reset role");
    await db.query("select set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated')::text,true)", [compte]);
    await db.query("set local role authenticated");
  }
  async function refus(sql: string, args: unknown[], motif: RegExp) {
    await db.query("savepoint refus");
    await expect(db.query(sql, args)).rejects.toThrow(motif);
    await db.query("rollback to savepoint refus");
  }
  try {
    await db.query("begin");
    const org = await id(`insert into public.organizations(name,status,type,address_line1,postal_code,city,email_contact)
      values('Immeuble des tests','active','proprietaire_direct','1 rue fictive','75001','Paris','bailleur@example.invalid') returning id`);
    const gestionnaire = await compte();
    const etranger = await compte();
    const donneesLots = [
      { nom: "Appartement 1", surface_m2: 40, pieces: 2, type_lot: "logement" },
      { nom: "Appartement 2", surface_m2: 55, pieces: 3, type_lot: "logement" },
      { nom: "Appartement 3", surface_m2: 70, pieces: 4, type_lot: "logement" },
      { nom: "Cave 1", type_lot: "cave" }, { nom: "Cave 2", type_lot: "cave" },
      { nom: "Garage 1", type_lot: "parking_garage" }, { nom: "Garage 2", type_lot: "parking_garage" },
    ];
    await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [gestionnaire, org]);
    await session(gestionnaire);
    const creation = await db.query(`select public.creer_bien_verifie($1,gen_random_uuid(),$2) creation`, [org, {
      nom: "Immeuble fictif", type: "immeuble", address_line1: "1 rue fictive", postal_code: "75001", city: "Paris",
      annee_construction: 1995, acces_tic: "Néant", parties_communes: "Entrée", lots: donneesLots,
    }]);
    const bien = creation.rows[0].creation.bien_id as string;
    const { rows: lots } = await db.query<{ id: string; nom: string; type_lot: string; pieces: number | null; blocages: string[] }>(`
      select id,nom,type_lot,pieces,public.lot_blocages_location(id) blocages from public.lots where bien_id=$1 order by nom`, [bien]);
    const logements = lots.filter(lot => lot.type_lot === "logement");
    const annexes = lots.filter(lot => lot.type_lot !== "logement");
    expect(lots.map(lot => lot.type_lot)).toEqual(donneesLots.map(lot => lot.type_lot));
    expect(logements.every(lot => lot.blocages.some(message => /DPE/.test(message)))).toBe(true);
    expect(annexes.every(lot => lot.pieces === null && lot.blocages.every(message => !/DPE|Surface manquante/.test(message)))).toBe(true);

    const cle = (categorie: string, parts: number[]) => id(`select public.valider_cle_repartition($1,'surface',$2,'2025-01-01',$3) id`, [bien,
      JSON.stringify(lots.map((lot, index) => ({ lot_id: lot.id, pourcentage: parts[index] ?? 0 }))), categorie]);
    const eauCle = await cle("eau", [33.34, 33.33, 33.33]);
    const electriciteCle = await cle("electricite_commune", [40, 35, 25]);
    expect((await db.query("select id from public.cles_repartition where bien_id=$1 and invalidated_at is null", [bien])).rows.map(l => l.id).sort()).toEqual([eauCle, electriciteCle].sort());

    await db.query("reset role");
    const baux: string[] = [];
    const locataires: string[] = [];
    for (const logement of logements) {
      const locataire = await compte();
      locataires.push(locataire);
      await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'locataire')", [locataire, org]);
      const personne = await id("insert into public.persons(organization_id,nom,account_id) values($1,'Locataire fictif',$2) returning id", [org, locataire]);
      const bail = await id(`insert into public.baux(organization_id,lot_id,type,locataire_principal,date_debut,loyer_hc,charges,depot_garantie,charges_mode)
        values($1,$2,'nu',$3,'2025-01-01',500,25,500,'provision') returning id`, [org, logement.id, personne]);
      baux.push(bail);
      await db.query("update public.baux set etat='actif' where id=$1", [bail]);
      await db.query("update public.lots set etat='loue' where id=$1", [logement.id]);
      await db.query("update public.baux set loyers_suivis_depuis=null where id=$1", [bail]);
      await db.query(`insert into public.appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du)
        select $1,$2,mois::date,mois::date+4,500,25,525 from generate_series('2025-01-01'::date,'2025-12-01'::date,'1 month') mois`, [org, bail]);
    }
    await session(gestionnaire);
    const creerContrat = (categorie: string, fournisseur: string, payeur = "proprietaire") => id(`insert into public.contrats_fourniture
      (organization_id,bien_id,fournisseur,categorie,role_souscripteur,role_payeur,periodicite_mois) values($1,$2,$3,$4,'proprietaire',$5,12) returning id`, [org, bien, fournisseur, categorie, payeur]);
    const eau = await creerContrat("eau", "Eau fictive");
    const electricite = await creerContrat("electricite_commune", "Électricité des communs fictive");
    const direct = await creerContrat("eau", "Facture payée directement", "locataire");
    const creerFacture = async (contrat: string, reference: string, fin: string, montant: number, consommation: number | null = null) => {
      const doc = await id(`insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
        values($1,'justificatif',$2,$1::uuid::text||'/'||$2||'.pdf','application/pdf',123,$3) returning id`, [org, reference, empreinte(reference)]);
      return id(`insert into public.factures_fourniture(organization_id,contrat_id,document_id,reference,periode_debut,periode_fin,total_cents,consommation)
        values($1,$2,$3,$4,'2025-01-01',$5,$6,$7) returning id`, [org, contrat, doc, reference, fin, montant, consommation]);
    };
    const factureEau = await creerFacture(eau, "EAU-FICTIVE", "2026-01-01", 60000, 60);
    const factureElec = await creerFacture(electricite, "ELEC-FICTIVE", "2025-12-31", 36000);
    const factureDirecte = await creerFacture(direct, "DIRECTE-FICTIVE", "2025-12-31", 1000);
    const releves = [];
    for (const [index, logement] of logements.entries()) {
      const compteur = await id(`insert into public.compteurs_consommation(organization_id,bien_id,lot_id,contrat_id,type,unite,libelle,index_initial,date_index_initial,prochaine_demande)
        values($1,$2,$3,$4,'eau_froide','m3',$5,100,'2025-01-01','2026-01-01') returning id`, [org, bien, logement.id, eau, logement.nom]);
      await db.query("select public.enregistrer_releve_compteur($1,$2,$3,'2026-01-01')", [org, compteur, 110 + 10 * index]);
      releves.push({ lot_id: logement.id, bail_id: baux[index], compteur_id: compteur, poids: 1, recuperable: true });
    }
    await refus("update public.compteurs_consommation set contrat_id=$1 where id=$2", [electricite, releves[0].compteur_id], /même fluide/i);
    const repartition = (facture: string, lignes: object[], mode = "cle") => id(`select public.preparer_repartition_fourniture($1,$2,'Décompte annuel fictif',$3) id`, [facture, JSON.stringify(lignes), mode]);
    const partsElec = logements.map((lot, index) => ({ lot_id: lot.id, bail_id: baux[index], poids: [40, 35, 25][index], recuperable: true }));
    await refus("select public.preparer_repartition_fourniture($1,$2,'Exclusion non respectée')", [factureElec, JSON.stringify([...partsElec, { lot_id: annexes[0].id, poids: 1, recuperable: false }])], /lots répartis/i);
    await refus("select public.preparer_repartition_fourniture($1,$2,'Proportions incompatibles')", [factureElec,
      JSON.stringify(partsElec.map(part => ({ ...part, poids: 1 })))], /proportions/i);
    await refus("select public.payer_facture_fourniture($1,$2,'2026-01-02')", [org, factureDirecte], /directement/i);
    await refus("select public.preparer_repartition_fourniture($1,$2,'Charge directe sans deuxième paiement')", [factureDirecte, JSON.stringify(partsElec)], /seconde fois/i);
    const repartitions = [await repartition(factureEau, releves, "consommations"), await repartition(factureElec, partsElec)];
    for (const [index, r] of repartitions.entries()) {
      await db.query("select public.valider_repartition_fourniture($1,(select empreinte from public.repartitions_fourniture where id=$1))", [r]);
      await db.query("select public.payer_facture_fourniture($1,$2,'2026-01-02')", [org, [factureEau, factureElec][index]]);
    }
    const journal = await db.query(`select l.nom,sum(e.montant)::float montant from public.ecritures e
      join public.ecritures_factures_fourniture lien on e.id=lien.ecriture_id join public.lots l on l.id=e.lot_id
      where e.organization_id=$1 and lien.repartition_id=any($2::uuid[]) group by l.nom order by l.nom`, [org, repartitions]);
    expect(journal.rows).toEqual([{ nom: "Appartement 1", montant: 244 }, { nom: "Appartement 2", montant: 326 }, { nom: "Appartement 3", montant: 390 }]);
    const documents = [];
    for (const [index, bail] of baux.entries()) {
      const brouillon = await id("select public.preparer_regularisation_fourniture($1,$2,2025) id", [org, bail]);
      const regularisation = await id(`select public.emettre_regularisation_fourniture($1,$2,(select empreinte from public.brouillons_regularisation_fourniture where id=$2),true,false,false,$3,'application/pdf',123,$4) id`, [org, brouillon, `${org}/regularisation-${index}.pdf`, empreinte(brouillon)]);
      const reg = (await db.query(`select provisions::float,charges_reelles::float,ecart::float,justificatif_document from public.regularisations_charges where id=$1`, [regularisation])).rows[0];
      expect(reg).toMatchObject({ provisions: 300, charges_reelles: [244, 326, 390][index], ecart: [56, -26, -90][index] });
      documents.push(reg.justificatif_document);
    }
    await session(locataires[0]);
    expect((await db.query("select document_id from public.mes_pieces_locataire($1) where document_id=any($2::uuid[])", [org, documents])).rows).toEqual([{ document_id: documents[0] }]);
    await db.query("set constraints all immediate");
    await session(etranger);
    expect((await db.query("select id from public.cles_repartition where bien_id=$1", [bien])).rows).toEqual([]);
    await refus("select public.valider_cle_repartition($1,'surface','[]','2025-01-01','entretien')", [bien], /introuvable/i);
  } finally {
    await db.query("rollback");
    await db.end();
  }
}, 30_000);
