import "server-only";
import type { Pool, PoolClient } from "pg";
import { simulerCanaux, type Canal } from "@/domaines/03-mise-en-location/canaux";
import { estUuid } from "@/lib/identifiants";
import { verifierBancVisites } from "./demande-visite";
import { compteConnecte } from "./droits-bail";
import { verifierBailleurLot } from "./droits-intervention";
import type { CibleDossiers } from "./lecture-candidatures";
import { dansTransaction } from "./transaction";

type Operation = "publier" | "retirer";
type Trace = { le:string; etat:"attente" | "confirmee" | "a_reprendre" };
export type Intention = {
  cle:string; etat:Trace["etat"]; journal:Trace[];
  referenceDistante?:string; erreur?:"confirmation_absente";
};
export type Destination = { destinationId:string; version:number } & (
  | { canal:"export" | "incompatible" }
  | { canal:"partenaire"; publication:Intention; retrait?:Intention }
);
// Simulateur injecté par le banc uniquement. Le texte de publication et
// les réponses du simulateur ne sont jamais versés au journal.
export type PartenaireFictif = (appel: {
  operation:Operation; destinationId:string; version:number; cle:string; clePublication:string; texte?:string;
}) => Promise<string>;
type Catalogue = (db: PoolClient, organisationId:string) => Promise<readonly Canal[]>;

export function reserverCanal(cle: string): Intention {
  return { cle, etat:"attente", journal:[{ le:new Date().toISOString(), etat:"attente" }] };
}

async function tentative(d: Destination, operation: Operation, simuler: PartenaireFictif, texte?:string) {
  if (d.canal !== "partenaire") return;
  const action = operation === "publier" ? d.publication : d.retrait;
  if (!action || action.etat === "confirmee") return;
  const { destinationId, version, publication } = d;
  try {
    const reference = await simuler({ operation, destinationId, version, cle:action.cle,
      clePublication:publication.cle, texte });
    if (!estUuid(reference)) throw new Error();
    action.referenceDistante = reference;
    action.etat = "confirmee";
    delete action.erreur;
  } catch {
    action.etat = "a_reprendre";
    action.erreur = "confirmation_absente";
  }
  action.journal.push({ le:new Date().toISOString(), etat:action.etat });
}

export async function sauverCanaux(db: PoolClient, cible: CibleDossiers, lignes: Destination[]) {
  await verifierBancVisites(db);
  const reponse = await db.query(
    `update socle.offres_location set canaux=jsonb_set(canaux,'{suivi}',$3::jsonb)
       where organization_id=$1 and id=$2 and lot_id=$4 and evenement_vacance_id=$5`,
    [cible.organisationId,cible.offreId,JSON.stringify(lignes),cible.lotId,cible.evenementVacanceId]);
  if (reponse.rowCount !== 1) throw new Error("Annonce indisponible.");
}

async function lire(db: PoolClient, cible: CibleDossiers, compte: string) {
  await verifierBancVisites(db);
  await verifierBailleurLot(db,compte,cible);
  const { rows: [o] } = await db.query(
    `select o.etat,o.version,o.revision_source,o.controles->'donnees' donnees,o.canaux,
            public.aujourdhui_paris()::text jour,f.evenement_id,
            x.bail_suivant_id is null and not exists(
              select from socle.fiches_location r where r.organization_id=o.organization_id
                and r.evenement_vacance_id=o.evenement_vacance_id and r.revision_source>o.revision_source
            ) actuelle
       from socle.offres_location o join socle.fiches_location f
         using(organization_id,lot_id,evenement_vacance_id,revision_source)
       join socle.cycles_occupation x on x.organization_id=o.organization_id and x.lot_id=o.lot_id
         and x.evenement_id=o.evenement_vacance_id
       where o.organization_id=$1 and o.id=$2 and o.lot_id=$3 and o.evenement_vacance_id=$4
       for update of o`,[cible.organisationId,cible.offreId,cible.lotId,cible.evenementVacanceId]);
  if (!o) throw new Error("Annonce indisponible.");
  return { offre:o, lignes:(o.canaux.suivi ?? []) as Destination[] };
}

// 03 prépare la liste des opérations autorisées, sans joindre un site.
// Le récépissé du plan est local et n'est jamais une preuve de diffusion.
async function planifier(db: PoolClient, cible: CibleDossiers, version: number, compte: string, catalogue: Catalogue) {
  const { offre:o, lignes } = await lire(db,cible,compte);
  if (!o.actuelle || o.etat !== "ouverte" || !o.donnees || Number(o.version) !== version) {
    throw new Error("Actualisez l’annonce.");
  }
  const portee = { ...cible, revision:Number(o.revision_source), version };
  const canaux = await catalogue(db,cible.organisationId);
  let texte = "";
  const plan = await simulerCanaux(portee,"https://visites.example.invalid",async () => ({
    source:o.donnees, aujourdHui:o.jour, etat:"ouverte", photos:[], supportCompatible:true,
    visite:{ ...portee, active:true, codePublic:"visite-de-demonstration" }, version, canaux,
  }),[],async (_,annonce) => {
    texte = annonce;
    return o.evenement_id;
  });
  if (plan.blocages.length) throw new Error("Annonce à vérifier.");
  const propositions = plan.canaux.map((p): Destination => {
    const commun = { destinationId:p.destinationId, version };
    if (!("cle" in p)) return { ...commun, canal:p.etat };
    return { ...commun, canal:"partenaire", publication:reserverCanal(o.evenement_id+":"+p.cle) };
  });
  return { propositions, lignes, texte };
}

export async function diffuserSurBanc(pool: Pool, cible: CibleDossiers, version: number,
  catalogue: Catalogue, simuler: PartenaireFictif) {
  const compte = await compteConnecte();
  // Valider les intentions avant le premier essai. Après perte de la
  // réponse ou arrêt du processus, la clé de chaque version reste stable.
  await dansTransaction(pool,async db => {
    const { propositions,lignes } = await planifier(db,cible,version,compte,catalogue);
    for (const p of propositions) {
      const index = lignes.findIndex(l => l.version === version && l.destinationId === p.destinationId);
      if (index < 0) lignes.push(p);
      else if (lignes[index].canal !== "partenaire") lignes[index] = p;
    }
    await sauverCanaux(db,cible,lignes);
  });
  return dansTransaction(pool,async db => {
    // Réévaluer les mentions et l'accord du canal sous le même verrou
    // que le choix. Aucune reprise d'une publication après le retrait.
    const { propositions,lignes,texte } = await planifier(db,cible,version,compte,catalogue);
    for (const p of propositions) {
      if (p.canal !== "partenaire") continue;
      const d = lignes.find(l => l.version === version && l.destinationId === p.destinationId);
      if (d?.canal === "partenaire" && d.publication.cle === p.publication.cle && !d.retrait) {
        await tentative(d,"publier",simuler,texte);
      }
    }
    await sauverCanaux(db,cible,lignes);
    return lignes;
  });
}

export async function reprendreRetraits(pool: Pool, cible: CibleDossiers, simuler: PartenaireFictif) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const { offre,lignes } = await lire(db,cible,compte);
    if (!["retenue","cloturee"].includes(offre.etat)) throw new Error("Aucun choix confirmé.");
    for (const d of lignes) await tentative(d,"retirer",simuler);
    await sauverCanaux(db,cible,lignes);
    return lignes;
  });
}
