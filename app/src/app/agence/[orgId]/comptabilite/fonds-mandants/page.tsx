import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import {
  identiteMandant, journalFonds, montantFonds, TITULAIRES_FONDS, TYPES_FONDS, type CompteFonds, type PointageFonds,
} from "@/lib/fonds-mandants";
import { aujourdhuiParis, formaterDate, moisEnFrancais } from "@/lib/ged";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { lireMandatsFonds, lireMouvementsFonds } from "@/lib/lecture-fonds-mandants";
import { MARQUE } from "@/lib/marque";
import { baseEspace } from "@/lib/racine-espace";
import { MOIS_BANCAIRE, moisPrecedent, moisSuivant } from "@/lib/rapprochement-bancaire";
import { ControleDuReleve } from "../rapprochement/controle-du-releve";
import { FormulaireCompte, FormulaireMouvement } from "./formulaires";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: `Fonds mandants — ${MARQUE.nom}` };
const champ = "min-h-11 rounded-lg border border-input bg-background px-3";
const montant = (centimes: number) => nombreAffiche(centimes / 100, { style: "currency", currency: "EUR" });

export default async function PageFondsMandants({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ compte?: string; mois?: string }>;
}) {
  const { orgId } = await params;
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (estProprietaire || traverseeLectureSeule || role !== "admin_agence") notFound();
  const base = `${baseEspace(orgId, estProprietaire)}/comptabilite`;
  const adresse = `${base}/fonds-mandants`;
  const recherche = await searchParams;
  const [liste, anciens] = await Promise.all([
    lireToutesLesPages<CompteFonds>((a, b) => supabase.from("comptes_fonds_mandants")
      .select("id,libelle,debut_suivi", { count: "exact" })
      .eq("organization_id", orgId).order("libelle").order("id").range(a, b), c => c.id),
    supabase.from("mouvements_mandants").select("id", { count: "exact", head: true })
      .eq("organization_id", orgId).is("compte_fonds_id", null),
  ]);
  const comptes = liste.lignes ?? [];
  const compte = recherche.compte ? comptes.find(c => c.id === recherche.compte) : comptes[0];
  const aujourdhui = aujourdhuiParis();
  const moisCourant = aujourdhui.slice(0, 7) + "-01";
  const dernier = moisPrecedent(aujourdhui);
  const parDefaut = compte && compte.debut_suivi > dernier ? compte.debut_suivi : dernier;
  const moisSaisi = typeof recherche.mois === "string" ? `${recherche.mois}-01` : parDefaut;
  const moisValide = Boolean(compte && MOIS_BANCAIRE.test(moisSaisi) && moisSaisi >= compte.debut_suivi && moisSaisi <= moisCourant);
  const mois = moisValide ? moisSaisi : parDefaut;
  const [lecture, mandats, controles] = compte && moisValide ? await Promise.all([
    lireMouvementsFonds(supabase, orgId, compte.id, moisSuivant(mois)),
    lireMandatsFonds(supabase, orgId),
    supabase.rpc("pointages_fonds_mandants", { p_org: orgId, p_compte: compte.id, p_annee: Number(mois.slice(0, 4)) }),
  ]) : [null, null, null];
  const noms = new Map((mandats?.lignes ?? []).map(m => [m.id, identiteMandant(m)]));
  const pointage = ((controles?.data ?? []) as PointageFonds[]).find(p => p.mois === mois);
  const journal = lecture?.lignes && mandats?.lignes && !controles?.error ? journalFonds(lecture.lignes, mois) : null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7">
      <header>
        {/* Audit visuel du 15/12/2026 : le retour disait « Finances », une entrée qui n'existe qu'au menu du propriétaire
            (cette page est réservée au responsable d'agence). Il reprend le titre de la page qu'il rouvre. */}
        <Link className="lien-discret inline-flex min-h-11 items-center" href={base}>← Écritures et rapports de gestion</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Fonds mandants</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Suivez les sommes détenues pour vos mandats et rapprochez chaque compte de son relevé.</p>
      </header>
      {liste.echec || anciens.error ? <p className="err" role="alert">Impossible de vérifier les comptes présents. Rechargez la page.</p> : <>
        <FormulaireCompte key={compte?.id ?? "initial"} orgId={orgId} mois={dernier} />
        {Boolean(anciens.count) && <p className="loc-carte text-sm">Le livre comporte {anciens.count} mouvements historiques sans compte bancaire associé. Reprenez uniquement les soldes vérifiés dans le détail d’ouverture.</p>}
        {comptes.length > 0 && <form className="loc-carte flex flex-wrap items-end gap-3" method="get" action={adresse}>
          <label className="grid min-w-0 gap-1 text-sm">Compte de fonds mandants
            <select className={champ + " min-w-0 max-w-full"} name="compte" defaultValue={compte?.id}>
              {comptes.map(c => <option key={c.id} value={c.id}>{c.libelle}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Mois du journal
            <input className={champ} type="month" name="mois" defaultValue={mois.slice(0, 7)} max={moisCourant.slice(0, 7)} required />
          </label>
          <button type="submit" className="btn-secondaire min-h-11">Afficher le journal</button>
        </form>}
        {!comptes.length ? <p className="loc-carte text-sm">Ajoutez le compte bancaire dédié où les fonds de vos mandants sont conservés.</p>
          : !moisValide ? <p className="err" role="alert">Choisissez un compte et un mois compris dans sa période de suivi.</p>
          : !compte || !journal || !mandats?.lignes ? <p className="err" role="alert">Le journal n’a pas pu être lu intégralement. Rechargez la page.</p>
          : <>
            <section className="loc-carte space-y-3">
              <h2 className="text-lg font-semibold">{compte.libelle} · {moisEnFrancais(mois)}</h2>
              <dl className="grid gap-3 sm:grid-cols-3">
                <div><dt className="text-sm">Solde d’ouverture</dt><dd className="font-semibold">{montant(journal.ouverture)}</dd></div>
                <div><dt className="text-sm">Solde d’après le journal</dt><dd className="font-semibold">{montant(journal.solde)}</dd></div>
                <div><dt className="text-sm">Estimation haute du pic du compte</dt><dd className="font-semibold">{montant(journal.pic)}</dd></div>
              </dl>
              <p className="text-sm text-muted-foreground">Pour le pic, les recettes d’une journée sont comptées avant ses décaissements. Ce montant concerne le compte affiché.</p>
              <a className="lien-discret inline-flex min-h-11 items-center" href={`${adresse}/export?compte=${compte.id}&mois=${mois.slice(0, 7)}`}>Télécharger le journal CSV</a>
            </section>
            {mandats.lignes.length
              ? <FormulaireMouvement key={`${compte.id}/${mois}`} orgId={orgId} compte={compte.id} debut={compte.debut_suivi} jour={mois} mandats={mandats.lignes} />
              : <p className="loc-carte text-sm">Un mandat signé est nécessaire pour enregistrer des fonds.</p>}
            <section className="loc-carte space-y-3">
              <h2 className="text-lg font-semibold">Soldes par mandat et titulaire</h2>
              {!journal.titulaires.length ? <p className="text-sm">Aucun solde ventilé.</p> : <ul className="divide-y">
                {journal.titulaires.map(t => <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={`${t.mandat}/${t.titulaire}`}>
                  <span>{noms.get(t.mandat) ?? "Mandant"} · {t.mandat.slice(0, 8)} · {TITULAIRES_FONDS[t.titulaire]}</span>
                  <span className={t.solde < 0 ? "font-semibold text-destructive" : "font-semibold"}>{montant(t.solde)}{t.solde < 0 ? " · à vérifier" : ""}</span>
                </li>)}
              </ul>}
            </section>
            <section className="loc-carte space-y-3">
              <h2 className="text-lg font-semibold">Mouvements du mois</h2>
              {!journal.journal.length ? <p className="text-sm">Aucun mouvement enregistré.</p> : <ul className="divide-y">
                {journal.journal.map(m => {
                  const corrige = journal.annulations.has(m.id);
                  return <li className="space-y-2 py-3" key={m.id}>
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold">{TYPES_FONDS[m.type]} · {formaterDate(m.date_mouvement)}</span>
                      <span>{montant(montantFonds(m))}</span>
                    </div>
                    <p className="break-words text-sm text-muted-foreground">{noms.get(m.mandat_id) ?? "Mandant"} · {m.mandat_id.slice(0, 8)} · {TITULAIRES_FONDS[m.appartient_a]} · {m.piece}</p>
                    {m.type === "honoraires" && <p className="text-sm">TVA incluse {montant(Math.round(Number(m.tva) * 100))}</p>}
                    {m.annule_mouvement ? <p className="text-sm">Contre-écriture</p> : corrige ? <p className="text-sm">Corrigé</p>
                      : <FormulaireMouvement orgId={orgId} compte={compte.id} debut={compte.debut_suivi} jour={mois} mandats={[]} annule={m.id} />}
                  </li>;
                })}
              </ul>}
            </section>
            <section className="loc-carte space-y-2">
              <h2 className="text-lg font-semibold">Contrôle du relevé bancaire</h2>
              <p role="status" className="text-sm">{pointage
                ? pointage.a_revoir ? "À refaire. Le journal a changé depuis le dernier contrôle." : `Contrôle enregistré · version ${pointage.version}`
                : "Aucun contrôle enregistré pour ce mois."}</p>
              <p className="text-sm text-muted-foreground">{mois >= moisCourant ? "Le contrôle est disponible une fois le mois terminé." : "Les soldes du relevé et le total de chaque opération doivent correspondre au journal."}</p>
            </section>
            {mois < moisCourant && <ControleDuReleve key={`${compte.id}/${mois}/${pointage?.version ?? 0}`}
              orgId={orgId} compteFonds={compte.id} mois={mois} version={pointage?.version ?? 0} ecritures={journal.aRapprocher} />}
          </>}
      </>}
    </main>
  );
}
