import "server-only";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { proposerRevision, type DossierIrl } from "@/domaines/01-location/irl";
import { premierTermeSuivant } from "@/domaines/01-location/calendrier";
import { loyerApplicable, type ChoixRevision, type PropositionIrl, type VueRevision } from "@/domaines/01-location/validation-irl";
import { zoneIrlDuCodePostal } from "@/lib/outils/irl-logement";
import { anneeTrimestreIrl } from "@/lib/indice-revision";
import { numeroTrimestreIrl } from "@/lib/baux";
import { compteConnecte, verifierBail } from "./droits-bail";
import { dansTransaction } from "./transaction";

type Cible = { organisationId: string; bailId: string; echeance: string };
type Piece = Cible & { empreinte: string; preuveId: string; horodatage: string; transmissionVerifiee: boolean };

// Sources privées et simulées par 00. Aucun champ de contrat, indice, prix
// ou horodatage déclaré par le navigateur ne devient une donnée de référence.
export type SourceRevision = {
  dossier(db: PoolClient, cible: Cible): Promise<DossierIrl>;
  transmission(db: PoolClient, preuveId: string): Promise<Piece | null>;
};

function correspond(a: Cible, b: Cible) {
  return a.organisationId === b.organisationId && a.bailId === b.bailId && a.echeance === b.echeance;
}

function parametres(c: Cible) {
  return [c.organisationId,c.bailId,c.echeance];
}

async function relire(db: PoolClient, source: SourceRevision, c: Cible, compte: string) {
  const contexte = await verifierBail(db,compte,c);
  const d = await source.dossier(db,c);
  if (!correspond(c,d)) throw new Error("Accès refusé.");
  const { rows: [b] } = await db.query(
    `select b.etat,b.type,b.date_debut::text as debut,b.revision_irl,b.irl_trimestre,
        (100*b.irl_valeur)::bigint as indice,(100*b.loyer_hc)::bigint as loyer,
        public.aujourdhui_paris()::text as jour,i.postal_code,
        exists(select 1 from public.revisions_loyer r where r.organization_id=$1
          and r.bail_id=$2 and r.date_echeance >= $3) as appliquee
      from public.baux b join public.lots l on l.organization_id=b.organization_id and l.id=b.lot_id
      join public.biens i on i.organization_id=l.organization_id and i.id=l.bien_id
      where b.organization_id=$1 and b.id=$2 for share of i,l`,parametres(c));
  if (!b || b.etat !== d.etat || b.type !== d.regime || b.debut !== d.debut
    || Number(b.loyer) !== d.loyerHcCentimes || b.jour !== d.aujourdhui) throw new Error("Bail à actualiser.");
  if (!b.revision_irl || !d.clause) {
    return { vue: proposerRevision(contexte,{ ...d, clause:null }), clause:null };
  }
  const zone = zoneIrlDuCodePostal(b.postal_code);
  const attendue = zone === "metropole" ? "continent" : zone === "outre-mer" ? "outreMer73" : zone;
  if (!attendue || attendue !== d.territoire || (b.irl_trimestre &&
    (anneeTrimestreIrl(b.irl_trimestre) !== d.clause.reference?.annee
      || numeroTrimestreIrl(b.irl_trimestre) !== d.clause.reference?.trimestre))) {
    throw new Error("Référence du bail à vérifier.");
  }
  const proposition = proposerRevision(contexte,b.appliquee ? { ...d,derniereEcheanceAppliquee:c.echeance } : d);
  if (proposition.etat !== "proposition") return { vue:proposition, clause:null };
  if (b.indice !== null && Number(b.indice) !== proposition.initial.centiemes) {
    throw new Error("Indice du bail à vérifier.");
  }
  const empreinte = createHash("sha256").update(JSON.stringify([
    ...parametres(c),d.signeLe,d.debut,d.dernierContrat,d.clause,d.regime,d.dpe,d.territoire,proposition,
  ])).digest("hex");
  return { vue:proposition, clause:d.clause, empreinte };
}

type Action = { empreinte: string; choix: ChoixRevision } | { empreinte: string; preuveId: string };

