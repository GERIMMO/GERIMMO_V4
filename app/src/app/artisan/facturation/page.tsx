import { dossierLisible, factureLisible } from "@/lib/reperes-intervention";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { OngletsDossier } from "@/components/onglets-dossier";
import { chargerActivitePrivee } from "@/lib/artisan-prive";
import { VueFactures } from "./vue-factures";
import { ReglementsDansFacturation } from "../clients/resumes";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, CheckCircle2, ClipboardList, FileCheck2, FileUp, ReceiptText } from "lucide-react";
import { titreIncident } from "@/lib/incidents";
import { ligneReglementPourArtisan, phraseEtatPourArtisan, type FactureVueParArtisan } from "@/lib/reglement-facture";
import { chargerAgenda, chargerFacturesRefusees, chargerReglementsFactures, verifierAccesArtisan, type FactureRefusee, type LigneAgenda } from "../acces";
import { euros, jourCourt } from "../libelles";
import { EnteteSousPage, Erreur, Etiquette, MarqueAgence, Succes } from "../ui";
import { classerFacturation, montantEngage } from "./suivi-facturation";
import styles from "./facturation.module.css";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: "Ma facturation" };

export default async function PageFacturation(props: PageProps<"/artisan/facturation">) {
  await verifierAccesArtisan();
  const { facture } = await props.searchParams;
  // D23 : l'état de règlement déclaré par le client, par intervention. Une lecture en échec se dit, elle ne se déguise
  // pas en « aucun règlement ».
  const [agenda, reglements, activite, refusees] = await Promise.all([chargerAgenda(), chargerReglementsFactures(), chargerActivitePrivee(), chargerFacturesRefusees()]);
  // Audit palier 1 (P1-03) : par intervention, la facture EN VIGUEUR ; une facture refusée ne masque pas sa remplaçante
  // et se signale à part tant qu'elle n'est pas remplacée.
  const reglementDe = new Map(reglements.lignes.filter((r) => r.etat !== "refusee").map((r) => [r.intervention_id, r]));
  const refuseeDe = new Map([...refusees.lignes].reverse().map((r) => [r.intervention_id, r]));
  const { aFacturer, aCompleter, deposees } = classerFacturation(agenda.lignes);
  const montantAFacturer = aFacturer.reduce((total, ligne) => total + (montantEngage(ligne) ?? 0), 0);
  const montantsIncomplets = aFacturer.some(l => montantEngage(l) === null);

  return <div className={styles.page}>
    <EnteteSousPage rubrique="finances" titre="Ma facturation"
      action={<Link href="/artisan/agenda" className={styles.lienAgenda}><CalendarDays size={17} aria-hidden/>Mon agenda</Link>}>
      <div className="mt-1 flex items-center gap-2">
        <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
          {/* Lot A du visuel (15/12/2026) : l'écran montre deux déclarations distinctes, celle du client (l'état de sa
              facture, D23) et celle de l'artisan (son registre). La mise en garde n'est dite qu'ici. */}
          {MARQUE.nom} affiche l’état de règlement déclaré par vos clients et les règlements que vous déclarez dans votre
          registre, sans confirmation bancaire. Vérifiez la réception sur votre compte.
        </p>
        <InfoContextuelle libelle="Où lire le règlement déclaré par mon client ?">
          La date et le moyen de paiement indiqués par votre client s’affichent sur la facture.
        </InfoContextuelle>
      </div>
    </EnteteSousPage>
    {typeof facture === "string" && !reglements.erreur && reglementDe.has(facture) && <Succes>{factureLisible(reglementDe.get(facture)!.numero)} enregistrée. Son état de règlement est indiqué ci-dessous.</Succes>}
    <OngletsDossier libelle="Rubriques de ma facturation" initiale="mes-factures" rubriques={[
      { id: "mes-factures", titre: "Mes factures", contenu: <>
        <VueFactures data={activite.data} erreur={activite.erreur} clients={reglements.lignes} erreurClients={reglements.erreur} agenda={agenda.lignes} actions={(aFacturer.length > 0 || aCompleter.length > 0) && <nav aria-label="Factures à préparer" className="flex flex-wrap gap-3">
          {aFacturer.length > 0 && <a href="#a-facturer" className={styles.boutonPrincipal}>{aFacturer.length} intervention{aFacturer.length > 1 ? "s" : ""} à facturer</a>}
          {aCompleter.length > 0 && <a href="#a-completer" className={styles.boutonSecondaire}>{aCompleter.length} dossier{aCompleter.length > 1 ? "s" : ""} à compléter</a>}
        </nav>} />
        <details className={styles.preparation} open={agenda.erreur}><summary>{agenda.erreur ? "Interventions indisponibles — lecture à réessayer" : <>Interventions à facturer et suivi détaillé · {aFacturer.length} à facturer · {aCompleter.length} à compléter</>}</summary>
    {agenda.erreur ? <Erreur>Vos interventions n’ont pas pu être chargées. Rechargez la page avant de conclure qu’aucune intervention n’est facturable.</Erreur> : <>
      <nav className={styles.indicateurs} aria-label="Résumé de la facturation">
        <Link href="#a-facturer" className={styles.indicateur} data-ton="bleu"><span className={styles.icone}><ReceiptText size={21} aria-hidden/></span><span><strong>{aFacturer.length}</strong><span>À facturer</span><small>Interventions prêtes</small></span><ArrowRight size={16} aria-hidden/></Link>
        <Link href="#a-completer" className={styles.indicateur} data-ton="or"><span className={styles.icone}><ClipboardList size={21} aria-hidden/></span><span><strong>{aCompleter.length}</strong><span>Dossiers à compléter</span><small>Avant de facturer</small></span><ArrowRight size={16} aria-hidden/></Link>
        <Link href="#factures-deposees" className={styles.indicateur} data-ton="vert"><span className={styles.icone}><FileCheck2 size={21} aria-hidden/></span><span><strong>{deposees.length}</strong><span>Factures déposées</span><small>Transmises à vos clients</small></span><ArrowRight size={16} aria-hidden/></Link>
      </nav>
      <div className={styles.contenu}>
        <div className={styles.dossiers}>
          <section id="a-facturer" className={styles.section}>
            <div className={styles.titreSection}><div><h2>À facturer <span>{aFacturer.length}</span></h2><p>Vos interventions terminées avec un dossier complet.</p></div><ReceiptText size={21} aria-hidden/></div>
            {aFacturer.length > 0 ? <>
              <ul className={styles.liste}>{aFacturer.map(l => <LigneFacturation key={l.intervention_id} ligne={l} refusee={refuseeDe.get(l.intervention_id)}/>)}</ul>
              <div className={styles.total}><span>{montantsIncomplets ? "Montant engagé connu" : "Montant engagé à facturer"}<small>Devis et avenants acceptés{montantsIncomplets ? " · certains montants restent à préciser" : ""}</small></span><strong>{aFacturer.every(l => montantEngage(l) === null) ? "À préciser" : <>{euros(montantAFacturer)} <small>TTC</small></>}</strong></div>
            </> : <div className={styles.vide}><span className={styles.iconeVide}><ReceiptText size={28} aria-hidden/></span><h3>Aucune facture à déposer pour l’instant</h3><p>Terminez votre intervention et ajoutez le compte rendu ainsi qu’une photo. Vous pourrez ensuite déposer votre facture ici.</p><Link href="/artisan/agenda" className={styles.boutonPrincipal}>Voir mes interventions <ArrowRight size={16} aria-hidden/></Link></div>}
          </section>
          <section id="a-completer" className={styles.section}>
            <div className={styles.titreSection}><div><h2>Dossiers à compléter <span>{aCompleter.length}</span></h2><p>Les pièces nécessaires pour débloquer la facturation.</p></div><ClipboardList size={21} aria-hidden/></div>
            {aCompleter.length ? <ul className={styles.liste}>{aCompleter.map(l => <li key={l.intervention_id} className={styles.aCompleter}>
              <div><h3>{titreIncident(l.categorie)}</h3><p>{l.agence_nom} · {dossierLisible(l.incident_numero)}</p><div className={styles.pieces}><span data-present={l.compte_rendu_depose}>{l.compte_rendu_depose ? <Check size={14} aria-hidden/> : <span aria-hidden>○</span>}Compte rendu {l.compte_rendu_depose ? "déposé" : "manquant"}</span><span data-present={l.photo_apres_deposee}>{l.photo_apres_deposee ? <Check size={14} aria-hidden/> : <span aria-hidden>○</span>}Photo {l.photo_apres_deposee ? "déposée" : "manquante"}</span></div></div>
              <Link href={`/artisan/missions/${l.intervention_id}/compte-rendu`} className={styles.boutonSecondaire} aria-label={`Compléter ${dossierLisible(l.incident_numero)}`}>Compléter <ArrowRight size={15} aria-hidden/></Link>
            </li>)}</ul> : <p className={styles.rienACompleter}><CheckCircle2 size={18} aria-hidden/>Aucun dossier en attente de compte rendu ou de photo.</p>}
          </section>
          <section id="factures-deposees" className={styles.section}>
            <div className={styles.titreSection}><div><h2>Factures déposées <span>{deposees.length}</span></h2><p>Les factures transmises pour vos interventions, et le règlement que vos clients déclarent.</p></div><FileCheck2 size={21} aria-hidden/></div>
            {reglements.erreur && <p className={styles.aucuneFacture} role="alert">L’état de règlement de vos factures n’a pas pu être lu : rechargez la page avant de conclure qu’aucun règlement n’est déclaré.</p>}
            {deposees.length ? <ul className={styles.liste}>{deposees.map(l => <LigneFacturation key={l.intervention_id} ligne={l} reglement={reglementDe.get(l.intervention_id)}/>)}</ul> : <p className={styles.aucuneFacture}>Vos prochaines factures apparaîtront ici après leur dépôt.</p>}
          </section>
        </div>
        <aside className={styles.guide} aria-label="Comment transmettre une facture">
          <p className={styles.surtitre}>Vos repères</p><h2>Facturer en 3 étapes</h2>
          <ol><li><span>1</span><div><h3>Terminez l’intervention</h3><p>Ajoutez le compte rendu et une photo du travail réalisé.</p></div></li><li><span>2</span><div><h3>Déposez votre facture</h3><p>Le montant est prérempli à partir du devis ou de l’avenant accepté. Vous pouvez justifier un écart.</p></div></li><li><span>3</span><div><h3>Votre client est prévenu</h3><p>Il retrouve la facture dans son espace pour la contrôler et la régler.</p></div></li></ol>
          <Link href="/artisan/entreprise#documents" className={styles.lienGuide}>Vérifier ma fiche entreprise <ArrowRight size={15} aria-hidden/></Link>
        </aside>
      </div>
    </>}
        </details>
      </> },
      { id: "mon-registre", titre: "Mon registre", contenu: await ReglementsDansFacturation({ lecture: activite, refusees: new Set(refusees.lignes.map((r) => r.id)) }) },
    ]} />
  </div>;
}

