import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { eur, formaterDate } from "@/lib/ged";
import { titreIncidentProprietaire } from "@/lib/incidents";
import type { EtatLigneCarnet } from "@/lib/invitations-artisan";
import { MARQUE } from "@/lib/marque";
import { COULEURS_INTERVENTION, STATUTS_INTERVENTION } from "./referentiel";
import styles from "./carnet.module.css";

export type MissionCarnet = { id: string; artisan_id: string; incident_id: string; statut: string; confiee_le: string; terminee_le: string | null };
export type ArtisanAffiche = { id: string; nom: string; telephone: string | null; email: string | null; metiers: string[]; zone: string[] | null; etat: EtatLigneCarnet | null };

/** « 4,5 sur 5 (2 avis) » : les notes que le propriétaire et ses locataires ont données, jamais celles d'autres clients. Pure. */
export function resumeNotes(notes: readonly { note_globale: number }[]): string {
  if (notes.length === 0) return "Pas encore noté";
  const moyenne = notes.reduce((t, n) => t + n.note_globale, 0) / notes.length;
  return `${moyenne.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} sur 5 (${notes.length} avis)`;
}

/** La fiche d'un artisan du carnet, à droite de la liste (maquette du 30/12/2026). Ses assurances restent à lui : la page dit qui les contrôle. */
export async function FicheCarnet({ supabase, orgId, base, artisan, missions }: { supabase: SupabaseClient; orgId: string; base: string; artisan: ArtisanAffiche; missions: MissionCarnet[] }) {
  const recentes = missions.slice(0, 8), ids = recentes.map(m => m.id);
  const [incidents, factures, notes] = await Promise.all([
    ids.length ? supabase.from("incidents").select("id,titre,categorie,description,lot_id").eq("organization_id", orgId).in("id", recentes.map(m => m.incident_id)) : { data: [], error: null },
    ids.length ? supabase.from("intervention_factures").select("intervention_id,montant_ttc_cents,refusee_le").eq("organization_id", orgId).in("intervention_id", ids) : { data: [], error: null },
    supabase.from("artisan_evaluations").select("note_globale").eq("organization_id", orgId).eq("artisan_id", artisan.id).is("retiree_le", null),
  ]);
  const parIncident = new Map((incidents.data ?? []).map(i => [i.id as string, i]));
  const lots = parIncident.size ? await supabase.from("lots").select("id,nom").eq("organization_id", orgId).in("id", [...parIncident.values()].flatMap(i => i.lot_id ? [i.lot_id as string] : [])) : { data: [] };
  const nomsLots = new Map((lots.data ?? []).map(l => [l.id as string, l.nom as string]));
  const montants = new Map<string, number>();
  for (const f of factures.data ?? []) if (!f.refusee_le) montants.set(f.intervention_id, (montants.get(f.intervention_id) ?? 0) + Number(f.montant_ttc_cents));
  const illisible = incidents.error || factures.error || notes.error;
  return <section id="fiche-artisan" aria-labelledby="nom-artisan" className={styles.fiche}>
    <h2 id="nom-artisan">{artisan.nom}</h2>
    {artisan.metiers.length > 0 && <p>{artisan.metiers.join(", ")}</p>}
    {(artisan.telephone || artisan.email) && <div className={styles.gestes}>
      {artisan.telephone && <a href={`tel:${artisan.telephone.replace(/\s/g, "")}`} className="btn-secondaire"><Phone size={15} aria-hidden="true" />Appeler</a>}
      {artisan.email && <a href={`mailto:${artisan.email}`} className="btn-secondaire"><Mail size={15} aria-hidden="true" />Écrire</a>}
    </div>}
    <dl>
      {artisan.telephone && <div><dt>Téléphone</dt><dd>{artisan.telephone}</dd></div>}
      {artisan.email && <div><dt>E-mail</dt><dd>{artisan.email}</dd></div>}
      {artisan.zone && <div><dt>Zone d’intervention</dt><dd>{artisan.zone.length ? artisan.zone.join(", ") : "Non renseignée"}</dd></div>}
      {artisan.etat && <div><dt>État</dt><dd>{artisan.etat.libelle}</dd></div>}
      <div><dt>Avis dans votre espace</dt><dd>{notes.error ? "Indisponible" : resumeNotes(notes.data ?? [])}</dd></div>
    </dl>
    <p className={styles.assurances}>{MARQUE.nom} ne propose un artisan que si sa garantie décennale est valide, quand les travaux l’exigent.</p>
    <h3>Travaux faits pour vous</h3>
    {illisible && <p role="alert" className="err">Une partie du suivi de cet artisan n’a pas pu être chargée. Rechargez la page.</p>}
    {recentes.length === 0 ? <p>Il n’a pas encore travaillé pour vous.</p> : <ul>{recentes.map(m => {
      const incident = parIncident.get(m.incident_id), montant = montants.get(m.id);
      return <li key={m.id}><Link href={`${base}/incidents?sel=${m.incident_id}`}>
        <span><strong>{incident ? titreIncidentProprietaire(incident as { titre: string | null; categorie: string; description: string | null }) : "Consulter l’intervention"}</strong>
          <small>{[incident?.lot_id && nomsLots.get(incident.lot_id), m.terminee_le ? `terminée le ${formaterDate(m.terminee_le)}` : `confiée le ${formaterDate(m.confiee_le)}`].filter(Boolean).join(", ")}</small></span>
        <span>{montant !== undefined && <b>{eur(montant / 100)}</b>}<span className={COULEURS_INTERVENTION[m.statut] ?? "puce puce-grise"}>{STATUTS_INTERVENTION[m.statut] ?? m.statut}</span></span>
      </Link></li>;
    })}</ul>}
    {missions.length > recentes.length && <p>Les {recentes.length} interventions les plus récentes, sur {missions.length}.</p>}
  </section>;
}
