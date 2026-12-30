import { Suspense } from "react";
import { ControleLoyers, ControleSci } from "@/socle/controle-loyers";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { deElide } from "@/lib/elision";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { eur, formaterDate, moisEnFrancais, aujourdhuiParis } from "@/lib/ged";
import { nomComplet } from "@/lib/roles-personnes";
import { annulationHorsJournal } from "@/lib/ecritures";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FormulaireEcriture,
  FormulaireVentilation,
  FormulaireCloture,
  BoutonContre,
  RapportsGestion,
  type MandatCompta,
  type RapportCompta,
} from "./formulaire-compta";
import Link from "next/link";
import { chargerQuittancementDuMois } from "@/lib/quittancement-du-mois";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import { baseEspace } from "@/lib/racine-espace";
import { libelleCategorieEcriture } from "@/lib/categories-ecriture";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";

// Un seul libellé pour l'onglet, le h1 et le h1 de la branche d'erreur.
// 25/09 : le MÊME titre pour l'agent et l'admin d'agence — la même url
// s'appelait « Écritures & rapports de gestion » chez l'un et « Comptabilité »
// chez l'autre. C'est le nom décidé le 24/09 (« Écritures & rapports », entrée
// « Plus » de l'agent) qui reste : « Loyers & charges » doublait /loyers, et
// l'écran est le journal du portefeuille et les rapports aux propriétaires.
// Seul le propriétaire direct, dont l'écran est un autre livre, garde le sien.
function titreComptabilite(role: string, estProprietaire: boolean): string {
  if (estProprietaire) return "Livre recettes-dépenses";
  void role;
  return "Écritures et rapports de gestion";
}


/** Lien vers une autre page de la comptabilité (lot C du visuel, 17/12) : souligné, 14 px, cible de 44 px. */
const LIEN_PASSAGE = "inline-flex min-h-11 items-center text-sm font-medium text-[var(--encre)] underline underline-offset-4";
export async function generateMetadata(props: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await props.params;
  const { role, estProprietaire } = await verifierAccesEspace(orgId);
  return { title: `${titreComptabilite(role, estProprietaire)} — ${MARQUE.nom}` };
}

// Le journal affiché est paginé ; les totaux, eux, se calculent en base sur
// TOUT le journal. L'écran doit dire lequel des deux il montre.
const LIGNES_JOURNAL = 200;

// Les catégories posées par le système sont des codes (« depot_garantie ») : la table des libellés vit dans
// lib/categories-ecriture.ts, partagée avec les documents imprimés (phase 3, lot 42).
const libelleCategorie = libelleCategorieEcriture;

type LienFourniture = { repartition_id: string | null };

type Ecriture = {
  id: string;
  categorie: string;
  sens: string;
  montant: number;
  date_piece: string;
  date_imputation: string;
  libelle: string | null;
  systeme: boolean;
  contre_ecriture_de: string | null;
  encaissement_id: string | null;
  depot_encaissement_id: string | null;
  lot_id: string | null;
  lien_fourniture: LienFourniture | LienFourniture[] | null;
  /** D23 : le numéro de la facture d'intervention dont le règlement a créé l'écriture (posé par la page, pas lu du journal). */
  reglement_facture?: string | null;
};

