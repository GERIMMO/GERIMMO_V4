import type { Localisation } from "@/domaines/07-incidents/signalement";
import { randomInt, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { logement, session } from "./banc-intervention";
import { declarerIncident, qualifierIncident } from "@/socle/signalements";
import { livrerConsultation, solliciterArtisan } from "@/socle/consultations-artisans";
import { choisirArtisan, comparerDevis, deposerDevis } from "@/socle/choix-artisan";
import type { Choix, Travaux } from "@/domaines/08-artisans/choix";

export type Chantier = { travaux: Travaux; preparer: (id: string) => Promise<unknown> };

export const travaux: Travaux = { metier: "plomberie", nature: "entretien_courant" };

export async function entreprise(pool: Pool, nom = "Plomberie de test") {
  const compte = randomUUID();
  await pool.query(`insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data)
    values ($1,'authenticated','authenticated',$2,'x',now(),'{}','{}')`, [compte, compte + "@test.invalid"]);
  const { rows: [a] } = await pool.query(
    `insert into public.artisans(raison_sociale,siret,telephone,account_id,visibilite,statut_plateforme,siret_etat)
      values ($1,$2,'0600000000',$3,'publique','valide','verifie') returning id`,
    [nom,String(randomInt(10000000000000, 99999999999999)),compte]);
  const artisanId = String(a.id);
  await pool.query("insert into public.artisan_metiers(artisan_id,metier) values($1,'plomberie')", [artisanId]);
  await pool.query("insert into public.artisan_zones(artisan_id,code_postal) values($1,'75')", [artisanId]);
  return { artisanId, compte };
}

// Le banc passe par les commandes du socle, sans créer de mission en SQL.
export async function consultationTest(pool: Pool, qualifier = true, localisation?: Localisation) {
  const b = await logement(pool);
  session.compte = b.locataire;
  const dossier = await declarerIncident(pool, { ...b.saisie, localisation }, b.depot);
  const org = dossier.organisationId;
  await livrerConsultation(pool, org, "incident.signale");
  session.compte = b.bailleur;
  const imputer = async () => {
    const id = await qualifierIncident(pool, dossier, { imputation: "bailleur", justification: "Vétusté observée" });
    await livrerConsultation(pool, org, "incident.qualifie");
    return id;
  };
  const qualification = qualifier ? await imputer() : null;
  const demander = (artisanId: string, t = travaux) => solliciterArtisan(pool, dossier, artisanId, t);
  const { rows: [date] } = await pool.query("select public.aujourdhui_paris()::text as jour");
  const jour = String(date.jour);
  const devis = async (nom: string, centimes: number, chantier?: Chantier) => {
    const artisan = await entreprise(pool, nom);
    session.compte = b.bailleur;
    await chantier?.preparer(artisan.artisanId);
    const demandeId = await demander(artisan.artisanId,chantier?.travaux);
    session.compte = artisan.compte;
    const offre = { centimes, emisLe: jour, valableJusquAu: jour };
    const devisId = await deposerDevis(pool, dossier, demandeId, offre);
    session.compte = b.bailleur;
    const choix: Choix = { devisId, artisanId: artisan.artisanId, centimes, confirme: true };
    return { ...artisan, demandeId, offre, devisId, choix };
  };
  const comparer = () => comparerDevis(pool, dossier);
  const choisir = (choix: Choix) => choisirArtisan(pool, dossier, choix);
  const missions = async () => (await pool.query(
    "select id,artisan_id,devis_id,choisi_par,reponse from socle.missions_artisans where organization_id=$1", [org])).rows;
  const faits = async () => (await pool.query(
    "select donnees from socle.evenements where organization_id=$1 and type='artisan.choisi'", [org])).rows;
  return { ...b, dossier, org, qualification, demander, imputer, jour, devis, comparer, choisir, missions, faits };
}
