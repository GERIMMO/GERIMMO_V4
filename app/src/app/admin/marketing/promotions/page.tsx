import Image from "next/image";
import Link from "next/link";
import { Bell, CalendarDays, Megaphone } from "lucide-react";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { promotionsFacebookEnLigne } from "@/lib/facebook";
import { formaterDateHeureLongueParis } from "@/lib/heure-paris";
import { createClient } from "@/lib/supabase/server";
import { clientDeService } from "@/lib/supabase/service";
import { joursPromotions, NOMS_GABARITS, texteAvecLien } from "@/lib/promotions/contenu";
import { capacitesPromotions, lireInscriptionsPromotions, lireReglagesPromotions, type Promotion } from "@/lib/promotions/service";
import base from "../../repertoires.module.css";
import styles from "./promotions.module.css";
import { ActionPromotion, PartageGroupe, PreparerCalendrier, Reglages, TexteEtVisuel } from "./formulaires";

export const metadata = { title: "Promotions Facebook — Marketing et communication" };
export const dynamic = "force-dynamic";
const PAGE = "/admin/marketing/promotions";
const STATUTS: Record<Promotion["statut"], string> = {
  brouillon: "À relire", prete: "Validée", en_cours: "Envoi en cours", publiee: "Publiée sur Facebook", simulee: "Simulée",
  a_reprendre: "Nouvelle tentative prévue", a_verifier: "Confirmation à vérifier", echec: "Échec", annulee: "Créneau retiré",
};
const libelleAlerte: Record<string, string> = { groupe: "Variante prête à partager", facebook: "Diffusion à vérifier", validation: "Validation à donner" };
const date = (d: string | null) => formaterDateHeureLongueParis(d);

