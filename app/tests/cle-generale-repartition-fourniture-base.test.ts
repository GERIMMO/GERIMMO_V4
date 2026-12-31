import { createHash } from "node:crypto";
import { Client } from "pg";
import { expect, it } from "vitest";
import { verifierBaseDeTest } from "./garde-base";

const url = process.env.SUPABASE_DB_URL;
verifierBaseDeTest(url);

it.skipIf(!url)("vérifie la clé générale à la préparation et à la validation, y compris les frais fixes", async () => {
  const db = new Client({ connectionString: url });
  await db.connect();
  const id = async (sql: string, args: unknown[] = []) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
  const sqlPreparer = "select public.preparer_repartition_fourniture($1,$2,'Répartition de la facture fictive',$3) id";
  const sqlValider = "select public.valider_repartition_fourniture($1,(select empreinte from public.repartitions_fourniture where id=$1))";
  async function refus(sql: string, args: unknown[], motif: RegExp) {
    await db.query("savepoint refus");
    await expect(db.query(sql, args)).rejects.toThrow(motif);
    await db.query("rollback to savepoint refus");
  }

  try {
    await db.query("begin");

    const compte = await id(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',gen_random_uuid()||'@example.invalid','x',now(),'{}','{}',now(),now(),'','','','','') returning id`);
    const org = await id("insert into public.organizations(name,status,type) values('Banc fictif de répartition','active','proprietaire_direct') returning id");
    await db.query("insert into public.memberships(account_id,organization_id,role) values($1,$2,'proprietaire_direct')", [compte, org]);
    await db.query("select set_config('request.jwt.claims',json_build_object('sub',$1::text,'role','authenticated')::text,true)", [compte]);
    await db.query("set local role authenticated");

    const bien = await id(`insert into public.biens(organization_id,nom,type,address_line1,postal_code,city)
      values($1,'Immeuble fictif','immeuble','1 rue fictive','75001','Paris') returning id`, [org]);
    const ajouterLot = (nom: string) => id(
      "insert into public.lots(organization_id,bien_id,nom,surface_m2,pieces) values($1,$2,$3,45,2) returning id", [org, bien, nom],
    );
    const lots = [await ajouterLot("Logement A"), await ajouterLot("Logement B"), await ajouterLot("Logement C")];
    const contrat = await id(`insert into public.contrats_fourniture(organization_id,bien_id,fournisseur,categorie,role_souscripteur,role_payeur)
      values($1,$2,'Eau fictive','eau','proprietaire','proprietaire') returning id`, [org, bien]);
    const debut = "2025-02-01";
    const fin = "2025-03-01";
    const creerFacture = async (reference: string, { frais = 0, consommation = null as number | null, du = debut, au = fin } = {}) => {
      const document = await id(`insert into public.documents(organization_id,type,titre,storage_path,mime_type,taille_octets,empreinte)
        values($1,'justificatif',$2,$1::uuid::text||'/'||$2||'.pdf','application/pdf',123,$3) returning id`,
      [org, reference, createHash("sha256").update(org + reference).digest("hex")]);
      return id(`insert into public.factures_fourniture(organization_id,contrat_id,document_id,reference,periode_debut,periode_fin,total_cents,frais_fixes_cents,consommation)
        values($1,$2,$3,$4,$5,$6,10000,$7,$8) returning id`, [org, contrat, document, reference, du, au, frais, consommation]);
    };
    const parts = (poids: number[]) => JSON.stringify(poids.map((part, i) => ({ lot_id: lots[i], poids: part, recuperable: false })));
    const cle = (pourcentages: number[]) => JSON.stringify(lots.map((lot_id, i) => ({ lot_id, pourcentage: pourcentages[i] ?? 0 })));
    const lireRepartition = async (repartition: string) => {
      const { rows } = await db.query(`select r.statut, r.source->>'cle_categorie' cle,
          (l->>'variable_cents')::int variable, (l->>'fixe_cents')::int fixe
        from public.repartitions_fourniture r cross join lateral jsonb_array_elements(r.lignes) l
        join public.lots lot on lot.id=(l->>'lot_id')::uuid where r.id=$1 order by lot.nom`, [repartition]);
      return rows;
    };

    // Deux anciens brouillons sans trace de clé. Le décompte conforme reste validable après la reprise.
    const ancienIncorrect = await id(sqlPreparer, [await creerFacture("ANCIEN-INCORRECT"), parts([1, 1]), "cle"]);
    const ancienConforme = await id(sqlPreparer, [await creerFacture("ANCIEN-CONFORME"), parts([3, 2]), "cle"]);
    expect(await lireRepartition(ancienConforme)).toMatchObject([{ cle: null }, { cle: null }]);
    const generale = await id("select public.valider_cle_repartition($1,'surface',$2,'2025-01-01') id", [bien, cle([60, 40])]);

    const facture = await creerFacture("CLE-GENERALE");
    await refus(sqlPreparer, [facture, parts([1, 1]), "cle"], /proportions réparties/i);
    await refus(sqlPreparer, [facture, parts([3, 2, 1]), "cle"], /lots répartis/i);
    await refus(sqlPreparer, [facture, JSON.stringify([{ lot_id: lots[0], poids: 1, recuperable: false }]), "cle"], /lots répartis/i);
    await refus(sqlValider, [ancienIncorrect], /proportions réparties/i);
    expect(await lireRepartition(ancienIncorrect)).toMatchObject([{ statut: "brouillon" }, { statut: "brouillon" }]);
    const { rows: [{ empreinte }] } = await db.query<{ empreinte: string }>(
      "select empreinte from public.repartitions_fourniture where id=$1", [ancienConforme],
    );
    const validationRejouable = "select public.valider_repartition_fourniture($1,$2)";
    await db.query(validationRejouable, [ancienConforme, empreinte]);
    await db.query(validationRejouable, [ancienConforme, empreinte]);
    expect(await lireRepartition(ancienConforme)).toMatchObject([
      { statut: "validee", cle: null, variable: 6000 }, { statut: "validee", cle: null, variable: 4000 },
    ]);
    const repartition = await id(sqlPreparer, [facture, parts([3, 2]), "cle"]);
    await db.query(sqlValider, [repartition]);
    expect(await lireRepartition(repartition)).toEqual([
      { statut: "validee", cle: generale, variable: 6000, fixe: 0 },
      { statut: "validee", cle: generale, variable: 4000, fixe: 0 },
    ]);

    // C a une part fixe nulle et D a été ajouté après la clé. Les deux conservent leurs consommations.
    lots.push(await ajouterLot("Logement D"));
    const mesures = [];
    for (const [index, lot] of lots.entries()) {
      const compteur = await id(`insert into public.compteurs_consommation(organization_id,bien_id,lot_id,contrat_id,type,unite,libelle,index_initial,date_index_initial,prochaine_demande)
        values($1,$2,$3,$4,'eau_froide','m3',$5,100,$6,$7) returning id`, [org, bien, lot, contrat, `Compteur ${index + 1}`, debut, fin]);
      await db.query("select public.enregistrer_releve_compteur($1,$2,$3,$4)", [org, compteur, index === 2 ? 120 : 110, fin]);
      mesures.push({ lot_id: lot, compteur_id: compteur, poids: 1, recuperable: false });
    }
    const avecFrais = await creerFacture("CONSOMMATIONS-AVEC-FRAIS", { frais: 2000, consommation: 50 });
    await refus(sqlPreparer, [avecFrais, JSON.stringify(mesures), "consommations"], /lots répartis/i);
    const fraisEgaux = mesures.map((mesure, index) => ({ ...mesure, poids_fixe: index < 2 ? 1 : 0 }));
    await refus(sqlPreparer, [avecFrais, JSON.stringify(fraisEgaux), "consommations"], /proportions réparties/i);
    const frais = mesures.map((mesure, index) => ({ ...mesure, poids_fixe: [3, 2, 0, 0][index] }));
    const mesureAvecFrais = await id(sqlPreparer, [avecFrais, JSON.stringify(frais), "consommations"]);
    const sansFrais = await creerFacture("CONSOMMATIONS-SANS-FRAIS", { consommation: 50 });
    const mesureSeule = await id(sqlPreparer, [sansFrais, JSON.stringify(mesures), "consommations"]);
    await db.query(sqlValider, [mesureAvecFrais]);
    await db.query(sqlValider, [mesureSeule]);
    expect(await lireRepartition(mesureAvecFrais)).toEqual([
      { statut: "validee", cle: generale, variable: 1600, fixe: 1200 },
      { statut: "validee", cle: generale, variable: 1600, fixe: 800 },
      { statut: "validee", cle: generale, variable: 3200, fixe: 0 },
      { statut: "validee", cle: generale, variable: 1600, fixe: 0 },
    ]);
    expect(await lireRepartition(mesureSeule)).toMatchObject([
      { cle: null, variable: 2000 }, { cle: null, variable: 2000 }, { cle: null, variable: 4000 }, { cle: null, variable: 2000 },
    ]);

    const { rows: [{ du, au }] } = await db.query<{ du: string; au: string }>(
      "select (public.aujourdhui_paris()-1)::text du,public.aujourdhui_paris()::text au",
    );
    const chevauche = await creerFacture("CHANGEMENT-DE-CLE", { du, au });
    const avantChangement = await id(sqlPreparer, [chevauche, parts([3, 2]), "cle"]);
    await db.query("select public.valider_cle_repartition($1,'surface',$2,public.aujourdhui_paris())", [bien, cle([50, 50])]);
    await refus(sqlPreparer, [chevauche, parts([3, 2]), "cle"], /a changé pendant la facture/i);
    await refus(sqlValider, [avantChangement], /a changé pendant la facture/i);

    const dediee = await id("select public.valider_cle_repartition($1,'surface',$2,'2025-01-01','eau') id", [bien, cle([50, 50])]);
    const factureDediee = await creerFacture("CLE-DEDIEE-PRIORITAIRE");
    await refus(sqlPreparer, [factureDediee, parts([3, 2]), "cle"], /proportions réparties/i);
    const avecCleDediee = await id(sqlPreparer, [factureDediee, parts([1, 1]), "cle"]);
    await db.query(sqlValider, [avecCleDediee]);
    expect(await lireRepartition(avecCleDediee)).toMatchObject([{ cle: dediee, variable: 5000 }, { cle: dediee, variable: 5000 }]);
    const mesureDediee = await creerFacture("CONSOMMATIONS-CLE-DEDIEE", { frais: 2000, consommation: 50 });
    await refus(sqlPreparer, [mesureDediee, JSON.stringify(frais), "consommations"], /lots répartis/i);
  } finally {
    await db.query("rollback");
    await db.end();
  }
}, 30_000);
