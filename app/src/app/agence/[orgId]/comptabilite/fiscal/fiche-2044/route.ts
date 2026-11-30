// FICHE 2044 PRÉREMPLIE (PDF) — 29/11/2026. Les mêmes lectures et le même calcul que l'écran « Préparer ma déclaration »
// (lib/fiscal-2044/donnees), refaits bien par bien ; la route refuse tout ce que l'écran n'affiche pas comme complet.
import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { aujourdhuiParis } from "@/lib/ged";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { phraseLimiteAtteinte } from "@/lib/lectures-fiscales";
import { assemblerLivreFiscal, lireColonnesImmeubles, lireLivreFiscal, lirePerimetreFiscal, verifierProprietairesFiche } from "@/lib/fiscal-2044/donnees";
import { calculerFiche2044, raisonFicheIndisponible } from "@/lib/fiscal-2044/fiche";
import { documentFiche2044 } from "@/lib/fiscal-2044/document";
import { millesime2044 } from "@/lib/fiscal-2044/lignes";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8" } });

export async function GET(req: Request, ctx: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await ctx.params;
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || traverseeLectureSeule) return refus("Accès refusé.", 403);
  const params = new URL(req.url).searchParams;
  const annee = lireAnneeExercice(params.get("annee"));
  const courante = Number(aujourdhuiParis().slice(0, 4));
  if (annee === null || annee > courante) return refus("Année invalide.", 400);
  const millesime = millesime2044(annee);
  const entite = params.get("entite") || undefined;
  if (entite && !estUuid(entite)) return refus("Propriétaire invalide.", 400);
  // « foyer=oui » : le propriétaire a confirmé que les détenteurs de l'espace forment un seul foyer fiscal (une seule 2044).
  const foyer = !entite && params.get("foyer") === "oui";

  const perimetre = await lirePerimetreFiscal(supabase, orgId, annee, undefined, entite);
  if (perimetre.entiteIntrouvable) return refus("Le propriétaire sélectionné n’a pas pu être vérifié.", 404);
  const cadre = await lireCadreFiscal(supabase, orgId, annee, perimetre.perimetre ?? undefined);
  if (cadre.erreur) return refus(cadre.erreur, 503);
  if (cadre.blocage2044) return refus(cadre.blocage2044, 409);

  const lecture = await lireLivreFiscal(supabase, orgId, annee, Boolean(entite));
  if (lecture.enEchec.length) return refus(`Aucune fiche n’est produite : ${lecture.enEchec.join(", ")} n’ont pas pu être lus. Réessayez dans un instant.`, 503);
  if (lecture.tronquees.length) return refus(`Aucune fiche n’est produite : ${phraseLimiteAtteinte(lecture.tronquees)}.`, 503);
  const assemblage = assemblerLivreFiscal(lecture, annee, perimetre.perimetre, undefined, entite);
  if (assemblage.taxeFonciereARattacher) return refus("Un avis de taxe foncière du patrimoine reste à rattacher à un bien : la fiche se remplit immeuble par immeuble.", 409);
  const { recap } = assemblage;
  const raison = raisonFicheIndisponible({ annee, anneeCouverte: Boolean(millesime), entite, foyer, nbDetenteurs: cadre.detenteurs.length, recap });
  if (raison || !millesime) return refus(raison ?? "Année non couverte.", 409);
  const personnes = new Set(entite ? [entite] : cadre.detenteurs.map(p => p.id));
  const controle = await verifierProprietairesFiche(supabase, orgId, annee, assemblage, personnes);
  if (controle) return refus(controle.erreur, controle.status);

  const lues = await lireColonnesImmeubles(supabase, orgId, annee, assemblage, lecture.lotsRows);
  if ("erreur" in lues) return refus(lues.erreur, lues.status);
  const fiche = calculerFiche2044(annee, lues.colonnes, recap.ventile);
  const noms = cadre.detenteurs.map(p => [p.prenom, p.nom].filter(Boolean).join(" "));
  const proprietaires = perimetre.entite?.nom ?? (foyer ? `foyer de ${noms.join(" et ")}` : noms.join(", "));
  try {
    const pdf = await rendrePdf(documentFiche2044(fiche, { millesime, proprietaires, recap, jour: aujourdhuiParis() }));
    return new Response(new Uint8Array(pdf), { headers: { ...entetes, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="fiche-2044-revenus-${annee}.pdf"` } });
  } catch {
    return refus("Le PDF n’a pas pu être préparé. Réessayez dans un instant.", 503);
  }
}
