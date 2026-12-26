import "server-only";
import type { Pool, PoolClient } from "pg";
import { estDocumentPdfComplet } from "@/lib/file-type";
import { verifierEntretien, vueEntretien, type Entretien, type GesteEntretien } from "@/domaines/07-incidents/entretien";
import { compteConnecte } from "./droits-bail";
import { verifierAccesIncident, type Dossier } from "./signalements";
import { dansTransaction } from "./transaction";
import { imagePrivee } from "./interventions/image";

type Role = "locataire" | "bailleur";
type Commande = Entretien & { locataire: string };

// Verrou commun avec la révision et la clôture. Relire la décision après
// l'attente, pour refuser une action venant d'un ancien onglet.
async function situation(db: PoolClient, d: Dossier, compte: string, role: Role, ecriture = false) {
  await verifierAccesIncident(db,d,compte,role);
  const cible = [d.organisationId,d.incidentId];
  const { rows: [s] } = await db.query(
    `select imputation,auteur_id,demande->>'auteur' auteur from socle.signalements
     where current_database()='gerimmo_ci_socle' and organization_id=$1 and id=$2 and bail_id is not null
     ${ecriture ? "for update" : "for share"}`,cible);
  if (!s) return null;
  const { rows: [revision] } = await db.query(
    "select imputation from socle.reexamens_imputation where organization_id=$1 and incident_id=$2 and etape='revision'",cible);
  const transmis = s.imputation === "locataire" && revision?.imputation === "bailleur";
  if (!transmis && (revision?.imputation ?? s.imputation) !== "locataire") return null;
  const { rows: [commande] } = await db.query<Commande>(
    `select locataire_id locataire,artisan,to_char(rendez_vous,'YYYY-MM-DD"T"HH24:MI') "rendezVous",
       diagnostic_le is not null diagnostic,nature preuve
     from socle.entretiens_personnels where organization_id=$1 and incident_id=$2`,cible);
  // Personne ne peut se substituer au locataire qui a signalé le problème
  // ou reprendre la commande personnelle d'un colocataire.
  if (role === "locataire" && ((s.auteur === "locataire" && s.auteur_id !== compte)
    || (commande && commande.locataire !== compte))) return null;
  const { rows: [periode] } = await db.query(
    `select numero,rouvert_le from socle.clotures_incidents where organization_id=$1 and incident_id=$2
     order by numero desc limit 1`,cible);
  if (periode && !periode.rouvert_le && !commande?.preuve) return null;
  return { commande: commande ?? null, revision: !!revision, transmis, numero: (periode?.numero ?? 0)+1 };
}

export async function voirEntretien(pool: Pool, d: Dossier, role: Role) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const etat = await situation(db,d,compte,role);
    return etat ? vueEntretien(etat.commande,role,etat.revision,etat.transmis) : null;
  });
}

// Le contenu ne part pas au chargement de la page. Aucun nom de fichier,
// emplacement de stockage ou lien réutilisable n'est communiqué.
export async function preuveEntretien(pool: Pool, d: Dossier, role: Role) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const etat = await situation(db,d,compte,role);
    if (!etat?.commande?.preuve || etat.transmis) throw new Error("Accès refusé.");
    const { rows: [piece] } = await db.query(
      `select preuve from socle.entretiens_personnels where organization_id=$1 and incident_id=$2
       and partage_le is not null`,[d.organisationId,d.incidentId]);
    const mime = etat.commande.preuve === "photo" ? "image/jpeg" : "application/pdf";
    return "data:"+mime+";base64,"+piece.preuve.toString("base64");
  });
}

