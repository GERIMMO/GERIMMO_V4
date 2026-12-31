import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { avecDetenteur } from "@/lib/lien-detenteur";
import { LANCEMENT_GRATUIT, PHRASES_LANCEMENT } from "@/lib/lancement";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";
import { listerDetenteurs, type DetentionNommee } from "@/lib/resume-bien-proprietaire";
import styles from "./compte-proprietaire.module.css";

// « Mon compte » du propriétaire (maquette validée le 30/12/2026) : ses structures, sa sécurité, ses données. Des repères et
// des liens ; chaque réglage garde son écran et ses règles.

type Structure = { id: string; nom: string; biens: number; lots: number };

/** Ce que chaque détenteur possède aujourd'hui. `null` : la lecture a échoué. */
export async function lireStructures(db: SupabaseClient, orgId: string): Promise<Structure[] | null> {
  try {
    const [detentions, lots] = await Promise.all([
      lireToutesLesPages<{ id: string; person_id: string } & DetentionNommee>((debut, fin) => db.from("detentions")
        .select("id,lot_id,person_id,person:persons!detentions_person_id_fkey(nom,prenom)", { count: "exact" })
        .eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin), d => d.id),
      lireToutesLesPages<{ id: string; bien_id: string }>((debut, fin) => db.from("lots").select("id,bien_id", { count: "exact" }).eq("organization_id", orgId).neq("etat", "archive").order("id").range(debut, fin), l => l.id),
    ]);
    if (detentions.echec || lots.echec) return null;
    const bienDe = new Map(lots.lignes.map(l => [l.id, l.bien_id]));
    return listerDetenteurs(lots.lignes.map(l => l.id), detentions.lignes).map(d => ({ id: d.id, nom: d.nom, lots: d.lots.size, biens: new Set([...d.lots].map(l => bienDe.get(l))).size }));
  } catch {
    return null;
  }
}

const compte = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export async function VosStructures({ supabase, orgId, base }: { supabase: SupabaseClient; orgId: string; base: string }) {
  const structures = await lireStructures(supabase, orgId);
  return <section className={styles.carte} aria-labelledby="vos-structures">
    <h2 id="vos-structures">Vos structures</h2>
    <p>Votre nom propre, vos SCI : à chacune ses biens, ses comptes et sa déclaration.</p>
    {structures === null ? <p role="alert" className="err">Vos structures n’ont pas pu être lues. Rechargez la page.</p>
      : structures.length === 0 ? <p>Aucune structure ne détient encore de bien.</p>
      : <ul>{structures.map(s => <li key={s.id}><span><strong>{s.nom}</strong><small>{compte(s.biens, "bien")}, {compte(s.lots, "lot")}</small></span>
        <Link href={avecDetenteur(`${base}/parc`, s)} aria-label={`Voir les biens, ${s.nom}`}>Voir les biens</Link></li>)}</ul>}
    <Link href={`${base}/personnes#creer-fiche`} className="btn-secondaire">Ajouter une structure</Link>
  </section>;
}

/** L'état du second facteur se lit sur le compte connecté ; illisible, la ligne ne prétend rien. */
export async function SecuriteEtDonnees({ supabase }: { supabase: SupabaseClient }) {
  const { data, error } = await supabase.auth.getUser();
  const facteurs = data?.user?.factors ?? [];
  const active = facteurs.some(f => f.status === "verified");
  return <section className={styles.carte} aria-labelledby="securite-donnees">
    <h2 id="securite-donnees">Sécurité et données</h2>
    <ul>
      <li><span><strong>Mot de passe</strong><small>{data?.user?.email ? `Pour ${data.user.email}` : "Celui de votre connexion"}</small></span><Link href="/compte#mot-de-passe" aria-label="Changer le mot de passe">Changer</Link></li>
      <li><span><strong>Vérification en deux étapes</strong><small>{error || !data?.user ? "État à lire sur la page de sécurité" : active ? "Activée" : "Conseillée, pas encore activée"}</small></span>
        <Link href="/compte#second-facteur" aria-label={active ? "Gérer la vérification en deux étapes" : "Activer la vérification en deux étapes"}>{active ? "Gérer" : "Activer"}</Link></li>
      <li><span><strong>Copie de vos données</strong><small>Tableaux et documents dans une seule archive</small></span><Link href="/compte/donnees#archive" aria-label="Demander une copie de vos données">Demander</Link></li>
    </ul>
  </section>;
}

export function CeQueThiraSignale({ base }: { base: string }) {
  return <section className={styles.carte} aria-labelledby="signalements">
    <h2 id="signalements">Ce que {MARQUE.nom} vous signale</h2>
    <p>Loyers en retard, incidents, dates limites et documents manquants sont réunis dans « À faire », les plus urgents d’abord.</p>
    <Link href={`${base}/alertes`} className="btn-secondaire">Ouvrir À faire</Link>
  </section>;
}

export function EncartLancement() {
  if (!LANCEMENT_GRATUIT) return null;
  const [premiere, ...suite] = PHRASES_LANCEMENT;
  return <section className={styles.lancement} aria-label="Période de lancement"><h2>{premiere}</h2>{suite.map(phrase => <p key={phrase}>{phrase}</p>)}</section>;
}
