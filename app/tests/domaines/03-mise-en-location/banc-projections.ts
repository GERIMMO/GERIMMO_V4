import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { logement, session } from "../../socle/banc-intervention";
import { transmettreFicheLocation, type FicheLocation } from "@/socle/fiche-location";
import { conditions, diagnostic, fiche, mentions } from "./exemple-annonce";

// La suite intégrale et la CI rapide fournissent deux noms de connexion.
// Dans les deux cas, ne joindre que la base isolée du socle sur boucle locale.
const explicite = process.env.SOCLE_TEST_DB;
const adresse = explicite || process.env.SUPABASE_DB_URL;
export const sansBase = !adresse;
export async function avecOffre(action: (pool: Pool, offre: Awaited<ReturnType<typeof exemple>>) => Promise<void>) {
  const cible = new URL(adresse!);
  if (!["postgresql:", "postgres:"].includes(cible.protocol) || cible.hostname !== "127.0.0.1"
      || cible.search || cible.hash || cible.pathname !== (explicite ? "/gerimmo_ci_socle" : "/gerimmo_ci_sql")) {
    throw new Error("Banc local isolé requis.");
  }
  cible.pathname = "/gerimmo_ci_socle";
  const pool = new Pool({ connectionString: cible.href });
  try {
    await action(pool, await exemple(pool));
  } finally {
    session.compte = "";
    await pool.end();
  }
}

async function exemple(pool: Pool) {
  const { organisationId, lotId, bailId, bailleur } = await logement(pool);
  session.compte = bailleur;
  const { rows: [dates] } = await pool.query(`select public.aujourdhui_paris()::text as jour,
    (public.aujourdhui_paris()+1)::text as bail,(public.aujourdhui_paris()+365)::text as fin`);

  async function vacance(revision: number) {
    const cycle = randomUUID();
    const emettre = async () => (await pool.query("select socle.emettre($1,'lot.vacant',$2,$3) id",
      [organisationId,cycle,{ lot_id: lotId }])).rows[0].id as string;
    const evenementVacanceId = await emettre();
    await pool.query(`insert into socle.cycles_occupation
      (organization_id,id,lot_id,revision,vacant_le,evenement_id) values ($1,$2,$3,$4,$5,$6)`,
    [organisationId,cycle,lotId,revision,dates.jour,evenementVacanceId]);
    return { cycle, emettre, evenementVacanceId };
  }

  const premier = await vacance(1);
  const cible = { organisationId, lotId, evenementVacanceId: premier.evenementVacanceId };
  function corriger(revision: number, surface: string, connexion = pool) {
    const v = { ...cible, revision };
    const source: FicheLocation = {
      fiche: { ...fiche, ...v, surfaceHabitableM2: surface, dateSource: dates.jour },
      dateBail: dates.bail, photos: [],
      diagnostic: { ...diagnostic, ...v, realiseLe: dates.jour, valableJusquAu: dates.fin },
      conditions: { ...conditions, ...v, dateBail: dates.bail,
        reference: { ...conditions.reference, debut: dates.jour, fin: dates.fin } },
      mentions: { ...mentions, ...v },
    };
    return transmettreFicheLocation(connexion, cible, async () => source);
  }

  // Preuve fictive du socle. Aucun document du bailleur ni service de signature.
  const signature = async () => (await pool.query("select socle.emettre($1,'bail.signe',$2,$3) id",
    [organisationId, bailId, { bail_id: bailId, lot_id: lotId }])).rows[0].id as string;
  async function prouver(signatureId: string) {
    const version = randomUUID();
    await pool.query(`insert into socle.versions_bail(organization_id,bail_id,version_id,revision,empreinte,documents)
      values ($1,$2,$3,'essai',repeat('0',64),'[{}]')`,[organisationId,bailId,version]);
    await pool.query(`insert into socle.archives_bail(organization_id,bail_id,version_id,document_id,
      evenement_id,nature,empreinte,pdf) values ($1,$2,$3,$4,$5,'bail',repeat('0',64),$6)`,
    [organisationId,bailId,version,randomUUID(),signatureId,Buffer.from("%PDF-1.7 fictif")]);
    await pool.query("update socle.cycles_occupation set bail_suivant_id=$3 where organization_id=$1 and id=$2",
      [organisationId,premier.cycle,bailId]);
  }
  const offres = async () => (await pool.query(`select id, evenement_vacance_id, etat, revision_source, version,
    annonce->>'logement' as logement from socle.offres_location where organization_id=$1`, [organisationId])).rows;
  const journal = async (id: string) => (await pool.query(`select etat,ticket from socle.journal
    where organization_id=$1 and evenement_id=$2 and domaine='03' order by numero`,[organisationId,id])).rows;
  return { ...cible, premier, vacance, corriger, signature, prouver, offres, journal };
}
