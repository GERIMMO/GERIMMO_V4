import { InfoContextuelle } from "@/components/info-contextuelle";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { notFound } from "next/navigation";
import { verifierAccesEspace } from "@/lib/espace";
import { ROLES_RESPONSABLES, eur, formaterDate } from "@/lib/ged";
import { COLONNES, TYPES_SOLDE } from "@/lib/reprise-soldes";
import { FormulaireReprise } from "./formulaire-reprise";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Reprendre la comptabilité — ${MARQUE.nom}` };

/**
 * La reprise de portefeuille COMPTABLE (module 16 : balance d'ouverture à
 * écart zéro).
 *
 * L'import du parc, à côté, reprend les biens, les lots et les baux — pas
 * l'argent. Une agence qui bascule en cours d'exercice détient pourtant des
 * dépôts de garantie, des avances de locataires et des fonds de propriétaires
 * qu'elle ressaisissait jusqu'ici à la main, ligne par ligne, dans des écrans
 * qui n'étaient pas faits pour ça.
 */
export default async function PageRepriseComptable(
  props: PageProps<"/agence/[orgId]/comptabilite/reprise">
) {
  const { orgId } = await props.params;
  const { supabase, role, organisation, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // Une balance d'ouverture engage tout le portefeuille : elle appartient au
  // responsable. La base le revérifie (ouvrir_reprise, reprendre_soldes).
  if (!role || !ROLES_RESPONSABLES.includes(role)) notFound();

  // Ce qui a déjà été repris : une bascule est définitive, et la page doit le
  // dire avant qu'on en lance une seconde.
  const { data: reprises, error: erreurHistorique } = await supabase
    .from("reprises_portefeuille")
    .select("id, statut, date_bascule, tresorerie_annoncee, basculee_le, totaux")
    .eq("organization_id", orgId)
    .order("cree_le", { ascending: false })
    .limit(5);
  const passees = (reprises ?? []) as {
    id: string;
    statut: string;
    date_bascule: string | null;
    tresorerie_annoncee: string | null;
    basculee_le: string | null;
  }[];
  const basculee = passees.find((r) => r.statut === "basculee");
  // Audit palier 1 (P1-02) : une reprise ouverte (un contrôle déjà lancé) se retrouve ici, même après un
  // rechargement. Il n'y en a jamais qu'une à la fois, et c'est la plus récente (`ouvrir_reprise`).
  const ouverte = passees.find((r) => r.statut === "en_cours" || r.statut === "controle");
  const dateReprise = basculee ? basculee.basculee_le ?? basculee.date_bascule : null;
  // Audit du 02/12/2026 (PA-ERREUR-05) : un historique ILLISIBLE n'est pas un historique vide. Sans lui, la page ne sait
  // ni si une balance a déjà basculé (une bascule est définitive), ni si un contrôle est ouvert : elle le dit, ne propose
  // aucun geste sur cette foi, et offre de relire. La lecture revenue, la reprise existante réapparaît telle quelle.
  const historiqueIllisible = Boolean(erreurHistorique);

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-7">
      {/* L'en-tête standard des sous-pages (24/09) : le retour au-dessus du
          titre, libellé du titre de la page qu'il rouvre (comme « ← lot » sur
          les fiches), puis le titre, sa mention et le filet de
          `.entete-page` — le Récapitulatif fiscal fait de même. */}
      <div>
        <Link
          href={`${base}/comptabilite`}
          className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline"
        >
          {/* Le mot du menu (audit 27/09), et 44 px au doigt. */}
          ← {organisation.type === "proprietaire_direct" ? "Livre recettes-dépenses" : "Livre de comptes et rapports de gestion"}
        </Link>
        <div className="entete-page">
          {/* Lot E du visuel (17/12) : la reprise ne concerne qu’une agence ; « mes comptes » parlait comme un propriétaire. */}
          <TitreEcran rubrique="finances">Reprendre la comptabilité</TitreEcran>
          <div className="flex flex-wrap items-center gap-x-1">
            <span className="mono-discret">
              Balance d’ouverture ·{" "}
              {historiqueIllisible
                ? "historique indisponible"
                : dateReprise ? `reprise le ${formaterDate(dateReprise)}` : "aucune reprise"}
            </span>
            <InfoContextuelle libelle="Qu’est-ce qu’une balance d’ouverture ?">
              Elle recense, au jour où vos comptes passent dans {MARQUE.nom}, les dépôts de garantie, soldes des locataires, provisions de charges et fonds des propriétaires détenus par {organisation.name}.
            </InfoContextuelle>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">Saisissez une ligne par solde et vérifiez que le total correspond à votre trésorerie.</p>
      </div>

      {historiqueIllisible && (
        <div role="alert" className="err">
          <p className="font-medium">L’historique de vos reprises n’a pas pu être lu.</p>
          <p className="mt-1">
            Une reprise a peut-être déjà été faite ou un contrôle est peut-être en cours. Rechargez la page pour rétablir l’accès au contrôle et à la bascule.
          </p>
          <Link
            href={`${base}/comptabilite/reprise`}
            className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >
            Réessayer
          </Link>
        </div>
      )}

      {basculee && (
        <div role="status" className="loc-carte space-y-1 text-sm">
          <p>
            <b className="font-semibold">Une balance a déjà été reprise</b> le{" "}
            {formaterDate(basculee.basculee_le ?? basculee.date_bascule ?? "")}, pour {eur(basculee.tresorerie_annoncee)}.
          </p>
          <p>La reprise est définitive. Pour corriger les montants, ajoutez des lignes de correction dans le livre de comptes.</p>
        </div>
      )}

      <section className="loc-carte">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">1. Le gabarit</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Indiquez sur chaque ligne le type de solde, le montant, la personne concernée et qui détient l’argent.
          Utilisez ce modèle ou l’export de votre outil actuel.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Les en-têtes sont reconnus avec ou sans accents et majuscules. Les colonnes inconnues sont ignorées.</p>
        {/* Le gabarit est un exemple : bouton secondaire. Le geste qui fait
            avancer le parcours, « Contrôler la balance », porte le plein
            (24/09). */}
        <a href={`${base}/comptabilite/reprise/modele`} className="btn-secondaire mt-3">
          Télécharger le gabarit
        </a>

        {/* Ces quatre mots sont des VALEURS à recopier dans la colonne
            « type », pas des titres : l'amorce le dit et la police de code le
            montre. Code au-dessus de sa description sur téléphone, colonne
            alignée sur bureau (24/09). */}
        <p className="mt-4 text-sm">
          Dans la colonne <code className="mono-discret sans-majuscules">type</code>,
          écrivez l’un de ces quatre mots, tel quel :
        </p>
        <dl className="mt-2 space-y-2 text-[length:var(--pas-mention)]">
          {TYPES_SOLDE.map(([cle, quoi]) => (
            <div key={cle} className="grid gap-x-3 sm:grid-cols-[10rem_1fr]">
              <dt>
                <code className="mono-discret sans-majuscules text-[var(--corps)]">{cle}</code>
              </dt>
              <dd className="text-muted-foreground">{quoi}</dd>
            </div>
          ))}
        </dl>

        {/* Ouvert, et non plus replié derrière « Les colonnes, une par une » :
            c'est ce qu'il faut lire pour préparer le fichier (24/09). */}
        {/* DES-A-03 : sous les <h2> de cette page, un <h3> (le <h4> sautait un niveau) ; `!` garde les 14 px et l'interlettrage du <h4>
            d'origine, que les règles de `h3` (prestige.css, base) lui retireraient. */}
        <h3 className="mt-5 !text-sm font-semibold !tracking-normal text-[var(--encre)]">Les colonnes du fichier</h3>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-[length:var(--pas-mention)] text-muted-foreground sm:grid-cols-2">
          {COLONNES.map(([cle, libelle, requise]) => (
            <li key={cle}>
              <span className={requise ? "font-medium text-[var(--corps)]" : ""}>
                {/* Le libellé de la colonne « type » énumère les quatre codes
                    (il sert aussi d'en-tête au gabarit CSV) : ici, la liste
                    juste au-dessus les donne déjà. */}
                {cle === "type" ? "Type — l’une des quatre natures ci-dessus" : libelle}
              </span>
              {requise && <span className="text-[var(--destructive)]"> — obligatoire</span>}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[length:var(--pas-mention)] text-muted-foreground">
          Le locataire se retrouve par son e-mail, ou par le nom de son lot (et
          de son bien). Le propriétaire, par son e-mail. Un dépôt exige son
          détenteur : sans lui, personne ne sait qui le rendra.
        </p>
      </section>

      <section className="loc-carte">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">2. Le contrôle, puis la bascule</h2>
        </div>
        <div className="mt-1 mb-4 space-y-1 text-sm text-muted-foreground">
          <p>Le contrôle indique ce qui sera repris, ligne par ligne, sans modifier vos comptes.</p>
          <p>Vous pouvez valider la reprise quand le total des lignes correspond à la trésorerie annoncée.</p>
        </div>
        {historiqueIllisible ? (
          <p className="text-sm text-muted-foreground">
            Le contrôle et la bascule s’ouvriront quand l’historique de vos reprises aura pu être lu.
          </p>
        ) : <FormulaireReprise
          orgId={orgId}
          ouverte={ouverte ? {
            id: ouverte.id,
            dateBascule: ouverte.date_bascule ? ouverte.date_bascule.slice(0, 10) : null,
            tresorerie: ouverte.tresorerie_annoncee === null ? null : Number(ouverte.tresorerie_annoncee),
          } : null}
        />}
      </section>

      {/* Les conséquences les plus lourdes de la reprise ne sont pas des
          mentions légales : elles quittent le 12 px gris hors carte pour une
          carte lisible (24/09). L'irréversibilité de la bascule, elle, se dit
          dans la carte 2, au-dessus du bouton « Basculer » — là où l'on clique. */}
      <section className="loc-carte space-y-2 text-sm">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">À savoir avant de basculer</h2>
        </div>
        <p><b>Une dette de locataire figure dans la balance.</b> Elle est signalée pour que vous puissiez la traiter dans les relances.</p>
        <p>La reprise ne crée aucun appel de loyer ni quittance pour ces périodes passées.</p>
        <p>
          <b>Un dépôt détenu par le propriétaire</b> est enregistré lui aussi,
          mais n’entre pas dans votre trésorerie : vous ne l’avez pas.
        </p>
      </section>
    </main>
  );
}
