import "server-only";
import type { Pool, PoolClient } from "pg";
import { compteConnecte } from "../droits-bail";
import { verifierAccesIncident, type Dossier } from "../signalements";
import { dansTransaction } from "../transaction";

type Role = "locataire" | "bailleur";
export type Notes = { globale: number } | { qualite: number; delai: number; prix: number };
export type InvitationAvis = { intervention: string; periode: number };
export type AvisMission =
  | { etat: "invite"; invitation: InvitationAvis; entreprise: string }
  | { etat: "depose" }
  | { etat: "retire"; motif: string | null };

function mesurer(role: Role, saisie: Notes) {
  const champs = role === "locataire" ? "globale" : "delai,prix,qualite";
  if (!saisie || Object.keys(saisie).sort().join() !== champs ||
      !Object.values(saisie).every(v => Number.isInteger(v) && v >= 1 && v <= 5)) {
    throw new Error("Choisissez une note de 1 à 5 pour chaque critère.");
  }
  if ("globale" in saisie) return [saisie.globale,null,null,null];
  const { qualite, delai, prix } = saisie;
  return [Math.round((qualite + delai + prix) / 3),qualite,delai,prix];
}

// Le point d’entrée commun vérifie l’accès au dossier et sa clôture sous
// le même verrou que la réouverture. Seul le message reçu par 08 atteste
// la validation des travaux. Aucune invitation par courrier ni tâche en double.
async function ouvrir(db: PoolClient, d: Dossier, role: Role, compte: string) {
  await verifierAccesIncident(db,d,compte,role);
  const cible = [d.organisationId,d.incidentId];
  await db.query("select id from socle.signalements where organization_id=$1 and id=$2 for update",cible);
  const { rows: [cloture] } = await db.query(
    `select numero from socle.clotures_incidents where organization_id=$1 and incident_id=$2
      and motif='resolu' and rouvert_le is null`, cible);
  if (!cloture) return null;
  const { rows: [mission] } = await db.query(
    `select m.id,m.artisan_id,m.choisi_par,a.raison_sociale,v.compte_rendu_id
     from socle.missions_artisans m
     join socle.validations_missions v on v.organization_id=m.organization_id and v.intervention_id=m.id
     join public.artisans a on a.id=m.artisan_id
     where m.organization_id=$1 and m.incident_id=$2 and m.reponse='acceptee'
       and a.account_id is distinct from $3 for share of m,a`, [...cible,compte]);
  if (!mission) return null;
  if (role === "bailleur" && mission.choisi_par !== compte) return null;
  if (role === "locataire") {
    if (mission.choisi_par === compte) return null;
    // Un nouvel occupant ne peut pas donner un avis sur le travail du précédent.
    const invite = await db.query(
      `select 1 from socle.reponses_travaux where organization_id=$1 and compte_rendu_id=$2
        and occupant_id=$3 and reponse in ('accord','tacite') for share`,
      [d.organisationId,mission.compte_rendu_id,compte]);
    if (!invite.rowCount) return null;
  }
  const source = role === "bailleur" ? "gerant" : "locataire";
  const ref = [d.organisationId,mission.id,source];
  const { rows: [avis] } = await db.query(
    `select evaluateur_account_id=$4 auteur, note_globale,note_qualite,note_delai,note_prix,retiree_le
       from socle.avis_missions
      where organization_id=$1 and mission_id=$2 and source=$3 for share`, [...ref,compte]);
  if (avis && !avis.auteur) return null;
  const invitation = { intervention: String(mission.id), periode: Number(cloture.numero) };
  return { ref, avis, invitation, artisan: mission.artisan_id, entreprise: String(mission.raison_sociale) };
}

export async function demandeAvis(pool: Pool, dossier: Dossier, role: Role): Promise<AvisMission | null> {
  const compte = await compteConnecte();
  return dansTransaction(pool, async db => {
    const vue = await ouvrir(db,dossier,role,compte);
    if (!vue) return null;
    if (!vue.avis) return { etat: "invite", invitation: vue.invitation, entreprise: vue.entreprise };
    if (!vue.avis.retiree_le) return { etat: "depose" };
    // Le compte vient de la session vérifiée. Le paramètre de transaction
    // alimente auth.uid() uniquement pour la lecture réservée à l'auteur.
    await db.query("select set_config('request.jwt.claim.sub',$1,true)",[compte]);
    const { rows: [retrait] } = await db.query(
      `select retrait_motif from public.retraits_de_mes_notes($1)
        where intervention_id=$2 and source=$3`, vue.ref);
    return { etat: "retire", motif: retrait?.retrait_motif ?? null };
  });
}

export async function deposerAvis(pool: Pool, dossier: Dossier, role: Role, cible: InvitationAvis, saisie: Notes) {
  const compte = await compteConnecte();
  const notes = mesurer(role,saisie);
  return dansTransaction(pool, async db => {
    const vue = await ouvrir(db,dossier,role,compte);
    if (!vue || vue.invitation.intervention !== cible?.intervention || vue.invitation.periode !== cible.periode) {
      throw new Error("Invitation indisponible.");
    }
    const { avis, ref, artisan } = vue;
    if (avis) {
      const connues = [avis.note_globale,avis.note_qualite,avis.note_delai,avis.note_prix];
      if (notes.every((note,i) => note === connues[i])) return;
      throw new Error("Avis déjà enregistré.");
    }
    await db.query(
      `insert into socle.avis_missions
       (organization_id,mission_id,source,artisan_id,evaluateur_account_id,note_globale,note_qualite,note_delai,note_prix)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...ref,artisan,compte,...notes]);
  });
}

// Le calcul historique C-31 compte aussi les anciennes interventions.
// Pour la page du banc, une moyenne sous le seuil ne franchit pas le serveur.
export async function maNote(pool: Pool) {
  const compte = await compteConnecte();
  const { rows: [resume] } = await pool.query<{ nombre: number; moyenne: number | null }>(
    `select n.nb_evaluations nombre, case when n.publiable then n.note_publiee::float8 end moyenne
     from public.artisans a join public.accounts c on c.id=a.account_id
     cross join lateral public.artisan_note(a.id) n
     where a.account_id=$1 and c.efface_le is null`, [compte]);
  return resume ?? null;
}
