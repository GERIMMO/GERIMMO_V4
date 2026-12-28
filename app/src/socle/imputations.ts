import "server-only";
import type { Pool, PoolClient } from "pg";
import { preparerQualification, type Qualification } from "@/domaines/07-incidents/signalement";
import { motifContestation, type EtatImputation, type Version } from "@/domaines/07-incidents/imputation";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { compteConnecte } from "./droits-bail";
import { ouvrirDossierBailleur } from "./entretiens-personnels";
import { dansTransaction } from "./transaction";

type Role = "locataire" | "bailleur";
type Ligne = {
  etape: "diagnostic" | "revision" | `contestation_${Version}`;
  motif: string | null;
  imputation: Qualification["imputation"] | null;
  intervention_id: string | null;
  auteur_id: string | null;
};

async function dossier(db: PoolClient, d: Dossier, ecriture = false) {
  const cible = [d.organisationId,d.incidentId];
  const { rows: [fiche] } = await db.query<Qualification>(
    `select imputation,justification from socle.signalements
     where organization_id=$1 and id=$2 and qualification_id is not null ${ecriture ? "for update" : "for share"}`,cible);
  if (!fiche) return null;
  const { rows } = await db.query<Ligne>(
    `select etape,motif,imputation,auteur_id,intervention_id from socle.reexamens_imputation
     where organization_id=$1 and incident_id=$2 order by cree_le,id`,cible);
  const { rows: [etat] } = await db.query<{ clos: boolean; facture: boolean; personnel: boolean }>(
    `select exists(select 1 from socle.clotures_incidents where organization_id=$1 and incident_id=$2
         and rouvert_le is null) clos,
       exists(select 1 from socle.suivi_incidents where organization_id=$1 and incident_id=$2
         and nature='facture.validee') facture,
       exists(select 1 from socle.entretiens_personnels where organization_id=$1 and incident_id=$2
         and diagnostic_le is not null) personnel`,cible);
  return { fiche, rows, ...etat, revision: rows.find(l => l.etape === "revision"),
    diagnostic: rows.find(l => l.etape === "diagnostic") };
}

// Entrée privée du destinataire 07 pour la livraison de fin de travaux.
// Aucun paramètre de formulaire ne peut remplacer le fait attendu de 08.
export async function noterCauseDifferente(db: PoolClient, d: Dossier, intervention: string) {
  const etat = await dossier(db,d,true);
  if (etat?.diagnostic?.intervention_id === intervention) return;
  if (!etat || etat.diagnostic) throw new Error("Diagnostic incompatible.");
  const cible = [d.organisationId,d.incidentId,intervention];
  const accord = await db.query(
    `select 1 from socle.suivi_incidents where organization_id=$1 and incident_id=$2
       and intervention_id=$3 and nature='intervention.acceptee'`,cible);
  if (!accord.rowCount) throw new Error("Accord attendu.");
  await db.query(
    `insert into socle.reexamens_imputation(organization_id,incident_id,intervention_id,etape)
      values ($1,$2,$3,'diagnostic')`,cible);
}

// Les motifs restent dans les deux espaces autorisés. Un colocataire ne lit
// pas les contestations de ses voisins. L’artisan n’accède à aucune décision.
export async function voirImputation(pool: Pool, d: Dossier, role: Role): Promise<EtatImputation | null> {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    await verifierAccesIncident(db,d,compte,role);
    const etat = await dossier(db,d);
    if (!etat) return null;
    const { fiche, rows, revision, diagnostic, clos, facture } = etat;
    const motifs = (version: Version) => rows.filter(l => l.etape === "contestation_"+version
      && (role === "bailleur" || l.auteur_id === compte)).map(l => l.motif!);
    const version = revision ? "revision" : "initiale";
    return {
      initiale: { ...fiche, contestations: motifs("initiale") },
      revision: revision ? { imputation: revision.imputation!, justification: revision.motif!,
        contestations: motifs("revision") } : null,
      causeDifferente: !!diagnostic || etat.personnel,
      revisable: role === "bailleur" && (!!diagnostic || etat.personnel) && !clos && !facture && !revision,
      contestable: role === "locataire" && !clos && !motifs(version).length ? version : null,
    };
  });
}

export async function contesterDecision(pool: Pool, d: Dossier, version: Version, texte: string) {
  const compte = await compteConnecte();
  const motif = motifContestation(texte);
  if (version !== "initiale" && version !== "revision") throw new Error("Décision inconnue.");
  return dansTransaction(pool,async db => {
    await verifierAccesIncident(db,d,compte,"locataire");
    const etat = await dossier(db,d,true);
    const etape = "contestation_"+version;
    const deja = etat?.rows.find(l => l.etape === etape && l.auteur_id === compte);
    if (deja?.motif === motif) return;
    if (deja || !etat || etat.clos || version !== (etat.revision ? "revision" : "initiale")) {
      throw new Error("Actualisez la décision.");
    }
    await db.query(
      `insert into socle.reexamens_imputation(organization_id,incident_id,etape,auteur_id,motif)
       values ($1,$2,$3,$4,$5)`,[d.organisationId,d.incidentId,etape,compte,motif]);
  });
}

// La qualification sur laquelle l’artisan a été choisi reste intacte.
// Le réexamen du dossier n’écrit ni facture, ni créance, ni règlement.
export async function reviserDecision(pool: Pool, d: Dossier, choix: Qualification) {
  const compte = await compteConnecte();
  const { imputation, justification } = preparerQualification(choix);
  return dansTransaction(pool,async db => {
    await verifierAccesIncident(db,d,compte,"bailleur");
    const etat = await dossier(db,d,true);
    const revision = etat?.revision;
    if (revision?.auteur_id === compte && revision.imputation === imputation && revision.motif === justification) return;
    if (!etat || (!etat.diagnostic && !etat.personnel) || revision || etat.clos || etat.facture) {
      throw new Error("Réexamen indisponible.");
    }
    await db.query(
      `insert into socle.reexamens_imputation(organization_id,incident_id,etape,auteur_id,imputation,motif)
       values ($1,$2,'revision',$3,$4,$5)`,[d.organisationId,d.incidentId,compte,imputation,justification]);
    if (etat.fiche.imputation === "locataire" && imputation === "bailleur") {
      await ouvrirDossierBailleur(db,d,compte,justification);
    }
  });
}
