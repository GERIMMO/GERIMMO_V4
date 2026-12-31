import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LogementLocataire } from "@/lib/contexte-messages";
import { avecDetenteur } from "@/lib/lien-detenteur";
import { loyerDuMois, type Ton } from "@/lib/fiche-immeuble";
import { moisEnFrancais } from "@/lib/ged";
import { deElide } from "@/lib/elision";
import { ETATS_INCIDENT, titreIncidentProprietaire } from "@/lib/incidents";
import { chargerRetardsARelancer } from "@/lib/retards-a-relancer";
import { lireEcheancesMensuelles } from "@/lib/suivi-mensuel-loyers";
import styles from "./messagerie.module.css";

const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });

/** À droite de la conversation : l'incident ouvert du logement, le loyer du mois et les fiches utiles (maquette du 30/12/2026). */
export async function ContexteConversation({ supabase, orgId, base, logement, detenteur, aujourdHui }: {
  supabase: SupabaseClient; orgId: string; base: string; logement: LogementLocataire | null; detenteur: { id: string } | null; aujourdHui: string;
}) {
  const [incidents, echeances] = logement ? await Promise.all([
    supabase.from("incidents").select("id,titre,categorie,description,urgence,etat,created_at").eq("organization_id", orgId).eq("lot_id", logement.lotId).neq("etat", "clos")
      .order("urgence", { ascending: false }).order("created_at", { ascending: false }).limit(1),
    lireEcheancesMensuelles(supabase, orgId, aujourdHui.slice(0, 7)),
  ]) : [null, null];
  const duBail = echeances && logement ? echeances.filter(l => l.bail_id === logement.bailId) : null;
  const retards = duBail?.length ? await chargerRetardsARelancer(supabase, orgId, duBail, aujourdHui) : null;
  const loyer = logement ? loyerDuMois(logement.bailId, echeances, retards && !retards.erreur ? new Map(retards.baux.map(b => [b.bail_id, b.reste])) : null) : null;
  const incident = incidents?.data?.[0] ?? null;
  const mois = moisEnFrancais(aujourdHui.slice(0, 7)).replace(/ \d{4}$/, "");
  const infos: [string, string, Ton?][] = [];
  if (incident) infos.push(["Étape", ETATS_INCIDENT[incident.etat] ?? "À vérifier", incident.urgence === "urgente" ? "urgent" : undefined], ["Signalé", `Le ${jour(incident.created_at)}`]);
  else if (incidents?.error) infos.push(["Incidents", "Non lus", "attente"]);
  if (logement) infos.push(["Logement", logement.texte]);
  if (loyer) infos.push([`Loyer ${deElide(mois)}`, loyer.texte, loyer.ton]);
  return <aside className={styles.contexte} aria-labelledby="contexte-conversation-titre">
    <h2 id="contexte-conversation-titre">{incident ? titreIncidentProprietaire(incident) : "En bref"}</h2>
    {infos.length ? <dl>{infos.map(([libelle, valeur, ton]) => <div key={libelle}><dt>{libelle}</dt><dd data-ton={ton}>{valeur}</dd></div>)}</dl> : <p>Cette personne n’a pas de bail en cours.</p>}
    <div className={styles.gestesContexte}>
      {incident && <Link href={avecDetenteur(`${base}/incidents?sel=${incident.id}`, detenteur)} className="btn-or">Ouvrir l’incident</Link>}
      {logement && loyer && (loyer.ton === "urgent" || loyer.ton === "attente") && <Link href={`${base}/baux/${logement.bailId}#loyers`} className={incident ? "btn-secondaire" : "btn-or"}>Suivre le loyer</Link>}
      {logement && <Link href={`${base}/baux/${logement.bailId}`} className="btn-secondaire">Voir le bail</Link>}
    </div>
  </aside>;
}
