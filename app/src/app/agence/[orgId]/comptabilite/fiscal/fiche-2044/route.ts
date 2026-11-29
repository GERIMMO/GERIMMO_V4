// FICHE 2044 PRÉREMPLIE (PDF) — 29/11/2026. Les mêmes lectures et le même calcul que l'écran « Préparer ma déclaration »
// (lib/fiscal-2044/donnees), refaits bien par bien ; la route refuse tout ce que l'écran n'affiche pas comme complet.
import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { aujourdhuiParis } from "@/lib/ged";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { phraseLimiteAtteinte } from "@/lib/lectures-fiscales";
import { assemblerLivreFiscal, lireLivreFiscal, lirePerimetreFiscal, recapitulatifsParBien } from "@/lib/fiscal-2044/donnees";
import { calculerFiche2044, raisonFicheIndisponible, type BienFiche } from "@/lib/fiscal-2044/fiche";
import { documentFiche2044 } from "@/lib/fiscal-2044/document";
import { millesime2044 } from "@/lib/fiscal-2044/lignes";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8" } });

type BienLu = { id: string; nom: string; address_line1: string | null; address_line2: string | null; postal_code: string | null; city: string | null };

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
  const raison = raisonFicheIndisponible({ annee, anneeCouverte: Boolean(millesime), entite, nbDetenteurs: cadre.detenteurs.length, recap });
  if (raison || !millesime) return refus(raison ?? "Année non couverte.", 409);

  // Les colonnes : les biens qui ont au moins un logement en location nue sur l'année (période confirmée), ou un montant.
  const nus = new Set(assemblage.lots.filter(l => assemblage.exercices.get(l.id)?.periodes.some(p => p.regime === "nu")).map(l => l.id));
  const parBien = recapitulatifsParBien(assemblage, lecture.lotsRows, annee)
    .map(b => ({ ...b, nbLocaux: b.lots.filter(l => nus.has(l.id)).length }))
    .filter(b => b.nbLocaux > 0 || b.recap.rubriques.some(r => r.montantQuotePart !== 0));
  if (!parBien.length) return refus(`Aucun logement en location nue en ${annee} : rien à reporter sur la déclaration n° 2044.`, 409);

  // Garde : la somme des colonnes redonne, à un centime près par immeuble, chaque rubrique de l'écran.
  for (const r of recap.rubriques) {
    const somme = parBien.reduce((s, b) => s + (b.recap.rubriques.find(x => x.code === r.code)?.montantQuotePart ?? 0), 0);
    if (Math.abs(somme - r.montantQuotePart) > 0.01 * parBien.length + 1e-9) return refus("Les montants par immeuble ne redonnent pas ceux du récapitulatif. Aucune fiche n’est produite ; signalez-le au support.", 503);
  }

  const lus = await supabase.from("biens").select("id,nom,address_line1,address_line2,postal_code,city").eq("organization_id", orgId).in("id", parBien.map(b => b.bienId));
  const biensLus = (lus.data ?? []) as BienLu[];
  if (lus.error || biensLus.length !== parBien.length) return refus("Les adresses des biens n’ont pas pu être lues. Réessayez dans un instant.", 503);
  const biens: BienFiche[] = parBien.map(b => {
    const l = biensLus.find(x => x.id === b.bienId)!;
    const adresse = [l.address_line1, l.address_line2, [l.postal_code, l.city].filter(Boolean).join(" ")].map(x => (x ?? "").trim()).filter(Boolean).join(", ");
    return { bienId: b.bienId, nom: l.nom, adresse, nbLocaux: b.nbLocaux, recap: b.recap };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  const fiche = calculerFiche2044(annee, biens, recap.ventile);
  const proprietaires = perimetre.entite?.nom ?? cadre.detenteurs.map(p => [p.prenom, p.nom].filter(Boolean).join(" ")).join(", ");
  try {
    const pdf = await rendrePdf(documentFiche2044(fiche, { millesime, proprietaires, recap, jour: aujourdhuiParis() }));
    return new Response(new Uint8Array(pdf), { headers: { ...entetes, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="fiche-2044-revenus-${annee}.pdf"` } });
  } catch {
    return refus("Le PDF n’a pas pu être préparé. Réessayez dans un instant.", 503);
  }
}
