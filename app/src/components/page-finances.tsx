import { InfoContextuelle } from "@/components/info-contextuelle";
import { ventilerParTitulaire } from "@/lib/entites-patrimoine";
import { deElide } from "@/lib/elision";
import Link from "next/link";
import { Banknote, ArrowLeftRight, FileCheck2, Plus } from "lucide-react";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, eur, formaterDate, moisEnFrancais } from "@/lib/ged";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { QuittancementMois } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { marquerPlansApurement, marquerRetards } from "@/lib/quittancement-du-mois";
import { RecapitulatifFiscal } from "@/components/recapitulatif-fiscal";
import { lireLivreFinances, resumerLivre, type EcritureFinances } from "@/lib/finances";
import { NavigationFinances, FiltresFinances, OutilsComptables } from "@/components/navigation-finances";
import { baseEspace } from "@/lib/racine-espace";
import { lireLoyersAnnee, lireNomsDesLocataires, lireSelectionLoyers, lireSuiviMensuelLoyers } from "@/lib/suivi-mensuel-loyers";
import { construireGrille } from "@/lib/loyers-annee";
import { ChiffresFinances } from "@/components/finances/chiffres";
import { GrilleLoyers } from "@/components/finances/grille-loyers";
import styles from "@/components/finances/finances.module.css";
import { MontantsDuLoyer } from "@/components/montants-loyer";
import { LienDecompteDepart } from "@/components/lien-decompte-depart";
import { marquerDecomptesDepart } from "@/lib/decomptes-depart";
import { ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { ImpayesFinances } from "@/components/impayes-finances";
import { impayesDeLaSelection, lireImpayesProprietaire } from "@/lib/impayes-proprietaire";

export async function PageFinances({ orgId, recherche }: {
  orgId: string; recherche: Record<string, string | string[] | undefined>;
}) {
  const { supabase, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  const actuel = aujourdhuiParis();
  const selection = lireSelectionLoyers(recherche, actuel);
  const { annee, anneeCourante, numeroMois, mois, bien, entiteId } = selection;
  const [{ patrimoine, entite, biens, lots, perimetre, erreurPerimetre, lignes, incertaines, totaux }, livre, lectureImpayes, loyersAnnee, noms] = await Promise.all([
    lireSuiviMensuelLoyers(supabase, orgId, selection), lireLivreFinances(supabase, orgId), lireImpayesProprietaire(supabase, orgId, actuel),
    lireLoyersAnnee(supabase, orgId, annee, actuel), lireNomsDesLocataires(supabase, orgId),
  ]);
  const base = baseEspace(orgId, true);
  const parametres = (a = annee, m = numeroMois) => new URLSearchParams({ annee: String(a), mois: String(m), ...(bien ? { bien } : {}), ...(entiteId ? { entite: entiteId } : {}) });
  const href = (a: number, m = numeroMois, anchor = "") => `${base}/loyers?${parametres(a,m)}${anchor}`;
  // Pour un premier bail, l’appel peut encore manquer. Rejoindre son échéancier
  // depuis ce même écran, sans créer de revenu et sans ouvrir un autre patrimoine.
  const premierBail = totaux && !lignes.length && !bien && !entiteId && mois === actuel.slice(0,7)
    ? await supabase.from("baux").select("id").eq("organization_id",orgId).eq("etat","actif").limit(2) : null;
  // Phase 3, lot 44 (reprise, C65) : le tableau du mois en cours invitait à « Relancer sur le bail » un terme impayé sous
  // plan d'apurement en cours (relances suspendues) : ses termes non couverts portent l'état du plan de leur bail.
  const lignesDuMois = mois === actuel.slice(0, 7) && totaux
    ? await marquerRetards(supabase, await marquerPlansApurement(supabase, orgId, lignes)) : lignes;
  const lignesDocumentees = await marquerDecomptesDepart(supabase, orgId, lignesDuMois);
  // Une dépense commune d’un bâtiment mixte peut devoir être vérifiée. La
  // ventilation contrôle ensuite la détention de TOUS ses lots à la date de l’écriture.
  const biensDuLivre = entite
    ? new Set((lots ?? []).filter(lot => perimetre?.has(lot.id)).map(lot => lot.bien_id))
    : new Set(bien ? [bien] : []);
  const livreDuPerimetre = resumerLivre(livre.lignes, annee, perimetre, biensDuLivre);
  const groupes = !livre.error && !erreurPerimetre && (entiteId || patrimoine.entites.length > 1) && (lots?.length ?? 0) < 1000
    ? ventilerParTitulaire(livreDuPerimetre.lignes, patrimoine.periodes, lots ?? []) : null;
  const titulaire = groupes?.get(entiteId);
  const aRattacher = entite ? groupes?.get(null) : undefined;
  const resume = entiteId ? { lignes: titulaire?.ecritures ?? [], recettes: (titulaire?.recettes ?? 0)/100, depenses: (titulaire?.depenses ?? 0)/100 } : livreDuPerimetre;
  const ventilation = !entiteId && !bien ? groupes : null;
  const bouton = buttonVariants({ variant: "outline", size: "sm" });
  const dossierAnnuel = `${base}/comptabilite/fiscal/dossier-2044${recherche.annee === undefined ? "" : `?annee=${annee}`}`;
  const lotsDuBien = bien ? new Set((lots ?? []).filter(l => l.bien_id === bien).map(l => l.id)) : null;
  // Maquette validée le 30/12/2026 : « Ajouter une dépense » est le geste principal de l'en-tête. Les loyers en retard se
  // lisent juste dessous, dans « Encore dû par vos locataires », qui mène à la liste des impayés (audit de Codex du 15/12).
  const enRetard = lectureImpayes.erreur || erreurPerimetre ? []
    : impayesDeLaSelection(lectureImpayes.impayes, { lots: lotsDuBien, entite: entite ?? null }).impayes;
  const nomDuBien = new Map((biens ?? []).map(b => [b.id, b.nom]));
  const grille = construireGrille(loyersAnnee, annee, { lots: perimetre, entiteId, periodes: patrimoine.periodes, impayes: enRetard, noms,
    bienDuLot: new Map((lots ?? []).flatMap(l => { const nom = nomDuBien.get(l.bien_id); return nom ? [[l.id, nom] as const] : []; })) });
  const duMois = resume.lignes.filter(e => e.date_imputation.startsWith(mois));
  const somme = (sens: string) => duMois.filter(e => e.sens === sens).reduce((n, e) => n + Math.round(Number(e.montant) * 100), 0) / 100;
  const nomMois = moisEnFrancais(mois).replace(/ \d{4}$/, "");
  const espaceVide = !livre.error && totaux && !biens?.length && !lots?.length && !livre.lignes.length && !lignes.length;
  const annees = [...new Set([annee, ...Array.from({ length: 12 }, (_, i) => anneeCourante + 1 - i)])].sort((a, b) => b - a);
  const filtres = <FiltresFinances key={`${annee}:${bien}:${numeroMois}:${entiteId}`} action={`${base}/loyers`}>
    {entiteId && <input type="hidden" name="entite" value={entiteId} />}<input type="hidden" name="mois" value={numeroMois} />
    <select aria-label="Bien" name="bien" defaultValue={bien}><option value="">Tous les biens</option>{(biens ?? []).map(b => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>
    <select aria-label="Année" name="annee" defaultValue={annee}>{annees.map(a => <option key={a} value={a}>{a}</option>)}</select>
    <noscript><button type="submit">Afficher</button></noscript>
  </FiltresFinances>;
  const versPatrimoine = (id: string) => `${base}/loyers?${new URLSearchParams({ annee: String(annee), mois: String(numeroMois), ...(id ? { entite: id } : {}) })}`;
  return <main className="texte-lisible mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-7">
    <div className="entete-page gap-3">
      <div>
        <TitreEcran rubrique="finances">Finances</TitreEcran>
        <p>{moisEnFrancais(mois).replace(/^./, c => c.toUpperCase())}</p>
        {(patrimoine.entites.length > 1 || entiteId) && <nav className={styles.selection} aria-label="Choisir un patrimoine">
          <Link href={versPatrimoine("")} className="patrimoine-pastille" aria-current={entiteId ? undefined : "true"}>Tout le patrimoine</Link>
          {patrimoine.entites.map(e => <Link key={e.id} href={versPatrimoine(e.id)} className="patrimoine-pastille" aria-current={e.id === entiteId ? "true" : undefined}>{e.nom}</Link>)}
          {entiteId && !entite && <span className="patrimoine-pastille" aria-current="true">Sélection indisponible pour {annee}</span>}
        </nav>}
      </div>
      <div className="flex flex-wrap gap-2">
        {!traverseeLectureSeule && <Link className={`${bouton} min-h-11`} href={dossierAnnuel}>Mon dossier annuel</Link>}
        <Link className={`${buttonVariants()} min-h-11`} href={`${base}/comptabilite?vue=saisie`}><Plus size={18} aria-hidden="true" />Ajouter une dépense</Link>
      </div>
    </div>
    {!erreurPerimetre && !espaceVide && <ChiffresFinances key={`${mois}:${bien}:${entiteId}`} nomMois={nomMois} annee={annee}
      mois={livre.error ? null : { recettes: somme("recette"), depenses: somme("depense") }} total={livre.error ? null : { recettes: resume.recettes, depenses: resume.depenses }}
      du={lectureImpayes.erreur ? null : { montant: enRetard.reduce((n, i) => n + Math.round(i.reste * 100), 0) / 100, baux: enRetard.length }} />}
    {entite && <p className="text-sm text-muted-foreground">Loyers attribuables à {entite.nom} à leur échéance. Le bilan présente seulement les opérations attribuables à ce patrimoine à leur date d’enregistrement.</p>}
    {perimetre && !livre.error && livre.lignes.some(e => e.date_imputation.startsWith(annee+"-") && e.categorie==="Taxe foncière" && !e.lot_id && !e.bien_id) && <p role="status" className="text-sm">Une taxe foncière du patrimoine reste à rattacher à un bien. Vérifiez le journal complet avant d’utiliser ce total.</p>}
    {erreurPerimetre ? <>{filtres}<p className="err" role="alert">{entiteId && !entite && !patrimoine.erreur ? "Ce patrimoine n’est pas disponible pour cette année. Choisissez une autre année ou « Tout mon patrimoine »." : "Impossible de lire le bien sélectionné. Rechargez la page ou choisissez un autre bien."}</p></> : <>
    <NavigationFinances outils={espaceVide ? null : filtres}
      vide={espaceVide ? <section className="carte-rubrique p-6 sm:p-8" aria-labelledby="titre-finances-neuves">
        <h2 id="titre-finances-neuves" className="font-heading text-2xl">Vos finances commencent avec votre premier bien</h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">Vos loyers apparaîtront ici dès votre première location. Vous pourrez suivre vos dépenses et retrouver le bilan de chaque année.</p>
        <Link href={`${base}/parc/nouveau`} className={`${buttonVariants()} mt-5 min-h-11`}>Ajouter un bien</Link>
      </section> : undefined}
      loyers={<div className="space-y-4">
    <div className="carte-rubrique p-4 sm:p-5"><GrilleLoyers base={base} annee={annee} lignes={grille} illisibles={loyersAnnee.flatMap((l, i) => l ? [] : [i])}
      quittances={!traverseeLectureSeule && mois === actuel.slice(0, 7) && lignes.length > 0 ? `Envoyer les quittances ${deElide(nomMois)}` : null} /></div>
    {/* P-13 (audit des écrans du 05/12) : « qui me doit quoi, depuis quand ». Un patrimoine choisi : chaque échéance revient
        au détenteur du lot à sa date (contre-vérification de Codex). Replié (30/12) : la grille dit déjà qui doit combien ;
        un lien vers #impayes l'ouvre. */}
    {/* Audit palier 1, P2-05 : partir du relevé exporté par la banque plutôt que confirmer les loyers un par un. Hors des
        cartes repliées (30/12) : le geste resterait caché. */}
    <p><Link className={`${bouton} min-h-11`} href={`${base}/loyers/pointage`} data-lien-pointage>Pointer mes loyers avec un relevé de banque</Link></p>
    <details className={styles.repli} open={lectureImpayes.erreur || undefined}><summary>Détail des impayés<span>{lectureImpayes.erreur ? "lecture impossible" : enRetard.length ? `${enRetard.length} locataire${enRetard.length > 1 ? "s" : ""}` : "aucun retard"}</span></summary><div>
      <ImpayesFinances lecture={lectureImpayes} base={base} aujourdHui={actuel} entite={entite ?? null} lots={lotsDuBien} />
    </div></details>
    <details className={styles.repli} open={recherche.detail === "1" || recherche.mois !== undefined || Boolean(entiteId || bien) || lignes.length === 0 || !totaux || undefined}><summary>Loyers et charges {deElide(moisEnFrancais(mois))}<span>quittances, exports</span></summary><div>
    <section id="loyers" aria-labelledby="titre-loyers" data-ton="bleu" className="carte-rubrique p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="titre-loyers" className="titre-rubrique text-lg font-semibold"><Banknote size={22} aria-hidden="true" />Loyers et charges du mois</h2><span className="text-sm text-muted-foreground">Échéances {deElide(moisEnFrancais(mois))}</span></div>
      {!totaux ? <p role="alert" className="err">Impossible de lire les loyers de cette période.</p> : <>
        <MontantsDuLoyer montants={totaux} hrefDecompte={`${base}/loyers?${parametres()}&detail=1#detail-total-loyers`} />
        <div className="flex flex-wrap items-center gap-x-1">
          <p className="text-sm text-muted-foreground">Reçu sur ces échéances, hors avances.</p>
          <InfoContextuelle libelle="Comprendre les montants des loyers">
            Seuls les versements rattachés à ces échéances sont comptés ici. Les crédits non imputés et les dépenses restent à part.
          </InfoContextuelle>
        </div>
        {lignes.length > 0 && <details id="detail-total-loyers" open={recherche.detail === "1" || undefined} className="scroll-mt-28 rounded-lg border border-border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-medium">D’où vient ce total ?</summary>
          <ul className="mt-2 divide-y divide-border">
            {lignesDocumentees.map(l => {
              const montants = ventilerLoyersMensuels([l]);
              return montants && <li key={l.appel_id} className="space-y-2 py-3">
                <p className="font-medium">{l.lot_nom} · {l.locataire ?? "Locataire non renseigné"}</p>
                <MontantsDuLoyer montants={montants} hrefDecompte={l.decompte_document_id ? undefined : `${base}/baux/${l.bail_id}#restitution`} />
                <div className="flex flex-wrap gap-x-4 text-sm">
                  <LienDecompteDepart base={base} documentId={l.decompte_document_id} />
                  <Link className="inline-flex min-h-11 items-center underline" href={`${base}/baux/${l.bail_id}#versements-loyers`}>Consulter les règlements du bail</Link>
                  {l.quittance_id && <Link className="inline-flex min-h-11 items-center underline" href={`/quittance/${l.quittance_id}`}>{l.est_quittance ? "Quittance" : "Reçu partiel"}</Link>}
                </div>
              </li>;
            })}
          </ul>
        </details>}
        {!traverseeLectureSeule && <nav className="flex flex-wrap gap-2" aria-label="Exports du suivi des loyers">
          {(["pdf", "csv"] as const).map(format => <a key={format} className={`${bouton} min-h-11`} href={`${base}/loyers/export?${parametres()}&format=${format}`}>Exporter en {format.toUpperCase()}</a>)}
        </nav>}
        {incertaines.length > 0 && <div className="rounded-lg border p-3" role="status">
          <p className="font-medium">Loyers à rattacher</p>
          <p className="text-sm">Vérifiez la détention de ces lots pour la période, c’est-à-dire qui en était propriétaire à cette date. Ces sommes sont exclues du total de {entite?.nom}.</p>
          <ul>{incertaines.map(l => <li key={l.appel_id}>{l.lot_nom} · {eur(Number(l.montant_du))} demandé</li>)}</ul>
        </div>}
        {lignes.length ? <details className="rounded-lg border border-border p-3"><summary className="min-h-11 cursor-pointer content-center text-sm font-medium">Voir {lignes.length === 1 ? "le loyer" : `les ${lignes.length} loyers`} {deElide(moisEnFrancais(mois))}</summary>{mois === actuel.slice(0, 7) ? <Card size="sm" id="loyers-du-mois" className="mt-3 scroll-mt-24"><QuittancementMois orgId={orgId} mois={mois} moisLabel={moisEnFrancais(mois)} lignes={lignesDocumentees} proprietaire envoiGroupe={!bien && !entiteId} /></Card> : <ul className="mt-3 divide-y divide-border">{lignes.map(l => <li key={l.appel_id}><Link className="flex flex-wrap justify-between gap-2 py-3 text-sm" href={`${base}/baux/${l.bail_id}#loyers`}><span>{l.locataire ?? "Locataire non renseigné"} · {l.lot_nom}</span><span>Voir cette échéance →</span></Link></li>)}</ul>}</details> : <p className="text-sm text-muted-foreground">Aucun loyer demandé sur cette période.{premierBail?.data?.length === 1 && <> <Link className="underline" href={`${base}/baux/${premierBail.data[0].id}#loyers`}>Vérifier l’échéancier du bail</Link></>}</p>}
      </>}
      <details><summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">Historique des loyers <span aria-hidden>⌄</span></summary><nav aria-label="Mois des loyers" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({length:12},(_,i) => <Link key={i} href={href(annee,i+1,"#loyers")} aria-current={i+1 === numeroMois ? "date" : undefined} className={`flex min-h-11 items-center rounded-lg px-3 text-sm ${i+1 === numeroMois ? "bg-primary text-primary-foreground" : "bg-muted hover:underline"}`}>{moisEnFrancais(`${annee}-${String(i+1).padStart(2,"0")}`)}</Link>)}</nav></details>
    </section>
    </div></details>
</div>}
      depenses={
    <section id="depenses" aria-labelledby="titre-depenses" data-ton="vert" className="carte-rubrique space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="titre-depenses" className="titre-rubrique text-lg font-semibold"><ArrowLeftRight size={22} aria-hidden="true" />Dépenses</h2><span className="text-sm text-muted-foreground">Année {annee}</span></div>
      {livre.error ? <p role="alert" className="err">Impossible de lire les dépenses. Aucun total ne peut être affiché.</p> : <>
        <dl><dt className="text-sm text-muted-foreground">Dépenses enregistrées</dt><dd className="montant mt-1 text-3xl font-semibold">{eur(resume.depenses)}</dd></dl>
        <p className="text-sm text-muted-foreground">Une dépense enregistrée n’est pas nécessairement réglée.</p>
        {aRattacher && <p role="status" className="rounded-lg border p-3 text-sm">{eur(aRattacher.depenses / 100)} de dépenses restent à rattacher et sont exclues de ce total. <a href="#operations" className="underline">Vérifier dans le bilan de l’année</a>.</p>}
        {resume.lignes.some(e => e.sens === "depense") ? <ListeOperations lignes={resume.lignes.filter(e => e.sens === "depense")} /> : <div className="vide-guide"><p className="titre">Aucune dépense pour cette sélection</p><p className="explication">Ajoutez une dépense avec son justificatif, ou choisissez une autre année ou un autre bien.</p></div>}
      </>}
    </section>
}
      bilan={
    <section id="operations" aria-labelledby="titre-operations" data-ton="vert" className="carte-rubrique p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="titre-operations" className="titre-rubrique text-lg font-semibold"><ArrowLeftRight size={22} aria-hidden="true" />Bilan de l’année</h2><span className="text-sm text-muted-foreground">Année {annee}</span></div>
      {livre.error ? <p className="err" role="alert">Impossible de lire le livre. Les totaux ne sont pas affichés.</p> : <>
        <Chiffres valeurs={[["Recettes",resume.recettes],["Dépenses",resume.depenses],["Recettes − dépenses",resume.recettes-resume.depenses]]} />
        <div className="flex flex-wrap items-center gap-x-1">
          <p className="text-sm text-muted-foreground">Ce bilan ne calcule pas votre impôt.</p>
          <InfoContextuelle libelle="Quelles opérations figurent dans le bilan ?">
            Le bilan présente les opérations de l’année sélectionnée, hors dépôts de garantie et annulations.
          </InfoContextuelle>
        </div>
        {aRattacher && <section aria-labelledby="titre-a-rattacher" className="space-y-2 rounded-lg border border-border p-3">
          <h3 id="titre-a-rattacher" className="font-semibold">{aRattacher.ecritures.length} opération{aRattacher.ecritures.length > 1 ? "s" : ""} à rattacher</h3>
          <p className="text-sm text-muted-foreground">Le titulaire de ces opérations reste à vérifier à leur date comptable. Leurs montants sont exclus des totaux de {entite?.nom}.</p>
          <Chiffres valeurs={[["Recettes à rattacher", aRattacher.recettes / 100], ["Dépenses à rattacher", aRattacher.depenses / 100], ["Solde à rattacher", (aRattacher.recettes - aRattacher.depenses) / 100]]} />
          <details><summary className="min-h-11 cursor-pointer content-center text-sm font-medium">Voir les opérations à rattacher</summary>
            <ListeOperations lignes={aRattacher.ecritures} />
          </details>
        </section>}
        {ventilation && ventilation.size > 0 && <details className="rounded-lg border border-border p-3">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Détail par propriétaire et SCI</summary>
          <p className="mt-2 text-sm text-muted-foreground">Chaque opération figure une seule fois, selon la détention (le propriétaire du lot) à sa date comptable. Les opérations partagées ou sans rattachement certain restent à vérifier.</p>
          {[...ventilation].map(([id, groupe]) => <details key={id ?? "sans-titulaire"} className="border-b py-3 last:border-0">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">{patrimoine.entites.find(e => e.id === id)?.nom ?? "Rattachement à vérifier"} · {groupe.ecritures.length} opération{groupe.ecritures.length > 1 ? "s" : ""}</summary>
            <Chiffres valeurs={[["Recettes",groupe.recettes/100],["Dépenses",groupe.depenses/100],["Solde",(groupe.recettes-groupe.depenses)/100]]}/>
            <ListeOperations lignes={groupe.ecritures} />
          </details>)}
        </details>}
        {resume.lignes.length ? <ul className="divide-y divide-border">{resume.lignes.slice(0,3).map(e => <li key={e.id} className="flex items-start justify-between gap-3 py-2 text-sm"><div className="min-w-0"><p className="break-words">{e.libelle || e.categorie.replaceAll("_", " ")}</p><p className="text-xs text-muted-foreground">{formaterDate(e.date_imputation)}</p></div><span className="shrink-0 montant">{e.sens === "recette" ? "+" : "−"}{eur(Number(e.montant))}</span></li>)}</ul> : !aRattacher && <p className="text-sm text-muted-foreground">Aucune opération pour {annee}.</p>}
      </>}
      <details><summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">Historique des opérations <span aria-hidden>⌄</span></summary><div className="mt-3 space-y-3">{!livre.error && <ul className="max-h-72 overflow-y-auto divide-y divide-border">{resume.lignes.map(e => <li className="flex justify-between gap-3 py-2 text-sm" key={e.id}><span>{formaterDate(e.date_imputation)} · {e.libelle || e.categorie.replaceAll("_", " ")}</span><span className="shrink-0 montant">{e.sens === "recette" ? "+" : "−"}{eur(Number(e.montant))}</span></li>)}</ul>}</div></details>
    </section>
}
    />
    <OutilsComptables>
      <p className="mt-2 text-sm text-muted-foreground">Les outils avancés conservent toutes leurs fonctions. Le livre complet porte sur tout cet espace, sans les filtres ci-dessus.</p>
      <nav aria-label="Outils comptables" className="my-4 flex flex-wrap gap-2">
        <Link className={bouton} href={`${base}/comptabilite`}>Livre complet et exports</Link>
        <Link className={bouton} href={`${base}/comptabilite?vue=saisie`}>Saisir une écriture</Link>
        <Link className={bouton} href={`${base}/comptabilite?vue=cloture`}>Clôturer un mois</Link>
        <Link className={bouton} href={`${base}/comptabilite/reprise`}>Reprise des comptes</Link>
        <Link className={bouton} href={`${base}/comptabilite/lmnp`}>Meublé au réel (LMNP)</Link>
        <Link className={bouton} href={`${base}/renovation`}>Rénovation et aides</Link>
      </nav>
    <section id="declaration" aria-labelledby="titre-declaration" data-ton="or" className="carte-rubrique p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="titre-declaration" className="titre-rubrique text-lg font-semibold"><FileCheck2 size={22} aria-hidden="true" />Déclaration fiscale</h2><span className="text-sm text-muted-foreground">Revenus {annee}</span></div>
      <RecapitulatifFiscal params={Promise.resolve({orgId})} searchParams={Promise.resolve({annee:String(annee),bien: bien || undefined, entite:entiteId || undefined})} compact />
      <details><summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium">Récapitulatifs précédents <span aria-hidden>⌄</span></summary><div className="mt-3"><p className="text-xs text-muted-foreground">Récapitulatifs des années précédentes, calculés depuis votre livre.</p><nav aria-label="Années fiscales précédentes" className="mt-2 flex flex-wrap gap-2">{Array.from({length:3},(_,i) => annee-i-1).filter(a=>a>=1970).map(a=><Link key={a} className={bouton} href={href(a,numeroMois,"#declaration")}>Revenus {a}</Link>)}</nav></div></details>
    </section>
    </OutilsComptables>
    </>}
  </main>;
}

function Chiffres({ valeurs }: { valeurs: [string, number][] }) {
  return <dl className="chiffres-finances grid grid-cols-3 gap-3">{valeurs.map(([label,valeur])=><div key={label}><dt className="text-xs leading-snug text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-base sm:text-xl font-semibold montant">{eur(valeur)}</dd></div>)}</dl>;
}

function ListeOperations({ lignes }: { lignes: EcritureFinances[] }) {
  return <ul>{lignes.map(e => <li key={e.id} className="flex justify-between gap-3 py-1 text-sm">
    <span className="min-w-0 break-words">{formaterDate(e.date_imputation)} · {e.libelle || e.categorie}</span>
    <span className="shrink-0 montant">{e.sens === "depense" ? "−" : "+"}{eur(Number(e.montant))}</span>
  </li>)}</ul>;
}
