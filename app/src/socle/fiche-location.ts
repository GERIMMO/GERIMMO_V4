import "server-only";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { actualiserFiche, type SourceFiche } from "@/domaines/03-mise-en-location/fiche";
import type { SourceAnnonce } from "@/domaines/03-mise-en-location/annonce";
import { jourValide } from "@/domaines/03-mise-en-location/loyers";
import { estUuid } from "@/lib/identifiants";
import { compteConnecte } from "./droits-bail";
import { traiterOffres } from "./livraison-offres";
import { dansTransaction } from "./transaction";

type Cible = Pick<SourceFiche, "organisationId" | "lotId" | "evenementVacanceId">;
type Photo = Cible & { revision: number; documentId: string; autorisee: boolean };
export type FicheLocation = Omit<SourceAnnonce, "fiche"> & {
  fiche: SourceFiche;
  photos: readonly Photo[];
};
type Lire = (db: PoolClient, cible: Cible) => Promise<FicheLocation | null>;

// 00 lit une version qualifiée de 01 dans la transaction. Aucune saisie
// libre, identité, adresse exacte, URL de photo ou pièce ne suit l'événement.
function extraire(cible: Cible, source: FicheLocation, jour: string) {
  const { fiche: f, diagnostic: d, conditions: c, mentions: m } = source;
  const { reference, gel, relocation } = c;
  const version = { ...cible, revision: f.revision };
  const photos: string[] = [];
  if (!jourValide(f.dateSource) || f.dateSource > jour) throw new Error("Date de fiche à vérifier.");
  const fiche = actualiserFiche({ ...cible, etat: "brouillon" }, null, f);
  for (const partie of [c, m, ...(d ? [d] : []), ...source.photos]) {
    if (partie.organisationId !== cible.organisationId || partie.lotId !== cible.lotId
        || partie.evenementVacanceId !== cible.evenementVacanceId || partie.revision !== f.revision) {
      throw new Error("Version de fiche incohérente.");
    }
  }
  for (const photo of source.photos) {
    if (photo.autorisee !== true) continue;
    if (!estUuid(photo.documentId)) throw new Error("Référence de photo à vérifier.");
    photos.push(photo.documentId);
  }
  const donnees: SourceAnnonce = {
    fiche, dateBail: source.dateBail,
    diagnostic: d && {
      ...version, territoire: d.territoire, rapport: d.rapport, classe: d.classe, climat: d.climat,
      realiseLe: d.realiseLe, valableJusquAu: d.valableJusquAu,
    },
    conditions: {
      ...version, dateBail: c.dateBail, classe: c.classe, baseCentimes: c.baseCentimes,
      complementCentimes: c.complementCentimes, complementQualifie: c.complementQualifie,
      reference: reference && typeof reference === "object" ? {
        sourceOfficielle: reference.sourceOfficielle, verifiee: reference.verifiee, debut: reference.debut,
        fin: reference.fin, majoreCentimesM2: reference.majoreCentimesM2,
      } : reference,
      gel: gel && typeof gel === "object" ? { dernierHorsChargesCentimes: gel.dernierHorsChargesCentimes } : gel,
      relocation: relocation && typeof relocation === "object"
        ? { plafondHorsChargesCentimes: relocation.plafondHorsChargesCentimes } : relocation,
    },
    mentions: {
      ...version, chargesCentimes: m.chargesCentimes, reglement: m.reglement, depotCentimes: m.depotCentimes,
      etatDesLieuxCentimesTTC: m.etatDesLieuxCentimesTTC, depensesMinCentimes: m.depensesMinCentimes,
      depensesMaxCentimes: m.depensesMaxCentimes, anneesPrix: [...m.anneesPrix], risques: m.risques,
    },
  };
  return { donnees, photos: [...new Set(photos)].sort() };
}

export type CopieLocation = ReturnType<typeof extraire>;

// Le navigateur ne fournit jamais cette fonction de lecture ni l'auteur.
// Le verrou du lot sérialise corrections, changements de cycle et livraisons.
export async function transmettreFicheLocation(pool: Pool, cible: Cible, lire: Lire) {
  const compte = await compteConnecte();
  const { organisationId, lotId, evenementVacanceId } = cible;
  const faitId = await dansTransaction(pool, async db => {
    const { rows: [droit] } = await db.query(
      `select public.aujourdhui_paris()::text as jour from public.lots l
       join public.organizations o on o.id=l.organization_id
       join public.memberships m on m.organization_id=o.id
       join public.accounts a on a.id=m.account_id
       join public.persons p on p.organization_id=o.id and p.account_id=a.id
       join public.detentions d on d.organization_id=o.id and d.person_id=p.id and d.lot_id=l.id
       join socle.cycles_occupation x on x.organization_id=o.id and x.lot_id=l.id
       where o.id=$1 and l.id=$2 and x.evenement_id=$3 and a.id=$4 and x.bail_suivant_id is null
         and m.status='active' and m.role='proprietaire_direct' and o.type='proprietaire_direct'
         and p.archived_at is null and a.efface_le is null and public.org_ecriture_ouverte(o.id)
         and d.date_debut<=public.aujourdhui_paris()
         and (d.date_fin is null or d.date_fin>=public.aujourdhui_paris())
       for update of l for share of o,m,a,p,d,x`,
      [organisationId,lotId,evenementVacanceId,compte]);
    if (!droit) throw new Error("Accès refusé.");
    const portee = { organisationId, lotId, evenementVacanceId };
    const source = await lire(db, portee);
    if (!source) throw new Error("Fiche indisponible.");
    const contenu = extraire(portee, source, droit.jour);
    const revision = source.fiche.revision;
    const { rows: [ancienne] } = await db.query(
      `select contenu=$4::jsonb as identique,evenement_id from socle.fiches_location
       where organization_id=$1 and evenement_vacance_id=$2 and revision_source=$3`,
      [organisationId, evenementVacanceId, revision, contenu]);
    if (ancienne) {
      if (!ancienne.identique) throw new Error("Révision contradictoire.");
      return ancienne.evenement_id as string;
    }
    const id = randomUUID();
    const { rows: [fait] } = await db.query(
      "select socle.emettre($1,'fiche_location.actualisee',$2,$3) id",
      [organisationId, id, { fiche_id: id, lot_id: lotId }]);
    await db.query(
      `insert into socle.fiches_location(organization_id,id,lot_id,evenement_vacance_id,evenement_id,revision_source,contenu)
       values ($1,$2,$3,$4,$5,$6,$7)`, [organisationId,id,lotId,evenementVacanceId,fait.id,revision,contenu]);
    return fait.id as string;
  });
  await traiterOffres(pool, organisationId);
  return faitId;
}
