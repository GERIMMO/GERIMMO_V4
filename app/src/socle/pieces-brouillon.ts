import "server-only";
import type { Pool, PoolClient } from "pg";
import type { DossierPieces } from "@/domaines/01-location/pieces";
import { dansTransaction } from "./transaction";
import { examinerPiecesBail } from "./pieces-bail";

type Cible = { organisationId: string; bailId: string };
type Logement = Cible & { bienId: string; lotId: string };

// Données vérifiées par 00 hors du catalogue historique. Le bruit n'a pas
// de type dans diagnostics. Sa pièce doit aussi exister dans la GED du bailleur.
// Cette interface privée n'accepte jamais le contenu brut d'un formulaire.
type Complements = Logement & Pick<DossierPieces,
  "risquesRequis" | "bruitRequis" | "encadrement" | "reference" | "complementAdmissibleVerifie"> & {
  constatPlomb?: { documentId: string; auSeuilOuPlus: boolean };
  bruit?: { documentId: string; realiseLe: string; valableJusquAu: string | null };
};
type LireComplements = (compteId: string, logement: Logement) => Promise<Complements>;

type Brouillon = {
  lot_id: string; bien_id: string; postal_code: string; annee_construction: number | null;
  date_conclusion_prevue: string | null; encadrement_loyer: boolean | null;
  loyer: string; complement: string; complement_justification: string | null;
};

// Le droit de lire le brouillon dépend de la détention du lot aujourd'hui.
// Il est contrôlé séparément du droit de gérer les paiements d'un bail actif.
async function brouillon(db: PoolClient, compteId: string, cible: Cible) {
  const { rows: [b] } = await db.query<Brouillon>(
    `select b.lot_id, l.bien_id, i.postal_code, i.annee_construction,
            b.date_conclusion_prevue::text, b.encadrement_loyer,
            (b.loyer_hc * 100)::bigint as loyer, (coalesce(b.complement_loyer, 0) * 100)::bigint as complement,
            b.complement_justification
       from public.accounts a
       join public.memberships m on m.account_id = a.id
       join public.organizations o on o.id = m.organization_id
       join public.baux b on b.organization_id = o.id
       join public.lots l on l.organization_id = o.id and l.id = b.lot_id
       join public.biens i on i.organization_id = o.id and i.id = l.bien_id
       join public.detentions d on d.organization_id = o.id and d.lot_id = l.id
       join public.persons p on p.organization_id = o.id and p.id = d.person_id
      where a.id = $1 and a.efface_le is null and o.id = $2 and b.id = $3
        and o.type = 'proprietaire_direct' and public.org_ecriture_ouverte(o.id)
        and m.role = 'proprietaire_direct' and m.status = 'active'
        and p.account_id = a.id and p.archived_at is null and i.archived_at is null
        and b.etat = 'brouillon' and d.date_debut <= public.aujourdhui_paris()
        and (d.date_fin is null or d.date_fin >= public.aujourdhui_paris())
      for share of a, m, o, b, l, i, d, p`,
    [compteId, cible.organisationId, cible.bailId],
  );
  return b;
}

type Rapport = {
  id: string; type: DossierPieces["pieces"][number]["type"] | null;
  date_realisation: string | null; date_expiration: string | null; classe_dpe: string | null; lot_id: string | null;
};

async function rapports(db: PoolClient, logement: Logement, controles: Complements, signatureLe: string | null) {
  // Seul le fichier courant, réellement présent et vérifié, peut être remis.
  const { rows } = await db.query<Rapport>(
    `select d.id, r.type, r.date_realisation::text, r.date_expiration::text, r.classe_dpe, r.lot_id
       from public.documents d
       left join public.diagnostics r on r.document_id = d.id and r.organization_id = d.organization_id
      where d.organization_id = $1 and d.type = 'diagnostic'
        and d.storage_path is not null and d.purged_at is null and d.anonymise_le is null
        and d.verifie_le is not null and (d.expire_le is null or d.expire_le >= $5::date)
        and not exists (select 1 from public.documents n where n.organization_id = d.organization_id and n.remplace_id = d.id)
        and ((r.archived_at is null and (
          (r.lot_id = $2 and r.type in ('dpe','electricite','gaz','plomb')) or (r.bien_id = $3 and r.type = 'erp')))
          or (r.id is null and d.id = $4))
      for share of d`,
    [logement.organisationId, logement.lotId, logement.bienId, controles.bruit?.documentId ?? null,
      signatureLe],
  );
  return rows.map((r): DossierPieces["pieces"][number] => {
    const piece = { ...logement, lotId: r.lot_id, documentId: r.id, validiteVerifiee: true };
    if (!r.type) {
      if (!controles.bruit || controles.bruit.documentId !== r.id) throw new Error("Accès refusé.");
      return { ...piece, type: "bruit", realiseLe: controles.bruit.realiseLe, valableJusquAu: controles.bruit.valableJusquAu };
    }
    const constat = controles.constatPlomb;
    return {
      ...piece, type: r.type, realiseLe: r.date_realisation ?? "", valableJusquAu: r.date_expiration,
      classeDpe: r.classe_dpe ?? undefined,
      plombAuSeuilOuPlus: constat?.documentId === r.id ? constat.auSeuilOuPlus : undefined,
    };
  });
}

export async function examinerBrouillon(pool: Pool, cible: Cible, lireComplements: LireComplements) {
  return dansTransaction(pool, async db => {
    await db.query("set transaction isolation level repeatable read");
    let bail: Brouillon | undefined;
    return examinerPiecesBail({
      async droits(compteId) {
        bail = await brouillon(db, compteId, cible);
        if (!bail) return null;
        const identite = { compteId, organisationId: cible.organisationId, role: "proprietaire_direct" } as const;
        return { compteId, adhesion: { ...identite, statut: "active" }, lien: { ...identite, bailId: cible.bailId } };
      },
      async dossierAutorise(compteId) {
        if (!bail) return null;
        const logement = { ...cible, lotId: bail.lot_id, bienId: bail.bien_id };
        const c = await lireComplements(compteId, logement);
        if (c.organisationId !== cible.organisationId || c.bailId !== cible.bailId
          || c.lotId !== logement.lotId || c.bienId !== logement.bienId) throw new Error("Accès refusé.");
        const { rows: installations } = await db.query<DossierPieces["installations"][number]>(
          `select type, situation, date_installation::text, annee_installation
           from public.qualifications_diagnostics_lot where organization_id = $1 and lot_id = $2`,
          [cible.organisationId, logement.lotId],
        );
        // Une déclaration du brouillon seule ne prouve pas le zonage.
        const zone = bail.encadrement_loyer === true ? "applicable" : "hors_zone";
        return {
          ...c, ...logement, installations, signatureLe: bail.date_conclusion_prevue ?? "",
          anneeConstruction: bail.annee_construction, codePostal: bail.postal_code,
          pieces: await rapports(db, logement, c, bail.date_conclusion_prevue),
          loyerHcCentimes: Number(bail.loyer), complementCentimes: Number(bail.complement),
          encadrement: bail.encadrement_loyer !== null && c.encadrement === zone ? zone : "a_verifier",
          justification: bail.complement_justification ?? "",
        };
      },
    }, cible);
  });
}