export async function enregistrerEntretien(pool: Pool, d: Dossier, action: GesteEntretien) {
  const compte = await compteConnecte();
  return dansTransaction(pool,async db => {
    const etat = await situation(db,d,compte,"locataire",true);
    if (!etat || etat.transmis) throw new Error("Accès refusé.");
    const choix = verifierEntretien(etat.commande,action,etat.revision);
    if (!choix) return;
    const cible = [d.organisationId,d.incidentId,compte];
    if (choix.geste === "choisir") {
      await db.query(
        "insert into socle.entretiens_personnels(organization_id,incident_id,locataire_id,artisan) values($1,$2,$3,$4)",
        [...cible,choix.artisan]);
    } else if (choix.geste === "dater") {
      await db.query(
        `update socle.entretiens_personnels set rendez_vous=$4,convenu_le=clock_timestamp()
         where organization_id=$1 and incident_id=$2 and locataire_id=$3`,[...cible,choix.rendezVous]);
    } else if (choix.geste === "diagnostic") {
      await db.query(
        `update socle.entretiens_personnels set diagnostic_le=clock_timestamp()
         where organization_id=$1 and incident_id=$2 and locataire_id=$3`,cible);
    } else {
      const octets = Buffer.from(await choix.fichier.arrayBuffer());
      const pdf = estDocumentPdfComplet(octets);
      const preuve = pdf ? octets : await imagePrivee(choix.fichier);
      if (etat.commande?.preuve) {
        const deja = await db.query(
          "select 1 from socle.entretiens_personnels where organization_id=$1 and incident_id=$2 and locataire_id=$3 and preuve=$4",
          [...cible,preuve]);
        if (!deja.rowCount) throw new Error("Une autre preuve a déjà été partagée.");
        return;
      }
      // Le partage explicite et la clôture sont indissociables. Aucun paiement,
      // aucune facture du réseau et aucun avis ne sont déclenchés.
      await db.query(
        `update socle.entretiens_personnels set partage_le=clock_timestamp(),preuve=$4,nature=$5
         where organization_id=$1 and incident_id=$2 and locataire_id=$3`,[...cible,preuve,pdf ? "facture" : "photo"]);
      await db.query(
        `insert into socle.clotures_incidents(organization_id,incident_id,clos_par,numero,motif)
         values($1,$2,$3,$4,'resolu')`,[...cible,etat.numero]);
    }
  });
}

// Une inversion vers le bailleur crée un autre dossier dans la transaction
// de la décision. Il reprend le lot et sa localisation, jamais la commande
// personnelle, le devis, le rendez-vous ou la pièce du locataire.
export async function ouvrirDossierBailleur(db: PoolClient, d: Dossier, compte: string, motif: string) {
  const { rows: [origine] } = await db.query(
    `select lot_id,bail_id,demande->'localisation' localisation,gen_random_uuid() cle
     from socle.signalements where organization_id=$1 and id=$2 and imputation='locataire'
       and current_database()='gerimmo_ci_socle'`,[d.organisationId,d.incidentId]);
  if (!origine) throw new Error("Dossier d’origine indisponible.");
  const demande = {
    organisationId: d.organisationId, lotId: origine.lot_id, bailId: origine.bail_id,
    auteur: "bailleur", titre: "Entretien repris par le propriétaire", description: "",
    urgent: false, photoId: null, cle: origine.cle,
    ...(origine.localisation && { localisation: origine.localisation }),
  };
  const { rows: [suite] } = await db.query(
    `insert into socle.signalements(organization_id,auteur_id,cle,demande,lot_id,bail_id,alerte_prete,
       qualification_id,qualifie_par,imputation,justification,qualifie_le)
     values ($1,$2,$3,$4,$5,$6,false,gen_random_uuid(),$2,'bailleur',$7,clock_timestamp())
     returning id,qualification_id`,[d.organisationId,compte,origine.cle,demande,origine.lot_id,origine.bail_id,motif]);
  await db.query("select socle.emettre($1,'incident.signale',$2,$3)",
    [d.organisationId,suite.id,{ incident_id: suite.id, lot_id: origine.lot_id }]);
  if (origine.bail_id) await db.query("select socle.emettre($1,'incident.rattache',$2,$3)",
    [d.organisationId,suite.id,{ incident_id: suite.id, bail_id: origine.bail_id }]);
  await db.query("select socle.emettre($1,'incident.qualifie',$2,$3)",
    [d.organisationId,suite.qualification_id,{ incident_id: suite.id, qualification_id: suite.qualification_id }]);
}
