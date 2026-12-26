import { adresseDuBanc } from "@/socle/interventions/banc";
import { OngletsDossier } from "@/components/onglets-dossier";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Banknote, Building2, FileCheck2, FilePenLine, Mail, MapPin, Phone, Star } from "lucide-react";
import { clientDeService } from "@/lib/supabase/service";
import { DocumentsEntreprise } from "./documents-entreprise";
import { chargerNote, chargerPieces, verifierAccesArtisan } from "../acces";
import { degreEcheance, formaterSiret, formaterTelephone, METIERS } from "../libelles";
import { Carte, EnteteSousPage, Etiquette, Erreur } from "../ui";
import { FormulaireMetiersZones, ReglageVisibilite } from "./reglages-entreprise";
import { PresenceReseau } from "./presence-reseau";
import { AbsencesArtisan, SemaineTypeArtisan } from "./disponibilites-artisan";
import { aujourdhuiParis } from "@/lib/ged";
import type { AbsenceArtisan, PlageJour } from "@/lib/semaine-type-artisan";
import { exclusionLue } from "@/lib/artisan-prive-exclusion";
import styles from "./entreprise.module.css";
import { MARQUE } from "@/lib/marque";
import { nombreAffiche } from "@/lib/nombre-affiche";

// Phase 3, lot 60 (E121, E127) : la page s'appelait « Ma fiche entreprise » dans le menu latéral et dans les liens qui y
// mènent (facturation, attestations, évaluations, devis), « Mon entreprise » dans son titre, le menu du compte et le menu
// du téléphone. Un seul nom : « Ma fiche entreprise ». « Mon entreprise » reste le titre du groupe du menu latéral
// (fiche, attestations, évaluations, règles). Question notée pour le dirigeant : c'est un choix de vocabulaire.
export const metadata = { title: "Ma fiche entreprise" };
const ETATS_SIRET: Record<string, string> = { verifie: "SIRET vérifié", non_verifie: "SIRET en cours de vérification", invalide: "SIRET signalé invalide" };
const ETATS_PLATEFORME: Record<string, string> = { en_attente: "Inscription en cours de validation", valide: "Inscription validée", refuse: "Inscription refusée" };

