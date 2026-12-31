import { TYPES_LOT, type TypeLot } from "@/lib/type-lot";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, MapPin, Plus } from "lucide-react";
import { TitreEcran } from "@/components/titre-ecran";
import { BoutonResumeBien } from "@/components/resume-bien";
import { verifierAccesEspace } from "@/lib/espace";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import { boutonPremierBien, doitLireLeProfilBailleur, elementsManquantsDuBailleur } from "@/lib/profil-bailleur";
import { ROLES_RESPONSABLES, eur, aujourdhuiParis, moisEnFrancais } from "@/lib/ged";
import { avancementLot } from "@/lib/avancement-lot";
import { AvancementLot } from "@/components/avancement-lot";
import { resumerBlocage } from "@/lib/echeances";
import { etiqueterNiveau } from "@/lib/diagnostics";
import {
  TYPES_BIEN,
  ETATS_LOT,
  COULEURS_ETAT_LOT,
  formaterSurface,
  libelleLot,
} from "@/lib/parc";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import { FormulaireEquipementCatalogue } from "./formulaire-equipement-catalogue";
import { PaneParc, lireSelection } from "./pane-parc";
import { FenetreLotProvider, BoutonLot } from "@/components/fenetre-lot";
import { EchecLecture } from "./echec-lecture";
import styles from "./liste-lots.module.css";
import { baseEspace } from "@/lib/racine-espace";
import { chargerBauxActifsDuParc, chargerBrouillonsDuParc, chargerChambresDuParc, chargerPatrimoineDuParc, totalLoyersDuParc } from "@/lib/locations-parc";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { occupationLot } from "@/lib/occupation-lot";
import { avecEcheanceReglementaire } from "@/lib/documents-bail";
import { VueParcProprietaire, type ImmeubleChoisi } from "./vue-parc-proprietaire";
import parcProprietaire from "./parc-proprietaire.module.css";
import { CreerLocation } from "@/components/creer-location";
import { etatDuLot, immeubleEnRegle, jourLu, libelleTypeBail, lireReperesDesBaux, loyerDuMois, typeDuLot } from "@/lib/fiche-immeuble";
import { chargerTachesConsommations } from "@/lib/taches-consommations";
import { deElide } from "@/lib/elision";
import { chargerRetardsARelancer } from "@/lib/retards-a-relancer";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { detenteursDesLots, impayesParBien, listerDetenteurs, lotOccupe, type DetentionNommee } from "@/lib/resume-bien-proprietaire";
import type { LigneQuittancement } from "../comptabilite/quittancement-mois";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Parc — ${MARQUE.nom}` };

type LotResume = {
  id: string;
  nom: string;
  type_lot: TypeLot;
  etat: string;
  surface_m2: number | null;
  pieces: number | null;
  identifiant_fiscal: string | null;
  chauffage: string | null;
  eau_chaude: string | null;
  locaux_privatifs: string | null;
  description: string | null;
  meuble: boolean;
};

// Le parc de l'agence : chaque bien et ses lots (RM-0.1.2 : tout bien a au
// moins un lot ; le multi-lots reste discret tant qu'on ne découpe pas).
export default async function PageParc(props: PageProps<"/agence/[orgId]/parc">) {
  const { orgId } = await props.params;
  // Un BIEN sélectionné (?sel=bien:…) s'ouvre dans le panneau de droite ;
  // sans sélection, la vue d'ensemble. Un LOT, lui, ouvre depuis le 12/09 la
  // FENÊTRE — sur place, sans aller-retour serveur, parce que c'est le geste
  // le plus répété de la journée d'un agent. `?sel=lot:…` reste honoré : des
  // écrans y mènent déjà (les « à renseigner » d'un document généré), et la
  // fenêtre s'ouvre alors d'elle-même à l'arrivée.
  const { sel, detenteur } = (await props.searchParams) as { sel?: string | string[]; detenteur?: string | string[] };
  const selection = lireSelection(sel);
  // Deux destinations désormais : le panneau pour un bien, la fenêtre pour un
  // lot. `selectionBien` est ce qui reste au panneau ; `lotInitial` est ce que
  // la fenêtre ouvre d'elle-même à l'arrivée.
  const selectionBien =
    selection?.type === "bien" ? { type: "bien" as const, id: selection.id } : null;
  const lotInitial = selection?.type === "lot" ? selection.id : null;
  const { supabase, user, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // « Mon portefeuille » (RM-18.1.3) : l'agent ne voit que les lots des
  // mandats qui lui sont confiés — null : il voit tout.
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04) : un portefeuille illisible n'est pas un portefeuille vide. On s'arrête avant
  // toute lecture et tout agrégat ; le refus reste fermé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="lots" titre="Mon portefeuille" reessayer={`${base}/parc`} />;
  }

  const [
    { data: biens, error: erreurBiens },
    { data: equipements, error: erreurEquipements },
    { data: bauxActifs, error: erreurBaux },
    { data: blocagesParc, error: erreurBlocages },
    { data: detentions, error: erreurDetentions },
    { data: diagnostics, error: erreurDiagnostics },
    { data: pieces, error: erreurPieces },
    { data: chambres, error: erreurChambres },
    { data: brouillons, error: erreurBrouillons },
  ] = await Promise.all([
    // Audit du 02/12/2026 (PA-VOLUME-06, suite du 03/12) : l'agence lisait ses biens, lots imbriqués, d'une seule requête
    // — au-delà de 1 000 biens, le plafond de lignes de l'API coupait le parc sans le dire. Elle lit désormais comme le
    // propriétaire : biens puis lots, chacun en entier, page par page.
    chargerPatrimoineDuParc(supabase, orgId),
    supabase
      .from("equipements_catalogue")
      .select("id, nom, actif")
      .eq("organization_id", orgId)
      .order("nom"),
    chargerBauxActifsDuParc(supabase, orgId),
    // Un résultat par lot en préparation : au-delà du plafond API, lire aussi les pages suivantes.
    lireToutEnReponse<{ lot_id: string; blocages: string[] | null }>(
      (debut, fin) => supabase.rpc("lots_blocages_location", { p_org: orgId }, { count: "exact" })
        .order("lot_id").range(debut, fin),
      (lot) => lot.lot_id,
    ),
    // Même suite : propriétaires, diagnostics et pièces des lots (plusieurs lignes par lot) se lisent en entier, pour
    // l'agence comme pour le propriétaire (qui, jusqu'ici, voyait seulement un échec au-delà du plafond).
    // Le nom du détenteur sert à la liste du propriétaire (« Détenu par SCI Les Tilleuls », audit des écrans du 05/12, P-08).
    lireToutEnReponse<{ id: string; lot_id: string; person_id: string; quote_part: number | string } & DetentionNommee>(
      (debut, fin) => supabase.from("detentions").select("id, lot_id, person_id, quote_part, person:persons!detentions_person_id_fkey(nom, prenom)", { count: "exact" })
        .eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin),
      (d) => d.id
    ),
    lireToutEnReponse<{ id: string; lot_id: string | null; bien_id: string | null; type: string; date_realisation: string; date_expiration: string | null; classe_dpe: string | null }>(
      (debut, fin) => supabase.from("diagnostics").select("id, lot_id, bien_id, type, date_realisation, date_expiration, classe_dpe", { count: "exact" })
        .eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin),
      (d) => d.id
    ),
    lireToutEnReponse<{ id: string; lot_id: string }>(
      (debut, fin) => supabase.from("lot_pieces").select("id, lot_id", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (p) => p.id
    ),
    chargerChambresDuParc(supabase, orgId),
    // Seule la vue du propriétaire signale un bail en préparation sur la carte du lot (audit #264, CB-03).
    estProprietaire ? chargerBrouillonsDuParc(supabase, orgId) : Promise.resolve({ data: [] as { id: string; lot_id: string }[], error: null }),
  ]);

  // Les anciens liens de sélection rejoignent aussi la fiche propriétaire.
  // Le choix est résolu depuis les données autorisées, jamais depuis un id arbitraire.
  if (estProprietaire && selection?.type === "lot" && !erreurBiens) {
    const bien = (biens ?? []).find(item => (item.lots as LotResume[]).some(lot => lot.id === selection.id));
    if (bien) redirect(`${base}/parc/${bien.id}/lots/${selection.id}`);
  }

  // Un bien RETIRÉ (archivé, 27/09) quitte le parc et l'abonnement : il ne
  // se liste plus avec les autres, mais reste joignable (« Biens retirés »,
  // en fin de liste) — on archive, on ne fait pas disparaître.
  const biensRetires = (biens ?? []).filter((b) => b.archived_at);
  const biensVisibles = (biens ?? [])
    .filter((bien) => !bien.archived_at)
    .map((bien) => ({
      ...bien,
      lotsVisibles: (bien.lots as LotResume[]).filter(
        (l) => l.etat !== "archive" && (!portefeuille || portefeuille.has(l.id))
      ),
    }))
    // UN BIEN SANS LOT VISIBLE RESTE LISTÉ (25/09, D01) : l'abonnement le
    // facturait, l'accueil le comptait (« 2 biens »), et Mes lots n'en montrait
    // qu'un — le second n'existait nulle part où l'on puisse agir. Seul le
    // portefeuille d'un agent le masque encore : hors de ses mandats, il ne
    // peut rien en faire (RM-18.1.3).
    .filter((bien) => bien.lotsVisibles.length > 0 || !portefeuille);
  const nbLots = biensVisibles.reduce((n, b) => n + b.lotsVisibles.length, 0);
  const nbLoues = biensVisibles.reduce(
    (n, b) => n + b.lotsVisibles.filter((l) => l.etat === "loue" || l.etat === "preavis").length,
    0
  );
  // Le lot se nomme AVEC son bien (audit 27/09) : plusieurs « Lot unique → »
  // identiques ne se distinguaient pas dans les cartes de préparation.
  const tousLots = biensVisibles.flatMap((b) =>
    b.lotsVisibles.map((l) => ({ ...l, bien_id: b.id, nomComplet: libelleLot(l.nom, b.nom) }))
  );
  const enPreparation = tousLots.filter((l) => l.etat === "brouillon");
  const disponibles = tousLots.filter((l) => l.etat === "disponible");
  const lotsConnus = new Set(tousLots.map(l => l.id));
  const quittancement = estProprietaire ? totalLoyersDuParc(bauxActifs ?? [], lotsConnus) : (bauxActifs ?? [])
    .filter(b => !portefeuille || portefeuille.has(b.lot_id))
    .reduce((s, b) => s + Number(b.loyer_hc) + Number(b.charges), 0);

  const moisLoyers = aujourdhuiParis().slice(0, 7);
  // Le mois courant uniquement : aucun report silencieux du mois précédent.
  const echeancesMois = estProprietaire ? await supabase.rpc("quittancement_mois", { p_org: orgId, p_mois: `${moisLoyers}-01` }) : null;
  const lignesMois = echeancesMois && !echeancesMois.error && !erreurBiens
    ? ((echeancesMois.data ?? []) as LigneQuittancement[]).filter(ligne => lotsConnus.has(ligne.lot_id)) : null;
  // Audit des écrans du 05/12 (P-08) : l'impayé ÉCHU de chaque bien, par la règle de « Loyers & charges » (termes échus et
  // non couverts, tous mois confondus, baux repris au décompte exclus). Lecture en échec : dite, jamais « aucun impayé ».
  const retardsParc = lignesMois ? await chargerRetardsARelancer(supabase, orgId, lignesMois, aujourdhuiParis()) : null;

  const totalBlocages = (blocagesParc ?? []).filter((l: { lot_id: string }) => lotsConnus.has(l.lot_id))
    .reduce((n: number, l: { blocages: string[] | null }) => n + new Set((l.blocages ?? []).map(message => etiqueterNiveau(resumerBlocage(message), message))).size, 0);
  // DOC-01 : échéance des DPE d'avant le 01/07/2021 plafonnée (décret n° 2020-1610), comme sur la fiche lot.
  const diagnosticsPlafonnes = avecEcheanceReglementaire(diagnostics ?? []);
  const progressions = new Map(biensVisibles.flatMap(bien => bien.lotsVisibles.map(lot => [lot.id, avancementLot({
    lot, bien,
    quoteParts: erreurDetentions ? null : (detentions ?? []).filter(d => d.lot_id === lot.id).reduce((n, d) => n + Number(d.quote_part), 0),
    pieces: erreurPieces || erreurChambres ? null : [...(pieces ?? []), ...(chambres ?? [])].filter(p => p.lot_id === lot.id).length,
    diagnosticsLot: erreurDiagnostics ? null : diagnosticsPlafonnes.filter(d => d.lot_id === lot.id),
    diagnosticsBien: erreurDiagnostics ? null : diagnosticsPlafonnes.filter(d => d.bien_id === bien.id),
  })] as const)));

  // Biens et locations du propriétaire (maquette du 30/12/2026) : l'immeuble de l'adresse, sinon le premier, avec le détail
  // de ses lots. Les autres n'ont que leur carte : leurs termes de bail ne sont pas lus.
  const jourMeme = aujourdhuiParis();
  // « Tout le patrimoine », ou les biens d'un seul détenteur (nom propre, SCI) : le choix vit dans l'adresse.
  const detenteurs = estProprietaire && !erreurDetentions ? listerDetenteurs(biensVisibles.flatMap(bien => bien.lotsVisibles.map(lot => lot.id)), detentions ?? []) : [];
  const detenteurChoisi = detenteurs.find(d => d.id === detenteur) ?? null;
  // Un immeuble partagé entre deux détenteurs ne montre que les lots du détenteur choisi : lots, loyers et impayés compris.
  const biensDuChoix = detenteurChoisi ? biensVisibles.flatMap(bien => {
    const siens = bien.lotsVisibles.filter(lot => detenteurChoisi.lots.has(lot.id));
    return siens.length ? [{ ...bien, lotsVisibles: siens }] : [];
  }) : biensVisibles;
  const impayesDesBiens = retardsParc && !retardsParc.erreur && lignesMois
    ? impayesParBien(retardsParc.baux, new Map(lignesMois.map(l => [l.bail_id, l.lot_id])),
      new Map(biensDuChoix.flatMap(b => b.lotsVisibles.map(l => [l.id, b.id] as const))))
    : null;
  const lotsDuChoix = biensDuChoix.flatMap(bien => bien.lotsVisibles);
  const louesDuChoix = lotsDuChoix.filter(lot => lotOccupe(lot.etat)).length;
  const bienChoisi = estProprietaire ? biensDuChoix.find(bien => bien.id === selectionBien?.id) ?? biensDuChoix[0] : undefined;
  let immeuble: ImmeubleChoisi | null = null;
  if (bienChoisi) {
    const idsLots = new Set(bienChoisi.lotsVisibles.map(lot => lot.id));
    const bauxDuBien = (bauxActifs ?? []).filter(bail => idsLots.has(bail.lot_id));
    const retards = retardsParc && !retardsParc.erreur ? new Map(retardsParc.baux.map(b => [b.bail_id, b.reste])) : null;
    const dernierDpe = (lotId: string) => [...(diagnostics ?? [])].filter(d => d.lot_id === lotId && d.type === "dpe")
      .sort((a, b) => b.date_realisation.localeCompare(a.date_realisation))[0]?.classe_dpe ?? null;
    const [reperes, consommations] = await Promise.all([
      lireReperesDesBaux(supabase, orgId, bauxDuBien.map(bail => ({ ...bail, classeDpe: dernierDpe(bail.lot_id) })), jourMeme),
      chargerTachesConsommations(supabase, orgId, base, jourMeme),
    ]);
    const adresseDuBien = `${base}/parc/${bienChoisi.id}`;
    immeuble = {
      id: bienChoisi.id, nom: bienChoisi.nom, href: adresseDuBien,
      lots: bienChoisi.lotsVisibles.map(lot => {
        const baux = bauxDuBien.filter(bail => bail.lot_id === lot.id);
        const fins = baux.map(bail => ({ id: bail.id, etat: bail.etat, fin: reperes.get(bail.id)?.fin ?? null, reconduit: reperes.get(bail.id)?.reconduit ?? true }));
        const prochaineFin = fins.flatMap(b => b.fin ? [b.fin] : []).sort()[0];
        const enPreparation = (brouillons ?? []).filter(bail => bail.lot_id === lot.id);
        return {
          id: lot.id, nom: lot.nom === "Lot unique" ? bienChoisi.nom : lot.nom, etat: lot.etat, type: typeDuLot(lot), href: `${adresseDuBien}/lots/${lot.id}`,
          loyer: erreurBaux ? null : totalLoyersDuParc(baux, idsLots), fin: prochaineFin ? jourLu(prochaineFin) : null,
          lecture: erreurBaux ? { texte: "Non lu", ton: "attente" as const } : etatDuLot({ etat: lot.etat, baux: fins, retards, jour: jourMeme }),
          occupation: erreurBaux || erreurChambres ? null : occupationLot((chambres ?? []).filter(chambre => chambre.lot_id === lot.id), baux),
          controles: progressions.get(lot.id)?.controles.map(c => ({ titre: c.titre, ancre: c.ancre, fait: Boolean(c.fait) })) ?? null,
          bailEnPreparation: enPreparation.length ? { nombre: enPreparation.length, href: enPreparation.length === 1 ? `${base}/baux/${enPreparation[0].id}` : `${adresseDuBien}/lots/${lot.id}#baux` } : null,
          baux: baux.map(bail => {
            const personne = Array.isArray(bail.locataire) ? bail.locataire[0] : bail.locataire;
            const repere = reperes.get(bail.id);
            return {
              id: bail.id, personneId: bail.locataire_principal, locataire: [personne?.prenom, personne?.nom].filter(Boolean).join(" ") || "Locataire",
              depuis: bail.date_debut ? jourLu(bail.date_debut, "long") : null, type: libelleTypeBail(bail.type), loyer: totalLoyersDuParc([bail], idsLots),
              loyerDuMois: loyerDuMois(bail.id, lignesMois, retards), depot: bail.depot_garantie === null ? null : Number(bail.depot_garantie),
              fin: repere?.fin ? jourLu(repere.fin) : null, reconduit: repere?.reconduit ?? true, revision: repere?.revision ?? null,
            };
          }),
        };
      }),
      regles: immeubleEnRegle({
        bien: bienChoisi, lots: bienChoisi.lotsVisibles.map(lot => ({ id: lot.id, nom: lot.nom === "Lot unique" ? bienChoisi.nom : lot.nom })),
        diagnostics: erreurDiagnostics ? null : diagnosticsPlafonnes,
        taches: consommations.taches.filter(t => t.href.startsWith(`${adresseDuBien}/`) || t.href.startsWith(`${adresseDuBien}#`)), consommationsIllisibles: consommations.indisponible,
      }),
    };
  }

  // Un parc illisible ressemble trait pour trait à un parc vide : sans ce
  // relevé, l'écran invitait à « créer votre premier bien » à une agence qui
  // en a trente (relevé du 11/09).
  const echecs: string[] = [];
  const noter = (libelle: string, erreur: unknown) => {
    if (erreur) echecs.push(libelle);
  };
  noter("les biens et leurs lots", erreurBiens);
  noter("le catalogue d’équipements", erreurEquipements);
  noter("les baux en cours", erreurBaux);
  noter("les éléments qui bloquent la mise en location", erreurBlocages);
  noter("les propriétaires des lots", erreurDetentions);
  noter("les diagnostics des lots", erreurDiagnostics);
  noter("les pièces des lots", erreurPieces);
  noter("les chambres en colocation", erreurChambres);
  noter("les baux en préparation", erreurBrouillons);
  noter("les impayés des biens", estProprietaire && (!lignesMois || retardsParc?.erreur));

  // D29 B (fiche DES-A-11) : l'adresse reste facultative à l'inscription du propriétaire, mais « Créer un lot »
  // lui demande d'abord de compléter son profil. Sur un parc VIDE, le bouton le dit d'avance au lieu de promettre
  // « Créer mon premier bien » puis d'ouvrir un écran d'attente. Même règle, même porte que « Créer un lot »
  // (lib/profil-bailleur.ts, où se décident aussi quand lire le profil et quel bouton montrer). Une lecture en
  // échec ne change rien : le bouton habituel, et la porte décide.
  let manquantsBailleur: string[] = [];
  let profilIllisible = false;
  if (doitLireLeProfilBailleur({
    role,
    erreurBiens: Boolean(erreurBiens),
    portefeuille: Boolean(portefeuille),
    nbBiensVisibles: biensVisibles.length,
    nbBiensRetires: biensRetires.length,
  })) {
    const { data: profil, error: erreurProfil } = await supabase.from("organizations")
      .select("address_line1,postal_code,city,email_contact")
      .eq("id", orgId).maybeSingle();
    profilIllisible = Boolean(erreurProfil);
    manquantsBailleur = elementsManquantsDuBailleur(profil);
  }
  const premierBien = boutonPremierBien({ base, manquants: manquantsBailleur, erreurLecture: profilIllisible });

  return (
    // Le fournisseur enveloppe l'écran : chaque rang de lot y puise de quoi
    // ouvrir la fenêtre, et la fenêtre se monte au-dessus de tout.
    <FenetreLotProvider orgId={orgId} lotInitial={lotInitial} estProprietaire={estProprietaire}>
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
      <div className="entete-page">
        {estProprietaire ? <div>
          <TitreEcran rubrique="lots">Biens et locations</TitreEcran>
          {!erreurBiens && biensVisibles.length > 0 && <p>{biensDuChoix.length} bien{biensDuChoix.length > 1 ? "s" : ""}, {lotsDuChoix.length} lot{lotsDuChoix.length > 1 ? "s" : ""}, {louesDuChoix} loué{louesDuChoix > 1 ? "s" : ""}</p>}
          <FiltreDetenteur perimetre={{ detenteurs, choisi: detenteurChoisi, illisible: false }} lien={id => `${base}/parc${id ? `?detenteur=${id}` : ""}`} />
        </div> : <TitreEcran rubrique="parc">{role === "agent" ? "Mon portefeuille" : "Parc de l’agence"}</TitreEcran>}
        <div className="flex flex-wrap items-center gap-4">
          {/* Plus de préfixe « Mon portefeuille · » (24/09) : il répétait le
              titre posé sur la même ligne, et l'entrée active du menu. */}
          {!estProprietaire && <span className="mono-discret">
            {biensVisibles.length} bien{biensVisibles.length > 1 ? "s" : ""} · {nbLots} lot
            {nbLots > 1 ? "s" : ""}
          </span>}
          {/* Charte 04 : un seul bouton principal par écran. Sur un parc vide,
              c'est celui de l'état vide qui porte l'appel à l'action.
              L'AGENT AUSSI AJOUTE UN BIEN, depuis le 12/09. Le bouton lui était
              masqué parce que la base refusait la création : un bien tout neuf
              n'est sous aucun mandat, donc hors du portefeuille de tout le
              monde, et la relecture qui suit l'insertion échouait. C'était la
              règle qui était fausse, pas le geste : un lot sans mandat reste
              dans le portefeuille de l'agent qui l'a créé (pas de ses collègues),
              jusqu'à ce qu'un mandat le confie (audit du 10/12, ESP-18). */}
          {estProprietaire && biensVisibles.length > 0 && <>
            <Link href={`${base}/parc/nouveau`} className="btn-secondaire"><Plus size={18} aria-hidden="true" />Ajouter un bien</Link>
            <CreerLocation base={base} className="btn-or" lots={erreurBiens ? null : tousLots.map(lot => ({ id: lot.id, nom: lot.nomComplet, etat: lot.etat, bien_id: lot.bien_id }))} />
          </>}
          {!estProprietaire && biensVisibles.length > 0 && (
            <>
              {/* « Reprendre un parc » N'EST PAS OFFERT À UN AGENT : la page
                  d'import le refuse (`notFound`), parce qu'un import engage
                  tout le parc et appartient au responsable. Le lien, lui, était
                  montré à tout le monde — un agent le voyait, cliquait, et
                  tombait sur « page introuvable » (relevé au balayage des
                  boutons, 12/09). Un chemin qu'on propose doit mener quelque
                  part : on aligne le lien sur la garde, pas l'inverse. */}
              {/* Le lien porte le titre de l'écran qu'il ouvre (24/09) :
                  « Importer mes lots » pour le propriétaire, « Reprendre le
                  parc » pour l'agence. Lot C du visuel (17/12) : bouton
                  secondaire à côté du principal, plus un texte de 13 px. */}
              {ROLES_RESPONSABLES.includes(role) && (
                <Link
                  href={`${base}/parc/import`}
                  className="btn-secondaire"
                >
                  Reprendre le parc
                </Link>
              )}
              <Link href={`${base}/parc/nouveau`} className="btn-or">
                + Ajouter un bien
              </Link>
            </>
          )}
        </div>
      </div>

      <EchecLecture quoi={echecs} />

      {/* Parc illisible : ni liste ni état vide — l'encart ci-dessus a déjà dit
          pourquoi, et proposer « créer mon premier bien » serait un mensonge. */}
      {erreurBiens ? null : biensVisibles.length === 0 && biensRetires.length === 0 ? (
        // État vide de la charte (.vide-guide) : ce qu'il n'y a pas, pourquoi,
        // et le geste qui le remplit — à la place d'un .vide remonté à la main.
        <div className="vide-guide">
          {portefeuille ? (
            // L'AGENT N'EST PLUS DANS UNE IMPASSE. Cet écran lui disait
            // d'attendre un mandat, sans un seul geste à faire — c'est
            // exactement ce que l'humain a rencontré le 12/09. Il peut
            // enregistrer un bien lui-même ; les mandats, eux, restent le
            // geste de l'administrateur.
            <>
              <p className="titre">Aucun lot ne vous est confié</p>
              <p className="explication">
                Votre portefeuille se remplit de deux façons : un mandat que
                l’administrateur vous confie, ou un bien que vous
                enregistrez vous-même.
              </p>
              <div className="geste">
                <Link href={`${base}/parc/nouveau`} className="btn-or">
                  Ajouter un bien
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="titre">Votre parc est vide</p>
              <p className="explication">
                Commencez par un bien : son lot naît avec lui, et c’est le lot
                qui portera le bail.
              </p>
              <div className="geste">
                <Link href={premierBien.href} className="btn-or">
                  {premierBien.libelle}
                </Link>
              </div>
              {/* Même garde que plus haut : la reprise appartient au
                  responsable. Un agent devant un portefeuille vide se voyait
                  proposer un chemin qui lui répond « page introuvable ». */}
              {ROLES_RESPONSABLES.includes(role) && (
                <p className="mt-3 text-[length:var(--pas-mention)] text-muted-foreground">
                  Vous arrivez avec un parc déjà constitué ?{" "}
                  <Link href={`${base}/parc/import`} className="lien-discret">
                    Reprenez-le depuis un tableur
                  </Link>{" "}
                  — une ligne par lot, en une fois.
                </p>
              )}
              {biensRetires.length > 0 && (
                <p className="mt-3 text-[length:var(--pas-mention)] text-muted-foreground">
                  Biens retirés&nbsp;:{" "}
                  {biensRetires.map((bien, i) => (
                    <span key={bien.id}>
                      {i > 0 && ", "}
                      <Link href={`${base}/parc/${bien.id}`} className="lien-discret">
                        {bien.nom}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </>
          )}
        </div>
      ) : estProprietaire ? (
        <>
          <VueParcProprietaire base={base} choix={detenteurChoisi ? `detenteur=${detenteurChoisi.id}&` : ""} immeuble={immeuble} moisNomme={deElide(moisEnFrancais(moisLoyers).replace(/ \d{4}$/, ""))}
            biens={biensDuChoix.map(bien => ({
              id: bien.id, nom: bien.nom, ville: bien.city, adresse: [bien.address_line1, bien.postal_code, bien.city].filter(Boolean).join(" "),
              lots: bien.lotsVisibles.map(lot => ({ nom: lot.nom, etat: lot.etat, locataires: (bauxActifs ?? []).filter(bail => bail.lot_id === lot.id).flatMap(bail => {
                const personne = Array.isArray(bail.locataire) ? bail.locataire[0] : bail.locataire;
                return personne ? [[personne.prenom, personne.nom].filter(Boolean).join(" ")] : [];
              }) })),
              loyers: erreurBaux ? null : totalLoyersDuParc(bauxActifs ?? [], new Set(bien.lotsVisibles.map(lot => lot.id))),
              detenteurs: erreurDetentions ? null : detenteursDesLots(bien.lotsVisibles.map(lot => lot.id), detentions ?? []),
              impaye: impayesDesBiens ? impayesDesBiens.get(bien.id) ?? 0 : null,
            }))} />
          <div className={parcProprietaire.pied}>
            {ROLES_RESPONSABLES.includes(role) && <Link href={`${base}/parc/import`}>Importer mes lots depuis un tableur</Link>}
            {biensRetires.length > 0 && <details><summary>Biens archivés, {biensRetires.length}</summary><ul>{biensRetires.map(bien => <li key={bien.id}><Link href={`${base}/parc/${bien.id}`}>{bien.nom}</Link></li>)}</ul></details>}
          </div>
        </>
      ) : (
        // Maquette (charte v2) : maître-détail — la liste des lots regroupés
        // par bien à gauche (adresse en en-tête de groupe, lots indentés) ; à
        // droite la sélection (recette 30/08 : comme la maquette, on ne quitte
        // plus le Parc pour lire un bien ou un lot), sinon la vue d'ensemble.
        // Vue scindée mobile (socle 10/09) : `detail-actif` masque la liste
        // sous 900px quand une sélection existe — le détail remplace la liste
        // au lieu d'être rendu dessous, avec un lien retour en tête.
        // Colonne de liste portée à 380 px ICI seulement (24/09) : à 340 px,
        // adresse et nom du lot se coupaient ; à 400 px, les trois tuiles du
        // volet droit passaient sur deux rangées à 1280 px. Les autres vues
        // scindées (incidents, artisans, documents) gardent la règle commune.
        <div
          className={`split min-[901px]:grid-cols-[minmax(0,380px)_minmax(0,1fr)] ${selectionBien ? "detail-actif" : ""}`}
        >
          <div className={`colonne-liste-split volet-liste ${estProprietaire ? styles.liste : ""}`} id="liste-lots">
            <div className="tete-liste">
              <span className="mono-discret">Lots</span>
              {selectionBien ? (
                <Link href={`${base}/parc`} className="lien-discret text-xs">
                  Vue d’ensemble
                  <IndicateurLien />
                </Link>
              ) : (
                <span className="mono-discret">
                  {nbLoues}/{nbLots} loué{nbLoues > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <div className={estProprietaire ? styles.cartes : undefined}>
            {biensVisibles.map((bien) => (
              <div key={bien.id} className={estProprietaire ? styles.groupe : undefined}>
                {bien.lotsVisibles.length === 0 && (
                  <BoutonResumeBien orgId={orgId} bien={bien} className={estProprietaire ? styles.carte : "rang-lot"}>
                    {estProprietaire ? <IdentiteLotListe nom={bien.nom} bien={bien} surface={null} /> : (
                    <span className="min-w-0 flex-1 text-left text-[length:var(--pas-mention)]">
                      <b className="block break-words font-medium">{bien.nom}</b>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {TYPES_BIEN[bien.type] ?? bien.type} · Surface non renseignée
                      </span>
                      <span className="mt-1 block break-words text-xs text-muted-foreground">
                        {bien.address_line1}, {bien.postal_code} {bien.city}
                      </span>
                    </span>
                    )}
                  </BoutonResumeBien>
                )}
                {bien.lotsVisibles.map((lot) => (
                  <BoutonLot
                    key={lot.id}
                    lotId={lot.id}
                    libelle={libelleLot(lot.nom, bien.nom)}
                    href={`${base}/parc/${bien.id}/lots/${lot.id}`}
                    className={estProprietaire ? styles.carte : "rang-lot"}
                    data-etat={lot.etat}
                  >
                    {estProprietaire ? <>
                      <IdentiteLotListe nom={lot.nom === "Lot unique" ? bien.nom : lot.nom} bien={bien} surface={lot.surface_m2} etat={lot.etat} />
                      <AvancementLot avancement={progressions.get(lot.id) ?? null} nom={lot.nom === "Lot unique" ? bien.nom : lot.nom} />
                    </> : (
                    <span className="min-w-0 flex-1 text-left text-[length:var(--pas-mention)]">
                      <b className="block break-words font-medium">{lot.nom === "Lot unique" ? bien.nom : lot.nom}</b>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {TYPES_LOT[lot.type_lot]} · {lot.surface_m2 !== null ? formaterSurface(lot.surface_m2) : "Surface non renseignée"}
                      </span>
                      <span className="mt-1 block break-words text-xs text-muted-foreground">
                        {bien.address_line1}, {bien.postal_code} {bien.city}
                      </span>
                      <AvancementLot avancement={progressions.get(lot.id) ?? null} nom={lot.nom === "Lot unique" ? bien.nom : lot.nom} />
                    </span>
                    )}
                  </BoutonLot>
                ))}
              </div>
            ))}
            {biensRetires.map((bien) => (
              <BoutonResumeBien
                key={bien.id}
                orgId={orgId}
                bien={bien}
                className={estProprietaire ? `${styles.carte} ${styles.retire} rang-lot-retire` : "rang-lot rang-lot-retire"}
              >
                {estProprietaire ? <IdentiteLotListe nom={bien.nom} bien={bien} surface={(bien.lots as LotResume[]).length === 1 ? (bien.lots as LotResume[])[0].surface_m2 : undefined} etat="archive" /> : (
                <span className="min-w-0 flex-1 text-left text-[length:var(--pas-mention)]">
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <b className="min-w-0 break-words font-medium">{bien.nom}</b>
                    <span className="lot-etiquette-archive">Archivé</span>
                  </span>
                  <span className="mt-1 block text-xs">
                    {TYPES_BIEN[bien.type] ?? bien.type}
                    {(bien.lots as LotResume[]).length === 1 && (bien.lots as LotResume[])[0].surface_m2 !== null && <> · {formaterSurface((bien.lots as LotResume[])[0].surface_m2)}</>}
                  </span>
                  <span className="mt-1 block break-words text-xs">{bien.address_line1}, {bien.postal_code} {bien.city}</span>
                </span>
                )}
              </BoutonResumeBien>
            ))}
            </div>
          </div>

          {selectionBien ? (
            <div className="min-w-0">
              {/* Visible sous 900px seulement (.retour-liste) : la liste est masquée */}
              <Link href={`${base}/parc`} className="retour-liste mb-2">
                ← Tous les lots
              </Link>
              <PaneParc supabase={supabase} orgId={orgId} selection={selectionBien} />
            </div>
          ) : (
          /* Des dossiers à ouvrir, puis les points de préparation vérifiés. */
          <div className="min-w-0 space-y-3.5">
            {/* Sous 900px la liste est au-dessus et rien ne s'ouvre « ici » :
                l'invite ne parle qu'à la vue scindée (même règle que les
                incidents ; tour du 24/09). */}
            {/* Un lot s'ouvre dans une fenêtre, seul un bien se lit « ici »
                (24/09) ; et « ce qui bloque ci-dessous » ne se dit que s'il y
                a quelque chose dessous. */}
            <p className="text-sm text-muted-foreground max-[900px]:hidden">
              Sélectionnez un bien pour le lire ici ; un lot s’ouvre dans une
              fenêtre.
              Chaque barre indique l’avancement de la fiche du lot, indépendamment de son bail.
            </p>
            {/* `grille-kpi` compte ses colonnes d'après la place dont elle
                dispose : ces tuiles vivent dans le volet droit d'une vue
                scindée, et `sm:grid-cols-3` y posait trois colonnes de 170 px
                où « QUITTANCEMENT » sortait du cadre (capture du 19/09).
                Le ton de chaque tuile est celui de la puce du même statut —
                vert « loué », ambre « en préparation », bleu pour l'argent —
                pour qu'une couleur vue ici se retrouve dans la liste. */}
            <div className="grille-kpi">
              <div className="kpi vert">
                <span className="eyebrow">En location</span>
                <span className="chiffre block">{nbLoues}</span>
                <span className="block text-xs text-muted-foreground">
                  {nbLoues} loué{nbLoues > 1 ? "s" : ""} sur {nbLots}
                </span>
              </div>
              <div className={`kpi${!erreurBlocages && totalBlocages > 0 ? " ambre" : ""}`}>
                <span className="eyebrow">En préparation</span>
                <span className="chiffre block">{enPreparation.length}</span>
                <span className="block text-xs text-muted-foreground">
                  {/* Ce compteur agrège les BLOCAGES de mise en location (dont
                      les diagnostics, chacun à son niveau) — pas les compteurs
                      « manquants » des fiches, qui couvrent aussi le non bloquant. */}
                  {/* Même mot que la fiche bien : « à régler » (24/09) */}
                  {/* Sans lot en préparation, « rien à régler » sonnait comme un
                      verdict sur tout le parc — alors qu'un lot disponible peut
                      encore bloquer (25/09, D03). On dit ce que compte la tuile. */}
                  {erreurBlocages
                    ? "blocages non lus"
                    : enPreparation.length === 0
                      ? "aucun lot en préparation"
                      : totalBlocages === 0
                        ? "rien à régler"
                        : `${totalBlocages} élément${totalBlocages > 1 ? "s" : ""} à régler`}
                </span>
              </div>
              <div className="kpi bleu">
                {/* Le mot du menu, pas le jargon d'agence (24/09) */}
                <span className="eyebrow">Loyers et charges</span>
                <span className="chiffre block">
                  {erreurBaux ? "—" : eur(quittancement)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {erreurBaux ? "montants indisponibles" : "par mois, baux en cours"}
                </span>
              </div>
            </div>
            {/* TOUT EST LOUÉ (24/09) : les deux cartes ci-dessous n'avaient
                alors rien à dire (« 0 disponible », « 0 au total »), ne
                menaient nulle part et s'étiraient à la hauteur l'une de
                l'autre. Une phrase, et le seul geste qui reste. */}
            {disponibles.length === 0 && enPreparation.length === 0 ? (
              <Card>
                <CardContent>
                  {/* Le geste « + Ajouter un bien » est déjà dans l'en-tête de
                      la page : pas de doublon ici (deux liens identiques sur un
                      même écran, relevé du 24/09). */}
                  <p className="text-sm text-muted-foreground">
                    {estProprietaire
                      ? "Tous vos lots sont loués"
                      : portefeuille
                        ? "Tout votre portefeuille est loué"
                        : "Tout le parc est loué"}{" "}
                    : aucun lot à préparer ni à remettre en location.
                  </p>
                </CardContent>
              </Card>
            ) : (
            // `items-start` : une carte courte ne s'étire plus à la hauteur de
            // sa voisine (jusqu'à 330 px de vide sous trois lignes, 24/09).
            <div className="grille-cartes items-start">
              <Card>
                <CardContent>
                  <div className="entete-carte">
                    <h2 className="text-[length:var(--pas-sous-titre)]">Prochaines mises en location</h2>
                    <span className="mono-discret">{disponibles.length} disponible{disponibles.length > 1 ? "s" : ""}</span>
                  </div>
                  {disponibles.length > 0 ? (
                    <p className="mb-3 text-sm text-muted-foreground">
                      Ouvrez la fiche pour vérifier les diagnostics, les propriétaires
                      et préparer le bail. Le statut disponible ne garantit pas que le
                      dossier est à jour.
                    </p>
                  ) : (
                    // Une phrase nue renvoyait aux lots en préparation sans y
                    // mener (24/09) : le lien y mène.
                    <p className="text-sm text-muted-foreground">
                      Aucun lot disponible pour l’instant.{" "}
                      <a href="#liste-lots" className="lien-discret text-[length:var(--pas-mention)]">
                        Voir {enPreparation.length > 1 ? `les ${enPreparation.length} lots` : "le lot"} en
                        préparation&nbsp;→
                      </a>
                    </p>
                  )}
                  <div className="space-y-2">
                    {disponibles.slice(0, 3).map((lot) => (
                      <Link key={lot.id} href={`${base}/parc/${lot.bien_id}/lots/${lot.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted">
                        <span className="min-w-0">{lot.nomComplet}</span><span aria-hidden>→</span>
                      </Link>
                    ))}
                    {disponibles.length > 3 && <p className="text-xs text-muted-foreground">{disponibles.length - 3} autre{disponibles.length > 4 ? "s" : ""} lot{disponibles.length > 4 ? "s" : ""} disponible{disponibles.length > 4 ? "s" : ""} dans la liste du parc.</p>}
                  </div>
                </CardContent>
              </Card>

            </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* Le dépliage de la charte (`information-depliable`, 24/09) : chevron
          maison au lieu du triangle natif, et plus de titre répété à
          l'ouverture — le résumé EST le titre. Sur téléphone, le sous-titre
          forme sa propre ligne au lieu de se couper après « futurs ». */}
      {(!estProprietaire || !selectionBien) && <details className="information-depliable mt-8 rounded-xl border border-border bg-card">
        <summary className="px-5 py-2 text-sm">
          <span className="min-w-0">
            Catalogue d’équipements
            <span className="block text-xs font-normal text-muted-foreground sm:ml-2 sm:inline">
              Préparer les futurs états des lieux
            </span>
          </span>
          <span aria-hidden className="information-chevron">⌄</span>
        </summary>
      <Card className="border-0 pt-1 shadow-none">
        <CardHeader>
          <CardDescription>
            {estProprietaire ? "Votre liste" : "La liste de l’agence"}, cochée
            ensuite sur chaque lot — elle prépare la grille d’état des lieux.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {erreurEquipements ? null : (equipements ?? []).length === 0 ? (
            // Un état vide doit dire quoi faire, ou à qui s'adresser quand on ne
            // peut pas le faire soi-même.
            <p className="text-sm text-muted-foreground">
              {["admin_agence", "proprietaire_direct"].includes(role)
                ? "Le catalogue est vide. Ajoutez un premier équipement ci-dessous : il sera proposé sur tous les lots."
                : "Le catalogue est vide. Un administrateur de l’agence peut le remplir."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {(equipements ?? []).map((e) => (
                <span
                  key={e.id}
                  className={`puce ${e.actif ? "puce-encre" : "puce-grise line-through"}`}
                >
                  {e.nom}
                </span>
              ))}
            </div>
          )}
          {["admin_agence", "proprietaire_direct"].includes(role) && (
            <FormulaireEquipementCatalogue orgId={orgId} />
          )}
        </CardContent>
      </Card>
      </details>}
      </main>
    </FenetreLotProvider>
  );
}

function IdentiteLotListe({ nom, bien, surface, etat }: {
  nom: string;
  bien: { type: string; address_line1: string; postal_code: string; city: string };
  surface?: number | null;
  etat?: string;
}) {
  return <span className={styles.identite}>
    <span className={styles.entete}>
      <strong className={styles.nom}>{nom}</strong>
      <ChevronRight size={18} className={styles.chevron} aria-hidden="true" />
    </span>
    <span className={styles.details}>
      <span>{TYPES_BIEN[bien.type] ?? bien.type}{surface !== undefined && <> · {surface !== null ? formaterSurface(surface) : "Surface non renseignée"}</>}</span>
      {etat && <span className={etat === "archive" ? "lot-etiquette-archive" : COULEURS_ETAT_LOT[etat] ?? "puce puce-grise"}>{ETATS_LOT[etat] ?? etat}</span>}
    </span>
    <span className={styles.adresse}><MapPin size={14} aria-hidden="true" /><span>{[bien.address_line1, [bien.postal_code, bien.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</span></span>
  </span>;
}