async function consulter(pool: Pool, source: SourceRevision, c: Cible, action?: Action): Promise<VueRevision> {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const { vue,clause,empreinte } = await relire(db,source,c,compte);
    if (vue.etat !== "proposition") {
      if (action) throw new Error("Aucune révision disponible.");
      return vue;
    }
    if (!clause || !empreinte || (action && action.empreinte !== empreinte)) {
      throw new Error("Proposition modifiée. Relisez le calcul.");
    }
    const cle = parametres(c);
    if (action && "choix" in action) {
      if (!["valider","ecarter"].includes(action.choix)) throw new Error("Décision invalide.");
      await db.query(
        `insert into socle.decisions_irl(organization_id,bail_id,echeance,compte_id,choix,empreinte,proposition,clause)
         values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (organization_id,bail_id,echeance) do nothing`,
        [...cle,compte,action.choix,empreinte,vue,clause]);
    }
    const { rows: [decision] } = await db.query(
      `select compte_id,choix,empreinte,decide_le::text,demande_le::text,preuve_id from socle.decisions_irl
       where organization_id=$1 and bail_id=$2 and echeance=$3 for update`,cle);
    if (decision && (decision.compte_id !== compte || decision.empreinte !== empreinte
      || (action && "choix" in action && decision.choix !== action.choix))) {
      throw new Error("Décision déjà enregistrée pour une autre version ou un autre choix.");
    }

    if (action && "preuveId" in action) {
      if (decision?.choix !== "valider" || !action.preuveId?.trim()) throw new Error("Validation préalable requise.");
      if (decision.preuve_id && decision.preuve_id !== action.preuveId) throw new Error("Demande déjà transmise.");
      if (!decision.preuve_id) {
        const p = await source.transmission(db,action.preuveId);
        if (!p || !correspond(c,p) || p.preuveId !== action.preuveId || p.empreinte !== empreinte
          || p.transmissionVerifiee !== true
          || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(p.horodatage)) {
          throw new Error("Transmission non attestée.");
        }
        // La date de demande vient de l'horodatage authentifié, en heure de
        // Paris. Refuser toute preuve antérieure à la décision ou future.
        const { rows: [demande] } = await db.query(
          `update socle.decisions_irl set preuve_id=$4,
             demande_le=($5::timestamptz at time zone 'Europe/Paris')::date,recue_le=clock_timestamp()
           where organization_id=$1 and bail_id=$2 and echeance=$3 and preuve_id is null
             and $5::timestamptz between cree_le and clock_timestamp() returning demande_le::text`,
          [...cle,p.preuveId,p.horodatage]);
        if (!demande) throw new Error("Date de transmission à vérifier.");
        decision.demande_le = demande.demande_le;
      }
    }
    return {
      ...vue, empreinte, choix:decision?.choix ?? null, decideLe:decision?.decide_le ?? null,
      demandeLe:decision?.demande_le ?? null,
    };
  });
}

export function lireRevision(pool: Pool, source: SourceRevision, c: Cible) {
  return consulter(pool,source,c);
}

export function deciderRevision(pool: Pool, source: SourceRevision, c: Cible, empreinte: string, choix: ChoixRevision) {
  return consulter(pool,source,c,{ empreinte,choix });
}

export function constaterDemande(pool: Pool, source: SourceRevision, c: Cible, empreinte: string, preuveId: string) {
  return consulter(pool,source,c,{ empreinte,preuveId });
}

// Relire l'effet daté de la décision conservée sur le banc, y compris
// lorsque la fenêtre de demande a expiré. Ne jamais déduire le passé
// du loyer actuel ni des derniers indices disponibles.
export async function relireMontantIrl(pool: Pool, cible: Cible, jour: string) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierBail(db,compte,cible);
    const { rows: [d] } = await db.query<{
      proposition: PropositionIrl; empreinte: string; choix: ChoixRevision;
      decide_le: string; demande_le: string | null;
    }>(`select proposition,empreinte,choix,decide_le::text,demande_le::text
      from socle.decisions_irl where organization_id=$1 and bail_id=$2 and echeance=$3 and compte_id=$4`,
    [...parametres(cible),compte]);
    if (!d) return null;
    // Une demande en fin de délai peut donner un premier terme le mois
    // suivant. Inclure ce mois entier sans extrapoler les révisions futures.
    const premier = d.demande_le && premierTermeSuivant(d.demande_le);
    if (jour < d.proposition.echeance || (jour > d.proposition.dateLimite
      && (!premier || jour.slice(0,7) > premier.slice(0,7)))) return null;
    return loyerApplicable({
      ...d.proposition, empreinte:d.empreinte, choix:d.choix, decideLe:d.decide_le, demandeLe:d.demande_le,
    },jour);
  });
}