export default async function PageEntreprise() {
  const { supabase, fiche } = await verifierAccesArtisan();
  const accordEnAttente = adresseDuBanc()
    ? await supabase.rpc("ma_publication_en_attente")
    : null;
  const service = clientDeService();
  // La liste noire globale écarte du réseau : la carte « Suis-je proposé ? » le dit (relecture produit du 23/10, M-2).
  const { data: exclusion } = await supabase.rpc("artisan_exclusion_plateforme");
  const exclu = exclusionLue(exclusion) === "liste_noire";
  const documents = service ? await service.from("artisan_profils_documents").select("adresse,mentions,logo_data").eq("artisan_id", fiche.artisan_id).maybeSingle() : null;
  const [pieces, note] = await Promise.all([chargerPieces(), chargerNote()]);
  // Audit palier 1, P2-03 : les absences et la semaine type, lues sous les droits de l'artisan (fonctions réservées).
  const [absencesLues, semaineLue] = await Promise.all([supabase.rpc("mes_absences_artisan"), supabase.rpc("ma_semaine_type")]);
  const disponibilitesIllisibles = Boolean(absencesLues.error || semaineLue.error);
  const absences = (absencesLues.data ?? []) as AbsenceArtisan[];
  const semaineType = ((semaineLue.data ?? []) as PlageJour[]).map((p) => ({ jour: Number(p.jour), debut: p.debut, fin: p.fin }));
  const piecesTendues = pieces.lignes.filter(p => ["expiree", "critique", "proche"].includes(degreEcheance(p.jours_avant_echeance, p.expiree))).length;
  const aucunePiece = !pieces.erreur && pieces.lignes.length === 0;
  const profilDocuments = documents && !documents.error ? documents.data : null;
  const raccourcis = [
    { href: "/artisan/attestations", titre: "Mes attestations", icone: FileCheck2, ton: "or", detail: pieces.erreur ? "Chargement indisponible" : aucunePiece ? "Aucune attestation déposée" : piecesTendues ? `${piecesTendues} à renouveler` : `${pieces.lignes.length} déposée${pieces.lignes.length > 1 ? "s" : ""}`, tendu: aucunePiece || piecesTendues > 0 },
    { href: "/artisan/facturation", titre: "Ma facturation", icone: Banknote, ton: "vert", detail: "Interventions et factures déposées", tendu: false },
    { href: "/artisan/note", titre: "Mes évaluations", icone: Star, ton: "violet", detail: note.erreur ? "Évaluations indisponibles" : note.note?.publiable ? `${nombreAffiche(Number(note.note.note_publiee ?? 0), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sur 5 · ${note.note.nb_evaluations} avis` : "Note pas encore publiée", tendu: false },
  ];

  return <div className={styles.page}>
    <EnteteSousPage rubrique="entreprise" titre="Ma fiche entreprise" mention=""/>
    <section className={styles.identite} aria-label="Votre entreprise">
      <div className={styles.logo}>{profilDocuments?.logo_data ? <Image src={profilDocuments.logo_data} alt={`Logo de ${fiche.raison_sociale}`} width={72} height={72} unoptimized/> : <Building2 size={32} aria-hidden/>}</div>
      <div className={styles.nomEntreprise}><p className={styles.surtitre}>Votre fiche professionnelle</p><h2>{fiche.raison_sociale}</h2><p>{(fiche.metiers ?? []).map(m => METIERS[m] ?? m).join(" · ") || "Métier à renseigner"}</p><div className={styles.statuts}>
        <Etiquette ton={fiche.siret_etat === "verifie" ? "ok" : fiche.siret_etat === "invalide" ? "alerte" : "attente"}>{ETATS_SIRET[fiche.siret_etat] ?? "SIRET à vérifier"}</Etiquette>
        <Etiquette ton={fiche.statut_plateforme === "valide" ? "ok" : fiche.statut_plateforme === "refuse" ? "alerte" : "attente"}>{ETATS_PLATEFORME[fiche.statut_plateforme] ?? "Statut à vérifier"}</Etiquette>
      </div></div>
      <Link href="#entreprise-devis" className={styles.boutonDevis}><FilePenLine size={17} aria-hidden/>Personnaliser mes devis</Link>
    </section>
    {aucunePiece && <p className={styles.alerteAttestation}><FileCheck2 size={17} aria-hidden/><span>Déposez votre décennale pour être proposé sur les {"travaux qui l’exigent"}. <Link href="/artisan/attestations">Ajouter une attestation <ArrowUpRight size={13} aria-hidden/></Link></span></p>}
    <OngletsDossier libelle="Rubriques de mon entreprise" rubriques={[
      { id: "entreprise-coordonnees", titre: "Coordonnées", contenu: <>
        <Carte className={styles.bloc}>
          <div className={styles.titreBloc}><span className={styles.icone}><Building2 size={19} aria-hidden/></span><div><h2>Identité et coordonnées</h2></div></div>
          <dl className={styles.coordonnees}>
            <div><dt>SIRET</dt><dd className={styles.siret}>{formaterSiret(fiche.siret)}</dd></div>
            <div><dt><Phone size={14} aria-hidden/>Téléphone</dt><dd>{formaterTelephone(fiche.telephone)}</dd></div>
            <div><dt><Mail size={14} aria-hidden/>Adresse e-mail</dt><dd>{fiche.email || "Non renseignée"}</dd></div>
            {/* Phase 3, lot 60 (E120) : l'adresse de l'entreprise ne se lisait que dans l'onglet « Mes devis », où elle se saisit ;
                la demande de devis la réclame (« Votre adresse d'entreprise manque sur le devis ») et l'artisan la cherchait ici.
                Lecture seule : la saisie reste à un seul endroit. Si elle n'a pas pu être lue, la ligne n'affirme rien. */}
            {documents && !documents.error && <div data-adresse-entreprise><dt><MapPin size={14} aria-hidden/>Adresse de l’entreprise (imprimée sur vos devis)</dt><dd className="whitespace-pre-line">{profilDocuments?.adresse?.trim() || "Non renseignée"}</dd><dd><Link href="#entreprise-devis" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">{profilDocuments?.adresse?.trim() ? "Modifier dans « Mes devis »" : "Compléter dans « Mes devis »"}</Link></dd></div>}
          </dl>
          {fiche.statut_motif && <p className={styles.commentaire}><strong>{fiche.statut_plateforme === "valide" ? `Commentaire de ${MARQUE.nom}` : `Motif communiqué par ${MARQUE.nom}`}</strong>{fiche.statut_motif}</p>}
          <p className={styles.aide}>Une correction de raison sociale ou de SIRET ? <Link href="/assistance?ecran=%2Fartisan%2Fentreprise&action=lien&retour=%2Fartisan%2Fentreprise">Contactez {MARQUE.nom}</Link>.</p>
        </Carte>
</> },
      { id: "entreprise-reseau", titre: "Zone et métiers", contenu: <>
        <PresenceReseau fiche={fiche} exclu={exclu}/>
        {accordEnAttente?.error
          ? <Erreur>Impossible de vérifier votre choix de publication. Rechargez la page.</Erreur>
          : <ReglageVisibilite visibilite={fiche.visibilite} siretVerifie={fiche.siret_etat === "verifie"}
              enAttente={accordEnAttente?.data === true} />}
        <FormulaireMetiersZones metiers={(fiche.metiers ?? []).filter(m => m in METIERS)} codesPostaux={fiche.codes_postaux ?? []} complement={<div className={styles.noteZone}><p>Votre zone et vos métiers déterminent les demandes reçues. Le réseau vous propose dès que votre inscription est validée et votre profil public.</p><Link href="/artisan/regles">Les règles à connaître pour mon activité <ArrowUpRight size={14} aria-hidden/></Link></div>}/>
</> },
      { id: "entreprise-disponibilites", titre: "Disponibilités", contenu: <>
        {disponibilitesIllisibles ? <Erreur>Vos disponibilités ne sont pas disponibles pour le moment. Rechargez la page.</Erreur> : <>
          <AbsencesArtisan absences={absences} aujourdhui={aujourdhuiParis()} />
          <SemaineTypeArtisan semaine={semaineType} />
        </>}
</> },
      { id: "entreprise-devis", titre: "Mes devis", contenu: <>
        {documents && !documents.error ? <DocumentsEntreprise profil={documents.data ?? { adresse: "", mentions: "", logo_data: null }}/>: <Erreur>Les informations de vos documents ne sont pas disponibles pour le moment. Réessayez avant de valider un devis.</Erreur>}</> },
    ]} />
    <nav aria-label="Services de mon entreprise" className={styles.raccourcis}>{raccourcis.map(r => <Link key={r.href} href={r.href} className={styles.raccourci} data-ton={r.ton} data-attention={r.tendu}><span className={styles.icone}><r.icone size={21} aria-hidden/></span><span><strong>{r.titre}</strong><small>{r.detail}</small></span><ArrowUpRight size={17} aria-hidden/></Link>)}</nav>
  </div>;
}