/** L'étiquette d'une facture déposée : l'état que son client déclare (D23), sinon « Facture déposée ». */
function etiquetteFacture(deposee: boolean, reglement: FactureVueParArtisan | undefined, refusee = false): { ton: "ok" | "encre" | "attente"; texte: string } {
  if (!deposee) return refusee ? { ton: "attente", texte: "Facture refusée : à corriger" } : { ton: "encre", texte: "Prête à facturer" };
  if (reglement?.etat === "reglee") return { ton: "ok", texte: "Réglée (déclaré par votre client)" };
  if (reglement?.etat === "partiellement_reglee") return { ton: "attente", texte: "Partiellement réglée" };
  if (reglement?.etat === "validee") return { ton: "attente", texte: "Validée, règlement à venir" };
  return { ton: "ok", texte: "Facture déposée" };
}

function LigneFacturation({ ligne, reglement, refusee }: { ligne: LigneAgenda; reglement?: FactureVueParArtisan; refusee?: FactureRefusee }) {
  const deposee = ligne.facture_deposee;
  const engagement = montantEngage(ligne);
  const montant = deposee ? reglement?.montant_ttc_cents ?? null : engagement;
  const etiquette = etiquetteFacture(deposee, reglement, Boolean(refusee));
  return <li className={styles.facture}>
    <div className={styles.client}><MarqueAgence nom={ligne.agence_nom}/><Etiquette ton={etiquette.ton}>{etiquette.texte}</Etiquette></div>
    <div className={styles.detailFacture}>
      <div>
        <h3>{titreIncident(ligne.categorie)}</h3>
        <p>{[dossierLisible(ligne.incident_numero), reglement ? factureLisible(reglement.numero) : null, ligne.debut_prevu ? "Le " + jourCourt(ligne.debut_prevu) : null, ligne.ville].filter(Boolean).join(" · ")}</p>
        {deposee && engagement !== null && <p>Devis et avenants acceptés : {euros(engagement)} TTC{montant !== null && montant !== engagement ? ` · Écart : ${euros(montant - engagement)}` : ""}</p>}
        {deposee && reglement && <p>{phraseEtatPourArtisan(reglement)}</p>}
        {!deposee && refusee && <p>{factureLisible(refusee.numero)} refusée par votre client : « {refusee.refus_motif} »</p>}
        {deposee && reglement && reglement.reglements.length > 0 && <ul>{reglement.reglements.map((r, i) => <li key={`${r.date_reglement}-${i}`}>{ligneReglementPourArtisan(r)}</li>)}</ul>}
      </div>
      <div className={styles.montant}><strong>{montant !== null ? euros(montant) : deposee ? "Montant indisponible" : "À préciser"}{montant !== null && <small> TTC</small>}</strong><span>{deposee ? "Montant facturé" : ligne.montant_plafond_cents !== null && ligne.montant_plafond_cents !== ligne.montant_ttc_cents ? "Avenant accepté" : "Devis retenu"}</span></div>
    </div>
    <Link href={`/artisan/missions/${ligne.intervention_id}${deposee ? "" : "/facture"}`} className={deposee ? styles.boutonSecondaire : styles.boutonPrincipal}>{deposee ? <FileCheck2 size={16} aria-hidden/> : <FileUp size={16} aria-hidden/>}{deposee ? "Voir la mission" : refusee ? "Déposer une facture corrigée" : "Déposer ma facture"}<ArrowRight size={15} aria-hidden/></Link>
  </li>;
}
