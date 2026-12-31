import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect } from "vitest";
import { logement, session } from "./banc-intervention";
import { consultationTest, entreprise, travaux } from "./banc-artisans";
import { chercherArtisans } from "@/socle/interventions/acces";
import { supervisionExclusions } from "./exclusions-artisans";

const inscrire = `select public.inscrire_entreprise_reseau_essai(
  'Entreprise fictive',$1,'0600000000',null,array['plomberie']::public.artisan_metier[],
  array['75']::text[],$2,$3) id`;
const retirer = "select public.definir_ma_visibilite('privee')";
const valider = "select public.traiter_inscription_artisan_atomique($1,'validation',null,false,true)";
const attente = "select public.ma_publication_en_attente() attente";
const siret = () => String(randomInt(10_000_000_000_000,100_000_000_000_000));

export async function verifierInscriptionReseau(pool: Pool) {
  const migration = "20261226124149_socle_visibilite_inscription";
  const retour = readFileSync(`supabase/retours-arriere/${migration}.retour.sql`,"utf8");
  const sql = readFileSync(`supabase/migrations/${migration}.sql`,"utf8");
  const { agir, sa } = await supervisionExclusions(pool);
  const a = await logement(pool), b = await logement(pool);
  const demandeur = await consultationTest(pool);
  const rechercher = async (id: string) => {
    session.compte = demandeur.bailleur;
    return (await chercherArtisans(pool,demandeur.dossier,travaux)).find(pro => pro.id === id);
  };
  const numero = siret();
  const consentir = () => agir(a.locataire,inscrire,[numero,"publique",true]);
  const fiche = async (id: string) => (await pool.query(
    "select visibilite,publication_demandee_le accord from public.artisans where id=$1",[id])).rows[0];
  const privee = { visibilite: "privee", accord: null };
  async function examiner(id: string) {
    await agir(sa,"select public.traiter_inscription_artisan_atomique($1,'verifier_siret',null,true,false)",[id]);
    expect((await fiche(id)).visibilite).toBe("privee");
    await expect(agir(sa,valider,[id])).rejects.toThrow("décennale");
    await pool.query(`insert into public.artisan_pieces
      (artisan_id,type,storage_path,mime_type,taille_octets,empreinte,expire_le)
      select $1::uuid,t::public.artisan_piece_type,'artisans/'||$1::text||'/'||gen_random_uuid()||'.pdf',
        'application/pdf',100,gen_random_uuid()::text,current_date+300
      from unnest(array['rc_pro','decennale','kbis','urssaf']) t`,[id]);
    await pool.query(`select public.consigner_siret_registre_artisan(id,siret,statut_plateforme)
      from public.artisans where id=$1`, [id]);
  }
  for (const choix of [["publique",false],["publique",null],["privee",true],[null,false]]) {
    await expect(agir(a.locataire,inscrire,[numero,...choix])).rejects.toThrow("visibilité");
  }
  const [[{ id }],doublon] = await Promise.all([consentir(),consentir()]);
  expect(doublon).toEqual([{ id }]);
  const avant = await fiche(id);
  expect(avant).toEqual({ visibilite: "privee", accord: expect.any(Date) });
  expect(await agir(a.locataire,attente,[])).toEqual([{ attente: true }]);
  await expect(agir(b.locataire,inscrire,[numero,"publique",true])).rejects.toThrow("SIRET");
  await expect(agir(b.locataire,valider,[id])).rejects.toThrow("supervision");
  await expect(agir(b.locataire,"select publication_demandee_le from public.artisans where id=$1",[id]))
    .rejects.toThrow(/permission denied/);
  const [{ id: voisin }] = await agir(b.locataire,inscrire,[siret(),"privee",false]);
  expect(await agir(b.locataire,attente,[])).toEqual([{ attente: false }]);
  await agir(b.locataire,retirer,[]);
  expect(await fiche(id)).toEqual(avant);
  await examiner(id);
  await expect(agir(a.locataire,"select public.definir_ma_visibilite('publique')",[]))
    .rejects.toThrow("validation");
  expect(await rechercher(id)).toBeUndefined();
  await agir(sa,valider,[id]);
  expect(await rechercher(id)).toEqual({ id, nom: "Entreprise fictive", absentJusquAu: null });
  expect(await fiche(id)).toEqual({ ...avant, visibilite: "publique" });
  expect(await agir(a.locataire,attente,[])).toEqual([{ attente: false }]);
  await agir(a.locataire,retirer,[]);
  await consentir();
  expect(await rechercher(id)).toBeUndefined();
  expect(await fiche(id)).toEqual(privee);
  await examiner(voisin);
  await agir(sa,valider,[voisin]);
  expect(await fiche(voisin)).toEqual(privee);

  // Réessayer l'inscription ne doit pas republier une ancienne fiche privée.
  const ancien = await entreprise(pool);
  await agir(ancien.compte,retirer,[]);
  const { rows: [existant] } = await pool.query("select siret from public.artisans where id=$1",[ancien.artisanId]);
  await agir(ancien.compte,inscrire,[existant.siret,"publique",true]);
  expect(await fiche(ancien.artisanId)).toEqual(privee);

  // Accord retiré avant même le contrôle de l'entreprise. La réponse perdue
  // puis le renvoi de l'inscription ne doivent pas le rétablir.
  const demande = [siret(),"publique",true];
  const [{ id: annule }] = await agir(a.bailleur,inscrire,demande);
  // Une marche arrière ne peut pas effacer l'accord. La rejouabilité est
  // vérifiée dans une transaction temporaire sur la copie jetable.
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("savepoint accord");
    await expect(db.query(retour)).rejects.toThrow("accord est conservé");
    await db.query("rollback to accord");
    await db.query(sql);
    expect((await db.query("select publication_demandee_le from public.artisans where id=$1",[annule]))
      .rows[0].publication_demandee_le).toBeInstanceOf(Date);
  } finally { await db.query("rollback"); db.release(); }
  await agir(a.bailleur,retirer,[]);
  expect(await agir(a.bailleur,inscrire,demande)).toEqual([{ id: annule }]);
  await examiner(annule);
  await agir(sa,valider,[annule]);
  expect(await fiche(annule)).toEqual(privee);
  const [{ id: refuse }] = await agir(b.bailleur,inscrire,[siret(),"publique",true]);
  await agir(sa,"select public.traiter_inscription_artisan_atomique($1,'refus','Test fictif',false,false)",[refuse]);
  expect(await fiche(refuse)).toEqual(privee);
  // Aucune demande restante, retour puis réinstallation sans modifier les fiches.
  const copie = await pool.connect();
  try {
    await copie.query("begin");
    await copie.query(retour);
    await copie.query(retour);
    await copie.query(sql);
    expect((await copie.query("select visibilite from public.artisans where id=$1",[id])).rows)
      .toEqual([{ visibilite: "privee" }]);
  } finally { await copie.query("rollback"); copie.release(); }
}

// La seconde base locale a le même schéma. Même le propriétaire de la
// base ne peut pas y activer le mode d'essai par appel direct.
export async function verifierLimiteReseau() {
  const cible = new URL(process.env.SOCLE_TEST_DB!);
  expect(cible.hostname).toBe("127.0.0.1");
  expect(cible.pathname).toBe("/gerimmo_ci_socle");
  expect(cible.search).toBe("");
  cible.pathname = "/gerimmo_ci_sql";
  const autre = new Pool({ connectionString: cible.href });
  try {
    await expect(autre.query(inscrire,[siret(),"publique",true])).rejects.toThrow("essais locaux");
    await expect(autre.query(attente)).rejects.toThrow("essais locaux");
  } finally { await autre.end(); }
}