export default async function PageComptabilite(props: {
  params: Promise<{ orgId: string }>;
  searchParams?: Promise<{ vue?: string | string[]; page?: string | string[] }>;
}) {
  const { orgId } = await props.params;
  const { supabase, user, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  const recherche = await props.searchParams ?? {};
  const vues = [
    { id: "journal", libelle: "Journal" },
    ...(estProprietaire && role === "proprietaire_direct" && !traverseeLectureSeule
      ? [{ id: "controle", libelle: "Contrôle des loyers" }] : []),
    { id: "saisie", libelle: "Ajouter une écriture" },
    ...(role !== "agent" ? [{ id: "cloture", libelle: "Clôture" }] : []),
    ...(!estProprietaire ? [{ id: "rapports", libelle: "Rapports" }] : []),
  ];
  const vue = vues.find((v) => v.id === recherche.vue)?.id ?? "journal";
  const hrefVue = (id: string) => `${base}/comptabilite?vue=${id}`;

  // « Mon portefeuille » (maquette v3, RM-18.1.3) : l'agent lit sa
  // comptabilité à travers ses mandats — null : il voit tout.
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04) : un portefeuille illisible n'est pas un portefeuille vide. On s'arrête avant
  // toute lecture et tout total (les totaux se demanderaient pour une liste de lots vide) ; le refus reste fermé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="finances" titre={titreComptabilite(role, estProprietaire)} reessayer={`${base}/comptabilite`} />;
  }
  const dansPortefeuille = (lotId: string | null | undefined) =>
    !portefeuille || (lotId != null && portefeuille.has(lotId));

  const [
    { data: ecritures, error: erreurEcritures },
    { data: clotures, error: erreurClotures },
    { data: biens, error: erreurBiens },
    { data: lots, error: erreurLots },
    { data: mandatsRaw, error: erreurMandats },
    { data: rapports, error: erreurRapports },
    { data: totaux, error: erreurTotaux },
    { data: reprisesBasculees },
  ] = await Promise.all([
    supabase
      .from("ecritures")
      .select("id, categorie, sens, montant, date_piece, date_imputation, libelle, systeme, contre_ecriture_de, encaissement_id, depot_encaissement_id, lot_id, lien_fourniture:ecritures_factures_fourniture(repartition_id)")
      .eq("organization_id", orgId)
      .order("date_imputation", { ascending: false })
      .limit(LIGNES_JOURNAL),
    supabase.from("clotures_comptables").select("mois").eq("organization_id", orgId).order("mois", { ascending: false }),
    // Audit du 02/12/2026 (PA-VOLUME-06, suite du 03/12) : biens, lots, mandats et rapports dépassent le plafond de
    // 1 000 lignes de l'API pour une agence de taille moyenne (les rapports, un par mandat et par mois, en un an). Coupées
    // sans le dire, ces lectures retiraient des lots du sélecteur de saisie, des biens de la ventilation, des mandats et
    // des rapports de la carte « Rapports ». Elles se lisent en entier, page par page (ordre stable, compte exact
    // vérifié) ; une lecture qui ne peut pas être prouvée complète est une lecture en échec, dite comme telle plus bas.
    lireToutEnReponse<{ id: string; nom: string }>(
      (debut, fin) => supabase.from("biens").select("id, nom", { count: "exact" })
        .eq("organization_id", orgId).order("nom").order("id").range(debut, fin),
      (b) => b.id
    ),
    lireToutEnReponse<{ id: string; nom: string; bien: unknown }>(
      (debut, fin) => supabase.from("lots").select("id, nom, bien:biens!lots_bien_id_fkey(nom)", { count: "exact" })
        .eq("organization_id", orgId).order("nom").order("id").range(debut, fin),
      (l) => l.id
    ),
    // Préavis et résilié restent listés : leurs rapports envoyés attendent
    // parfois encore leur versement.
    lireToutEnReponse<{ id: string; etat: string; agent_account_id: string | null; mandant: unknown }>(
      (debut, fin) => supabase.from("mandats").select("id, etat, agent_account_id, mandant:persons(nom, prenom)", { count: "exact" })
        .eq("organization_id", orgId).in("etat", ["actif", "preavis", "resilie"]).order("id").range(debut, fin),
      (m) => m.id
    ),
    lireToutEnReponse<{ id: string; mandat_id: string; mois: string; statut: string; net: number | null; versement_montant: number | null }>(
      (debut, fin) => supabase.from("rapports_gestion").select("id, mandat_id, mois, statut, net, versement_montant", { count: "exact" })
        .eq("organization_id", orgId).order("mois", { ascending: false }).order("id").range(debut, fin),
      (r) => r.id
    ),
    // Les totaux se calculent en base sur tout le journal (hors dépôt de
    // garantie et paires contre-passées) — le journal affiché, lui, reste
    // paginé à LIGNES_JOURNAL lignes.
    supabase.rpc("totaux_ecritures", {
      p_org: orgId,
      p_lots: portefeuille ? Array.from(portefeuille) : null,
    }),
    // La balance d'ouverture déjà reprise : le lien vers la reprise mènerait
    // à un écran qui la refuse (24/09). Lecture non bloquante — en échec, le
    // lien reste proposé, et la page de reprise dit elle-même où l'on en est.
    !estProprietaire && role === "admin_agence"
      ? supabase
          .from("reprises_portefeuille")
          .select("basculee_le, date_bascule")
          .eq("organization_id", orgId)
          .eq("statut", "basculee")
          .order("cree_le", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: null }),
  ]);

  // Un échec de lecture ne doit pas se déguiser en journal vide (audit 09/09).
  // Ici, aucune des sept lectures n'est décorative : sans les totaux, les
  // tuiles afficheraient 0 € ; sans les clôtures, un mois figé se laisserait
  // annuler ; sans les lots, une écriture se saisirait hors de tout rapport de
  // gestion. On nomme ce qui a échoué plutôt que de montrer un livre neuf.
  const lecturesEnEchec = [
    erreurEcritures && "le journal des écritures",
    erreurTotaux && "les totaux du livre",
    erreurClotures && "les mois déjà clôturés",
    erreurLots && "la liste des lots",
    erreurBiens && "la liste des biens",
    erreurMandats && "les mandats de gestion",
    erreurRapports && "les rapports de gestion",
  ].filter((x): x is string => Boolean(x));

  if (lecturesEnEchec.length > 0) {
    return (
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
        {/* Le retour « ← Page d'arrivée » se lit au-dessus du titre, comme sur les autres sous-pages. */}
        {estProprietaire && <Link href={`${base}/loyers#operations`} className="lien-discret inline-flex min-h-11 items-center">← Finances</Link>}
        <div className="entete-page">
          <TitreEcran rubrique={estProprietaire ? "finances" : "compta"}>{titreComptabilite(role, estProprietaire)}</TitreEcran>
        </div>
        <div className="err" role="alert">
          <p className="font-medium">
            {lecturesEnEchec.length > 1
              ? "Plusieurs lectures ont échoué"
              : "Une lecture a échoué"}{" "}
            : {lecturesEnEchec.join(", ")}.
          </p>
          <p className="mt-1">
            Ce n’est pas un livre vide : c’est la lecture qui n’a pas abouti. Les
            montants ne sont donc pas affichés — un total calculé sur une lecture
            incomplète serait faux. Rechargez la page dans un instant, et ne
            saisissez rien sur la foi de cet écran.
          </p>
        </div>
      </main>
    );
  }

  // D23 (PRO2-21) : une écriture née du règlement déclaré d'une facture d'intervention se dit telle au journal, et se
  // retire depuis la fiche de l'incident (jamais seule ici). Le lien est porté par la table des règlements, lue par la
  // politique de l'organisation ; en échec de lecture, les lignes restent affichées sans la mention (la base refuse de
  // toute façon la contre-écriture depuis le journal : l'écran ne peut pas désaccorder le journal de la facture).
  const identifiantsEcritures = ((ecritures ?? []) as Ecriture[]).map((e) => e.id);
  const { data: reglementsFactures } = identifiantsEcritures.length > 0
    ? await supabase
        .from("intervention_facture_reglements")
        .select("ecriture_id, facture:intervention_factures(numero)")
        .eq("organization_id", orgId)
        .in("ecriture_id", identifiantsEcritures)
    : { data: null };
  const factureDeLEcriture = new Map<string, string>();
  for (const r of (reglementsFactures ?? []) as { ecriture_id: string; facture: { numero: string } | { numero: string }[] | null }[]) {
    const numero = Array.isArray(r.facture) ? r.facture[0]?.numero : r.facture?.numero;
    if (numero) factureDeLEcriture.set(r.ecriture_id, numero);
  }

  // Portefeuille : seules les écritures rattachées à un de mes lots comptent
  // (une écriture sans lot reste une affaire d'agence).
  const toutesLesLignes = ((ecritures ?? []) as Ecriture[]).map((e) => ({ ...e, reglement_facture: factureDeLEcriture.get(e.id) ?? null }));
  const lignes = toutesLesLignes.filter((e) => dansPortefeuille(e.lot_id));
  // La base a rendu une page pleine : il y a (très probablement) plus ancien
  // derrière. Le dire, sinon le journal passe pour complet.
  const journalTronque = toutesLesLignes.length >= LIGNES_JOURNAL;
  const taillePage = 20;
  const nombrePages = Math.max(1, Math.ceil(lignes.length / taillePage));
  const numeroDemande = typeof recherche.page === "string" ? Number(recherche.page) : 1;
  const pageJournal = Number.isSafeInteger(numeroDemande)
    ? Math.min(nombrePages, Math.max(1, numeroDemande)) : 1;
  const nomsDesLots = new Map((lots ?? []).map((lot) => [lot.id, lot.nom]));
  const lignesPage = lignes.slice((pageJournal - 1) * taillePage, pageJournal * taillePage).map((e) => {
    const lien = Array.isArray(e.lien_fourniture) ? e.lien_fourniture[0] : e.lien_fourniture;
    return {
      ...e,
      nomLotReparti: lien?.repartition_id && e.lot_id ? nomsDesLots.get(e.lot_id) : undefined,
    };
  });

  const t = (Array.isArray(totaux) ? totaux[0] : totaux) as
    | { recettes: number | string; depenses: number | string }
    | null;
  const recettes = Number(t?.recettes ?? 0);
  const depenses = Number(t?.depenses ?? 0);
  const moisClotures = new Set(((clotures ?? []) as { mois: string }[]).map((c) => c.mois.slice(0, 7)));
  const moisCourant = aujourdhuiParis().slice(0, 7);
  const anneeCourante = moisCourant.slice(0, 4);
  const mandats: MandatCompta[] = (
    (mandatsRaw ?? []) as {
      id: string;
      etat: string;
      agent_account_id: string | null;
      mandant:
        | { nom: string; prenom: string | null }
        | { nom: string; prenom: string | null }[]
        | null;
    }[]
  )
    // Agent avec portefeuille : uniquement les mandats qui lui sont confiés.
    .filter((m) => !portefeuille || m.agent_account_id === user.id)
    .map((m) => {
      // Jointure to-one : PostgREST renvoie un objet (le typage générait un
      // tableau — le nom du mandant s'affichait « — »). On accepte les deux.
      const p = Array.isArray(m.mandant) ? m.mandant[0] : m.mandant;
      return { id: m.id, etat: m.etat, mandant_nom: p ? nomComplet(p) : "—" };
    });

  // Le lot d'une écriture, choisi par son nom complet (bien — lot) ; un agent
  // ne saisit que dans son portefeuille.
  const lotsEcriture = (
    (lots ?? []) as {
      id: string;
      nom: string;
      bien: { nom: string | null } | { nom: string | null }[] | null;
    }[]
  )
    .filter((l) => dansPortefeuille(l.id))
    .map((l) => {
      const b = Array.isArray(l.bien) ? l.bien[0] : l.bien;
      return { id: l.id, nom: b?.nom ? `${b.nom} — ${l.nom}` : l.nom };
    });

  // Repère de tête : où en est la comptabilité — clôtures triées du plus récent
  const dernierCloture = [...moisClotures][0];
  const repriseFaite = ((reprisesBasculees ?? []) as {
    basculee_le: string | null;
    date_bascule: string | null;
  }[])[0];

  // Quittancement du mois (maquette v3) : le mois courant, ou à défaut le
  // dernier mois qui porte des appels (en début de mois, les échéanciers ne
  // sont pas toujours régénérés).
  //
  // Le repli sur le mois précédent ne vaut QUE pour un mois vraiment vide : si
  // la lecture échoue, replier afficherait le mois d'avant comme s'il était
  // l'actualité. L'échec se dit, il ne se contourne pas.
  // Le quittancement se lit par le chargeur partagé avec « Loyers & charges »
  // (audit du 20/09) : ici, l'admin n'en voit plus que le résumé.
  const quittancement = await chargerQuittancementDuMois(supabase, orgId, dansPortefeuille);
  const moisQuittancement = quittancement.mois;
  const lignesQuittancement = quittancement.lignes;
  const erreurQuittancement = quittancement.error;

  const resumeDuLivre = <>
      <div className="flex flex-wrap items-center gap-x-1">
        <h2 className="font-heading text-base font-medium">Totaux du livre</h2>
        <InfoContextuelle libelle="Ce que comptent ces totaux">
          Tout le livre depuis son ouverture, hors dépôts de garantie et écritures annulées. Le total couvre aussi les opérations en dehors du mois en cours et du journal affiché.
        </InfoContextuelle>
      </div>
      <div className="grille-kpi">
        <div className="kpi vert">
          <span className="eyebrow">Recettes</span>
          <span className="chiffre montant mt-1 block">{eur(recettes)}</span>
          <span className="block text-xs text-muted-foreground">depuis l’origine</span>
        </div>
        <div className="kpi">
          <span className="eyebrow">Dépenses</span>
          <span className="chiffre montant mt-1 block">{eur(depenses)}</span>
          <span className="block text-xs text-muted-foreground">depuis l’origine</span>
        </div>
        <div className="kpi">
          <span className="eyebrow">Net</span>
          <span className="chiffre montant mt-1 block">{eur(recettes - depenses)}</span>
          <span className="block text-xs text-muted-foreground">recettes moins dépenses</span>
        </div>
      </div>

      {/* Quittancement du mois : les gestes (encaisser, envoyer, relancer) sont
          sur « Loyers & charges » depuis le 20/09 — pour TOUS les rôles
          (25/09). L'agent gardait ici le bloc complet (« Encaisser 400 € »,
          « Envoyer 1 reçu ») : le même geste à deux endroits, alors que
          « Loyers & charges » est revenu dans son menu le 24/09. La carte
          renvoie, comme chez l'admin. */}
      {erreurQuittancement ? (
        <Card>
          <CardContent className="pt-5">
            <p className="err mb-0" role="alert">
              Impossible de lire le quittancement du mois — ce n’est pas un mois
              sans appels de loyer, c’est une lecture qui a échoué. Les
              encaissements du mois restent accessibles depuis chaque bail.
            </p>
          </CardContent>
        </Card>
      ) : (
        // TOUTE LA CARTE MÈNE À « LOYERS & CHARGES » (24/09) : elle n'a qu'une
        // destination, et seul son bouton se cliquait — titre, phrase et blanc
        // de la carte étaient une zone morte. Le bouton plein, seul de la
        // page, était de plus une simple navigation : il devient l'affordance
        // discrète d'une carte entièrement cliquable (survol : `a:hover >
        // [data-slot=card]`).
        <Link href={`${base}/loyers`} className="block rounded-[var(--rayon-carte)]">
          <Card>
            <CardHeader>
              <CardTitle>Quittancement {deElide(moisEnFrancais(moisQuittancement))}</CardTitle>
              {/* col-start-1 : sur téléphone, l'affordance passe sous la phrase
                  et la phrase reste sous le titre (sinon la grille la logeait
                  dans la colonne de droite, à côté du titre). */}
              <CardDescription className="col-start-1">
                {lignesQuittancement.length === 0
                  ? "Aucun appel de loyer ce mois-ci"
                  : (() => {
                      const regles = lignesQuittancement.filter(
                        (l) => Number(l.montant_couvert) >= Number(l.montant_du)
                      ).length;
                      return `${regles} sur ${lignesQuittancement.length} réglé${regles > 1 ? "s" : ""} en entier`;
                    })()}

              </CardDescription>
              <CardAction className="max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-3 max-sm:justify-self-start">
                <span className="lien-discret">Loyers et charges →</span>
              </CardAction>
            </CardHeader>
          </Card>
        </Link>
      )}

  </>;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-[1.125rem] p-4 sm:p-7">
      <div>
        {/* La marge sous l'en-tête est celle de `.entete-page`, commune à
            l'espace : plus de mb-4 / mb-6 posés page par page (24/09). */}
        {estProprietaire && <Link href={`${base}/loyers#operations`} className="lien-discret inline-flex min-h-11 items-center">← Finances</Link>}
        <div className="entete-page">
          <TitreEcran rubrique={estProprietaire ? "finances" : "compta"}>{titreComptabilite(role, estProprietaire)}</TitreEcran>
          <span className="mono-discret">
            {portefeuille ? "Mon portefeuille · " : ""}
            {dernierCloture ? `${moisEnFrancais(dernierCloture)} clôturé · ` : ""}
            {moisEnFrancais(moisCourant)} ouvert
          </span>
        </div>
        {/* Lot C du visuel (17/12) : les passages vers les autres pages de la comptabilité forment une rangée de liens
            soulignés, tous au même corps et sans flèche. Avant : des textes bleus de 12 px, deux fléchés et soulignés, deux
            non. Pas en boutons : juste au-dessus des onglets, ils s'y seraient confondus. */}
        <div className="mt-2 flex flex-wrap gap-x-5">
          {estProprietaire && !traverseeLectureSeule &&
            <Link className={LIEN_PASSAGE} href={`${base}/comptabilite/rapprochement`}>Rapprocher un relevé bancaire</Link>}
          {!traverseeLectureSeule && (role === "admin_agence" || role === "proprietaire_direct") &&
            <Link className={LIEN_PASSAGE} href={`${base}/comptabilite/generale`}>Comptabilité générale</Link>}
          {!estProprietaire && !traverseeLectureSeule && role === "admin_agence" &&
            <Link className={LIEN_PASSAGE} href={`${base}/comptabilite/fonds-mandants`}>Fonds mandants</Link>}
          {/* La reprise des comptes ne concerne qu'une agence qui arrive avec un
              portefeuille : on la propose au responsable, et on ne l'affiche plus
              une fois la balance d'ouverture passée — la mention la remplace. */}
          {!estProprietaire && role === "admin_agence" && !repriseFaite &&
            <a href={`${base}/comptabilite/reprise`} className={LIEN_PASSAGE}>
              Reprendre la comptabilité — balance d’ouverture
            </a>}
          {/* S9a : seul le propriétaire direct bénéficie de l'aide fiscale */}
          {estProprietaire &&
            <a href={`${base}/comptabilite/fiscal`} className={LIEN_PASSAGE}>
              Récapitulatif fiscal {anneeCourante} (déclaration 2044)
            </a>}
        </div>
        {!estProprietaire && role === "admin_agence" && repriseFaite && (
          <p className="mt-2 text-sm text-muted-foreground">
            Balance d’ouverture reprise le{" "}
            {formaterDate(repriseFaite.basculee_le ?? repriseFaite.date_bascule ?? "")}.
          </p>
        )}
      </div>

      <nav aria-label="Comptabilité" className="flex flex-wrap gap-2 border-b border-border pb-3">
        {vues.map((v) => (
          <Link key={v.id} href={hrefVue(v.id)} aria-current={vue === v.id ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-[var(--rayon-bouton)] px-4 py-2 text-sm font-semibold transition-colors ${vue === v.id
              ? "bg-primary text-primary-foreground" : "border border-[var(--filet)] bg-card text-foreground hover:bg-[var(--survol)]"}`}>
            {v.libelle}
          </Link>
        ))}
      </nav>

      {vue === "controle" && (
        <Suspense fallback={<p role="status">Vérification des loyers en cours…</p>}>
          <ControleLoyers orgId={orgId} base={base} lots={lotsEcriture} />
          <ControleSci orgId={orgId} base={base} />
        </Suspense>
      )}

      {vue === "journal" && <>
      {/* Solde en tuiles KPI (maquette) — même motif que le tableau de bord.
          Ces trois chiffres portent TOUT le livre depuis son ouverture : lus
          comme le mois en cours, ils faisaient croire à un mois énorme. La
          portée se lit maintenant sous chaque chiffre. */}
      {/* Recettes en vert, comme le « +montant » du journal ; dépenses en
          neutre : `.kpi.or` et `.kpi.bleu` rendaient la même tuile pour deux
          quantités opposées (24/09). */}
      {estProprietaire ? <details className="rounded-lg border border-border p-4">
        <summary className="min-h-11 cursor-pointer font-medium">Totaux du livre depuis l’origine et suivi des loyers</summary>
        <div className="mt-4 space-y-4">{resumeDuLivre}</div>
      </details> : resumeDuLivre}

      </>}
      {vue === "saisie" && (
      <Card>
        <CardHeader>
          <CardTitle>Saisir une écriture</CardTitle>
          <CardDescription>
            Deux dates : celle de la pièce justificative, et celle à laquelle
            l’écriture compte (son mois comptable).
            {estProprietaire
              ? " Les loyers encaissés s’inscrivent tout seuls."
              : " Les honoraires, eux, se créent tout seuls à chaque encaissement de loyer."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <FormulaireEcriture
            orgId={orgId}
            lots={lotsEcriture}
            estProprietaire={estProprietaire}
            estAgent={role === "agent"}
          />
          <details className="rounded-lg border border-border p-3">
            <summary className="min-h-11 cursor-pointer content-center py-2 text-sm font-medium">
              Répartir une dépense entre plusieurs lots
            </summary>
            <FormulaireVentilation
              orgId={orgId}
              biens={(biens ?? []) as { id: string; nom: string }[]}
            />
          </details>
        </CardContent>
      </Card>
      )}

      {/* LA CLÔTURE A SA PROPRE CARTE (24/09). Le geste le plus lourd de la
          page — irréversible — était posé sans titre au fond de « Saisir une
          écriture ». Elle vient juste avant les rapports qu'elle débloque.
          C'est un geste d'admin : la base la refuse à l'agent. */}
      {vue === "cloture" && role !== "agent" && (
        <Card>
          <CardHeader>
            <CardTitle>Clôturer un mois</CardTitle>
            <CardDescription>
              {estProprietaire
                ? "Fige les écritures du dernier mois révolu ; irréversible. Recommandé, jamais imposé."
                : "Fige les écritures du dernier mois révolu et débloque ses rapports de gestion ; irréversible."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <FormulaireCloture orgId={orgId} moisCourant={moisCourant} />
            <p className="text-xs text-muted-foreground">
              {moisClotures.size > 0
                ? `Mois déjà clôturés : ${[...moisClotures].map(moisEnFrancais).join(", ")}`
                : "Aucun mois clôturé pour l’instant."}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Un rapport se rend à un mandant : le propriétaire direct n'en a pas */}
      {vue === "rapports" && !estProprietaire && (
      <Card>
        <CardHeader>
          <CardTitle>Rapports de gestion</CardTitle>
          <CardDescription>
            Un compte rendu par propriétaire et par mois, une fois le mois clôturé.
            Relisez le PDF puis validez son envoi. La copie validée est conservée ;
            vous pouvez réessayer l’e-mail sans modifier le rapport. Le versement reste suivi séparément.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RapportsGestion
            orgId={orgId}
            mandats={mandats}
            rapports={(rapports ?? []) as RapportCompta[]}
            moisCourant={moisCourant}
            moisClotures={[...moisClotures]}
            peutCloturer={role !== "agent"}
          />
        </CardContent>
      </Card>
      )}

      {vue === "journal" && (
      <Card>
        <CardHeader>
          <div className="entete-carte !mb-0">
            <CardTitle>Journal</CardTitle>
            {/* Deux portées : l'année en cours, celle que l'agent demande neuf
                fois sur dix, et la totalité pour l'expert-comptable. Un journal
                vide n'a rien à exporter : pas de lien vers un fichier vide
                (24/09). */}
            {lignes.length > 0 && (
              <span className="flex items-center gap-3">
                <a
                  href={`${base}/comptabilite/export?du=${anneeCourante}-01-01&au=${anneeCourante}-12-31`}
                  className="lien-discret py-2 sm:py-0"
                >
                  Exporter {anneeCourante}
                </a>
                <a
                  href={`${base}/comptabilite/export`}
                  className="lien-discret py-2 sm:py-0"
                >
                  Tout exporter
                </a>
              </span>
            )}
          </div>
          {/* Le journal s'arrêtait à 200 lignes sans le dire : un livre de
              trois ans passait pour complet. Et pour un agent, le plafond
              s'applique AVANT son portefeuille — sa page en montre encore
              moins. Les deux se disent. */}
          <CardDescription>
            {journalTronque
              ? portefeuille
                ? `Les écritures de votre portefeuille parmi les ${LIGNES_JOURNAL} plus récentes de l’agence. Le livre en contient davantage : l’export porte tout votre portefeuille.`
                : `Les ${LIGNES_JOURNAL} écritures les plus récentes, de la plus récente à la plus ancienne. Le livre en contient davantage : l’export les porte toutes.`
              : portefeuille
                ? "Les écritures de votre portefeuille, de la plus récente à la plus ancienne."
                : "Toutes les écritures, de la plus récente à la plus ancienne."}{" "}
            La date affichée est celle où l’écriture compte (son mois comptable) ; « pièce » désigne le justificatif et sa date.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {lignes.length === 0 ? (
            <div className="vide-guide">
              <p className="titre">Aucune écriture pour l’instant</p>
              <p className="explication">
                Les encaissements alimentent automatiquement le journal.
                <Link href={hrefVue("saisie")} className="mt-2 block font-medium text-primary underline">Ajouter une écriture</Link>
              </p>
            </div>
          ) : (
            <>
            {/* Sous sm, le journal passe en lignes empilées : montant et
                annulation restent à portée sans défilement horizontal. */}
            <ul className="space-y-3 sm:hidden">
              {lignesPage.map((e) => {
                const clot = moisClotures.has(e.date_imputation.slice(0, 7));
                return (
                  <li
                    key={e.id}
                    className="space-y-1 border-b border-border pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="mono-discret">{formaterDate(e.date_imputation)}</span>
                      <span
                        className={`montant font-medium whitespace-nowrap ${e.sens === "recette" ? "text-success" : ""}`}
                      >
                        {e.sens === "recette" ? "+" : "−"}
                        {eur(e.montant)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="puce puce-grise">{libelleCategorie(e.categorie)}</span>
                      {e.contre_ecriture_de && (
                        <span className="text-xs text-muted-foreground">annulation</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {e.libelle ? `${e.libelle} · ` : ""}
                      pièce {formaterDate(e.date_piece)}
                      {e.systeme ? " · créée automatiquement" : ""}
                      {e.reglement_facture && !e.contre_ecriture_de ? ` · née du règlement de la facture n° ${e.reglement_facture}` : ""}
                      {e.nomLotReparti && <span className="block font-medium text-foreground">Lot {e.nomLotReparti}</span>}
                    </p>
                    {!annulationHorsJournal(e) && !clot && (
                      <BoutonContre orgId={orgId} ecritureId={e.id} />
                    )}
                    {!e.contre_ecriture_de && annulationHorsJournal(e) && !clot && (
                      <p className="text-xs text-muted-foreground">{annulationHorsJournal(e)}</p>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="tableau-defilant hidden sm:block">
              <table className="tableau">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Catégorie</th>
                    <th>Libellé</th>
                    <th className="nombre">Montant</th>
                    <th>
                      <span className="sr-only">Annulation</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lignesPage.map((e) => {
                    const clot = moisClotures.has(e.date_imputation.slice(0, 7));
                    return (
                      <tr key={e.id}>
                        <td className="mono-discret whitespace-nowrap">
                          {formaterDate(e.date_imputation)}
                        </td>
                        <td>
                          <span className="puce puce-grise">{libelleCategorie(e.categorie)}</span>
                        </td>
                        <td className="text-xs text-muted-foreground">
                          {/* Sans libellé, la ligne commençait par un point médian orphelin. */}
                          {e.libelle ? `${e.libelle} · ` : ""}
                          pièce {formaterDate(e.date_piece)}
                          {e.systeme ? " · créée automatiquement" : ""}
                          {e.reglement_facture && !e.contre_ecriture_de ? ` · née du règlement de la facture n° ${e.reglement_facture}` : ""}
                          {e.nomLotReparti && <span className="block font-medium text-foreground">Lot {e.nomLotReparti}</span>}
                        </td>
                        <td
                          className={`nombre montant font-medium ${e.sens === "recette" ? "text-success" : ""}`}
                        >
                          {e.sens === "recette" ? "+" : "−"}
                          {eur(e.montant)}
                        </td>
                        <td className="text-right">
                          {!annulationHorsJournal(e) && !clot && (
                            <BoutonContre orgId={orgId} ecritureId={e.id} />
                          )}
                          {e.contre_ecriture_de && (
                            <span className="text-xs text-muted-foreground whitespace-nowrap">annulation</span>
                          )}
                          {/* Audit 27/09 : une écriture née d'un encaissement
                              s'annule avec lui, depuis le bail — le journal ne
                              propose plus un bouton qui le désaccorderait des
                              loyers. */}
                          {!e.contre_ecriture_de && annulationHorsJournal(e) && !clot && (
                            <span className="text-xs text-muted-foreground">{annulationHorsJournal(e)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {nombrePages > 1 && <nav aria-label="Pages du journal" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
              {pageJournal > 1 ? <Link className="inline-flex min-h-11 items-center text-primary underline" href={`${hrefVue("journal")}&page=${pageJournal - 1}`}>Précédent</Link> : <span />}
              <span>Page {pageJournal} sur {nombrePages}</span>
              {pageJournal < nombrePages ? <Link className="inline-flex min-h-11 items-center text-primary underline" href={`${hrefVue("journal")}&page=${pageJournal + 1}`}>Suivant</Link> : <span />}
            </nav>}
            </>
          )}
          <details className="mt-4 text-sm text-muted-foreground">
            <summary className="min-h-11 cursor-pointer content-center py-2">Corriger une écriture</summary>
            <p>Une écriture ne se modifie pas. Son annulation crée une écriture liée et conserve l’historique.</p>
          </details>
        </CardContent>
      </Card>
      )}
    </main>
  );
}
