import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TitreEcran } from "@/components/titre-ecran";
import { texteVeillePourPublic } from "@/lib/veille-public";
import { PUBLICS_VEILLE, sourceVeille } from "@/lib/veille-reglementaire";

export const REGLES_PAR_PAGE = 20;

export type PublicVeille = keyof typeof PUBLICS_VEILLE;
export type RegleAConnaitre = {
  id: string;
  titre: string;
  resume: string | null;
  action_conseillee: string | null;
  publics: string[];
  source_nom: string;
  source_url: string;
  application_le: string | null;
  valide_le: string | null;
};
type Recherche = Record<string, string | string[] | undefined>;

export function parametresRegles(recherche: Recherche, publicDuProfil: PublicVeille) {
  const pageBrute = typeof recherche.page === "string" ? Number.parseInt(recherche.page, 10) : 1;
  return { publicChoisi: publicDuProfil, page: Math.max(1, Math.min(1000, pageBrute || 1)) };
}

export function lienRegles(adresse: string, page = 1): string {
  return page > 1 ? `${adresse}?page=${page}` : adresse;
}

export async function lireRegles(supabase: SupabaseClient, publicChoisi: PublicVeille, page: number) {
  const { data, error, count } = await supabase
    .from("regulatory_watch_published")
    .select("id,titre,resume,action_conseillee,publics,source_nom,source_url,application_le,valide_le", { count: "exact" })
    .contains("publics", [publicChoisi])
    .order("valide_le", { ascending: false })
    .order("id")
    .range((page - 1) * REGLES_PAR_PAGE, page * REGLES_PAR_PAGE - 1);
  return { lignes: (data ?? []) as RegleAConnaitre[], total: count ?? 0, echec: Boolean(error) };
}

const jour = (date: string) => new Date(date).toLocaleDateString("fr-FR");
const phrases = new Intl.Segmenter("fr", { granularity: "sentence" });

export const SOUS_TITRE_REGLES: Record<PublicVeille, string> = {
  locataire: "Retrouvez ce qui change pour votre location.",
  bailleur: "Retrouvez ce qui change pour vos locations.",
  agence: "Retrouvez ce qui change pour les locations que vous gérez.",
  artisan: "Retrouvez ce qui change pour votre activité.",
};

function apercuRegle(texte: string) {
  const premiere = phrases.segment(texte.trim()).containing(0)?.segment.trim() ?? "";
  if (premiere.length <= 200) return premiere;
  const extrait = premiere.slice(0, 199);
  return `${extrait.slice(0, extrait.lastIndexOf(" ") > 0 ? extrait.lastIndexOf(" ") : extrait.length)}…`;
}

/** Corrige l’ancienne fiche de lancement, qui confondait les deux échéances. */
export function corrigerCalendrierFacturation(regle: RegleAConnaitre): RegleAConnaitre {
  if (!/^la facturation électronique est effective depuis le 1er septembre 2026[.!\s]*$/i.test(regle.titre.trim())) return regle;
  return {
    ...regle,
    titre: "Facturation électronique : le calendrier des PME et microentreprises",
    resume: "Pour les PME et microentreprises assujetties à la TVA, la réception est obligatoire depuis le 1er septembre 2026 et l’émission le sera à partir du 1er septembre 2027.",
    action_conseillee: "Choisissez une plateforme agréée pour recevoir vos factures et préparer leur émission.",
    application_le: null,
    source_nom: "le ministère de l’Économie",
    source_url: "https://www.economie.gouv.fr/tout-savoir-sur-la-facturation-electronique-pour-les-entreprises",
  };
}

export function ReglesAConnaitre({ adresse, accueil, libelleAccueil, publicChoisi, page, lignes, total, echec }: {
  adresse: string;
  accueil: string;
  libelleAccueil: string;
  publicChoisi: PublicVeille;
  page: number;
  lignes: RegleAConnaitre[];
  total: number;
  echec: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / REGLES_PAR_PAGE));
  return (
    <div className="space-y-5">
      <header className="entete-page">
        <div>
          <TitreEcran rubrique="regles">Les règles à connaître</TitreEcran>
          <p className="mt-2 text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">{SOUS_TITRE_REGLES[publicChoisi]}</p>
        </div>
      </header>

      {echec ? (
        <p role="alert" className="err">Les informations sont momentanément indisponibles. Rechargez dans un instant.</p>
      ) : lignes.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">Aucune nouvelle règle pour les {PUBLICS_VEILLE[publicChoisi].toLowerCase()} en ce moment.</p>
          <div className="geste"><Link className="btn-secondaire" href={accueil}>{libelleAccueil}</Link></div>
        </div>
      ) : lignes.map(ligne => {
        const regle = corrigerCalendrierFacturation(ligne);
        const source = sourceVeille(regle.source_url);
        const resume = regle.resume ? texteVeillePourPublic(regle.resume, regle.publics, publicChoisi, false) : "Consultez la source officielle pour connaître les conditions.";
        const apercu = apercuRegle(resume);
        const action = regle.action_conseillee ? texteVeillePourPublic(regle.action_conseillee, regle.publics, publicChoisi, true) : null;
        return (
          <article key={regle.id} className="loc-carte">
            <h2 className="text-xl font-semibold">{regle.titre}</h2>
            <p className="mt-3">{apercu}</p>
            <details className="mt-3 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              {apercu !== resume && <p className="mb-3 whitespace-pre-line">{resume}</p>}
              {action && <p className="whitespace-pre-line">{action}</p>}
              {regle.application_le && (
                <p className="mt-3">Application annoncée le {jour(`${regle.application_le}T12:00:00Z`)}.</p>
              )}
              {source && (
                <a className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4" href={source} target="_blank" rel="noreferrer">
                  Consulter {regle.source_nom}
                </a>
              )}
              {regle.valide_le && <p className="mt-1 text-muted-foreground">Information relue le {jour(regle.valide_le)}.</p>}
            </details>
          </article>
        );
      })}

      {(page > 1 || page < pages) && !echec && (
        <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm">
          {page > 1 ? <Link className="btn-secondaire min-h-11" href={lienRegles(adresse, page - 1)}>← Précédente</Link> : <span />}
          <span>Page {page} sur {pages}</span>
          {page < pages ? <Link className="btn-secondaire min-h-11" href={lienRegles(adresse, page + 1)}>Suivante →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