export default async function PagePromotions({ searchParams }: PageProps<"/admin/marketing/promotions">) {
  const compte = await createClient();
  const { data: autorise } = await compte.rpc("is_permanent_super_admin");
  if (autorise !== true) notFound();
  const db = clientDeService();
  const q = await searchParams;
  const reglages = db ? await lireReglagesPromotions(db).catch(() => null) : null;
  if (!db || !reglages) return <main className={base.page}><TitreEcran rubrique="journal">Promotions Facebook</TitreEcran><p role="alert" className={base.notice}>Le calendrier promotionnel est momentanément indisponible.</p></main>;
  const [resultat, alertes, inscriptions, journal] = await Promise.all([
    db.from("marketing_promotions").select("*").order("programmee_le", { ascending: false }).limit(80),
    db.from("marketing_promotions_alertes").select("promotion_id,type").is("lue_le", null).order("cree_le", { ascending: false }).limit(30),
    lireInscriptionsPromotions(db),
    db.from("publications").select("id,titre,programmee_pour,facebook_publie_le").or("programmee_pour.not.is.null,facebook_publie_le.not.is.null").order("programmee_pour", { ascending: false, nullsFirst: false }).limit(18),
  ]);
  const posts = (resultat.data ?? []) as Promotion[];
  const maintenant = new Date().getTime();
  const calendrier = posts.filter(p => p.statut !== "annulee" && Date.parse(p.programmee_le) >= maintenant && !["publiee", "simulee"].includes(p.statut)).reverse();
  const autres = posts.filter(p => !calendrier.includes(p));
  const selection = posts.find(p => p.id === q.publication) ?? calendrier[0] ?? posts[0];
  const notifications = (alertes.data ?? []).filter(a => posts.some(p => p.id === a.promotion_id && (a.type === "groupe" ? !p.groupe_partage_le : a.type === "validation" ? !p.valide_le && p.statut === "brouillon" : ["a_reprendre", "echec", "a_verifier"].includes(p.statut))));
  const groupes = posts.filter(p => p.statut !== "annulee");
  const r = reglages.promotions;
  const enLigne = promotionsFacebookEnLigne();
  const libelleMode = !r.actif ? "En pause" : r.direct && enLigne ? "Envois Facebook activés" : "Simulation";
  const edit = selection && ["brouillon", "prete", "a_reprendre", "echec"].includes(selection.statut);
  function liste(promotions: Promotion[]) {
    return <ul className={styles.liste}>{promotions.map(p => <li key={p.id}><Link href={`${PAGE}?publication=${p.id}#apercu`} aria-current={selection?.id === p.id ? "true" : undefined}>
      <span><strong>{p.titre}</strong><small>{date(p.programmee_le)}</small></span><span className={styles.etiquette} data-erreur={["echec", "a_verifier"].includes(p.statut)}>{STATUTS[p.statut]}</span>
    </Link></li>)}</ul>;
  }
  return <main className={`${base.page} ${styles.page}`}>
    <header className={base.header}>
      <div><p className={base.eyebrow}>Marketing et communication</p><TitreEcran rubrique="journal">Promotions Facebook</TitreEcran><p className={base.subtitle}>Deux publications pour faire découvrir Thira. Le calendrier du Journal est affiché à côté.</p></div>
      <Link href="/admin/marketing" className="btn-secondaire">Communication et résultats</Link>
    </header>
    {(resultat.error || alertes.error || journal.error) && <p className={base.notice} role="alert">Une partie des résultats est indisponible. Actualisez la page.</p>}
    <div className={styles.bandeau}><span className={styles.etiquette}><Megaphone size={16} aria-hidden />{libelleMode}</span><span>{r.validation ? "Validation manuelle" : "Mode automatique"}</span><a href="#groupes"><Bell size={16} aria-hidden />{notifications.length ? `${notifications.length} à traiter` : "Bibliothèque groupes"}</a></div>
    {notifications.length > 0 && <section className={styles.carte} aria-labelledby="titre-action">
      <h2 id="titre-action">À traiter</h2>
      <ul className={styles.liste}>{notifications.slice(0, 6).map(a => <li key={`${a.promotion_id}-${a.type}`}><Link href={`${PAGE}?publication=${a.promotion_id}#${a.type === "groupe" ? "groupes" : "apercu"}`}>{libelleAlerte[a.type]} <span>{posts.find(p => p.id === a.promotion_id)?.titre}</span></Link></li>)}</ul>
    </section>}
    <div className={styles.grille}>
      <section className={styles.carte} aria-labelledby="titre-calendrier">
        <div className={styles.entete}><h2 id="titre-calendrier"><CalendarDays size={20} aria-hidden /> Prochaines promotions</h2><PreparerCalendrier /></div>
        <p className={styles.muet}>{joursPromotions[r.jour_1 - 1]} à {r.heure_1.slice(0, 5)} et {joursPromotions[r.jour_2 - 1].toLowerCase()} à {r.heure_2.slice(0, 5)}, heure de Paris.</p>
        {calendrier.length ? liste(calendrier) : <p>Aucun créneau préparé. Préparez le calendrier pour obtenir un aperçu.</p>}
        <details><summary>Journal et publications existantes</summary>
          <p className={styles.muet}>{reglages.articles.jours_semaine.map(j => joursPromotions[j - 1]).join(" et ")} à {reglages.articles.heure_paris} h, heure de Paris.</p>
          {(journal.data ?? []).length ? <ul className={styles.liste}>{(journal.data ?? []).map(a => <li key={a.id}><Link href={`/admin/publications/${a.id}`}><strong>{a.titre}</strong><small>{date(a.facebook_publie_le || a.programmee_pour)}</small></Link></li>)}</ul> : <p>Aucun article avec une date de diffusion à afficher.</p>}
        </details>
        <details><summary>Historique promotionnel ({autres.length})</summary>{autres.length ? liste(autres) : <p>Les résultats des envois apparaîtront ici.</p>}</details>
      </section>
      <section id="apercu" className={styles.carte} aria-labelledby="titre-apercu">
        <h2 id="titre-apercu">Aperçu de la publication</h2>
        {selection ? <>
          <div className={styles.entete}><h3>{selection.titre}</h3><span className={styles.etiquette}>{STATUTS[selection.statut]}</span></div>
          <p className={styles.muet}>{date(selection.programmee_le)} · {NOMS_GABARITS[selection.gabarit]}</p>
          {selection.erreur && <p role="status" className={base.notice}>{selection.erreur}</p>}
          <div className={styles.preview}>
            <Image unoptimized src={`${PAGE}/visuel/${selection.id}?v=${selection.revision}`} alt={`Visuel Facebook prévu. ${selection.titre}`} width={1080} height={1350} />
            <p className={styles.texte}>{texteAvecLien(selection.texte, selection.id, "page")}</p>
          </div>
          <div className={styles.chiffres}>
            <span>Inscriptions Page <strong>{inscriptions ? inscriptions.get(selection.id)?.page ?? 0 : "—"}</strong></span>
            <span>Inscriptions groupes <strong>{inscriptions ? inscriptions.get(selection.id)?.groupe ?? 0 : "—"}</strong></span>
            <span>Interactions Meta <strong>{selection.interactions ?? "—"}</strong></span>
          </div>
          {selection.publiee_le && <p className={styles.muet}>Publication enregistrée le {date(selection.publiee_le)}.</p>}
          {selection.dernier_essai_le && <p className={styles.muet}>Dernière simulation le {date(selection.dernier_essai_le)}.</p>}
          {edit && <>
            <div className={styles.boutons}>
              <ActionPromotion p={selection} operation="simuler" label="Simuler maintenant" />
              <ActionPromotion p={selection} operation="valider" label="Valider les textes et le visuel" />
            </div>
            {enLigne && r.direct && r.actif && <details><summary>Publication réelle immédiate</summary><ActionPromotion p={selection} operation="publier" label="Publier sur Facebook" confirme /></details>}
            <details><summary>Modifier les textes ou régénérer le visuel</summary><TexteEtVisuel p={selection} gratuit={capacitesPromotions().gratuit} /></details>
          </>}
          {["a_verifier", "en_cours"].includes(selection.statut) && <ActionPromotion p={selection} operation="rapprocher" label="Rechercher la publication sur Facebook" />}
        </> : <p>Choisissez une publication dans le calendrier pour retrouver son texte et son visuel.</p>}
      </section>
    </div>
    <section id="groupes" className={styles.carte} aria-labelledby="titre-groupes">
      <h2 id="titre-groupes">Bibliothèque pour les groupes Facebook</h2>
      {groupes.length > 0 && <details><summary>Parcourir les variantes ({groupes.length})</summary><ul className={styles.liste}>{groupes.map(p => <li key={p.id}><Link href={`${PAGE}?publication=${p.id}#groupes`}>{p.titre}<small>{date(p.programmee_le)}</small></Link></li>)}</ul></details>}
      {selection && selection.gratuit === capacitesPromotions().gratuit && !["annulee", "a_verifier", "en_cours"].includes(selection.statut)
        ? <><h3>{selection.titre}</h3><PartageGroupe p={selection} /></> : <p>Choisissez une version de promotion prête à partager.</p>}
    </section>
    <section className={styles.carte} aria-labelledby="titre-reglages"><h2 id="titre-reglages">Réglages promotionnels</h2><Reglages r={r} reserve={reglages.articles.jours_semaine} production={enLigne} /></section>
  </main>;
}
