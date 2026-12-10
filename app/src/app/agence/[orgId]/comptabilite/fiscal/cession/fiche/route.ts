import { assemblerPage, echapper, eur, formaterDateFr, Fusion, tableau, titre } from "@/lib/documents/gabarit";
import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { lignesCession, lireCessionImmobiliere } from "@/lib/plus-value-immobiliere";

const prive = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: prive });

export async function POST(requete: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule
    || requete.headers.get("origin") !== new URL(requete.url).origin) return refus("Accès refusé.", 403);
  let formulaire: FormData;
  try { formulaire = await requete.formData(); } catch { return refus("Impossible de lire la saisie.", 400); }
  const { saisie, calcul, erreur } = lireCessionImmobiliere(formulaire);
  if (!saisie || !calcul) return refus(erreur ?? "Impossible de calculer la plus-value.", 400);
  const annee = saisie.vente.slice(0, 4);
  const titreDocument = "Fiche de calcul de plus-value immobilière";
  const corps = [
    titre(titreDocument, echapper(saisie.reference), []),
    `<p>Acquisition le ${formaterDateFr(saisie.achat)}. Cession le ${formaterDateFr(saisie.vente)}. Détention de ${calcul.annees} années pleines.</p>`,
    `<p>Abattement pour durée de détention : ${calcul.tauxIR / 100} % pour l’impôt sur le revenu et ${calcul.tauxPS / 100} % pour les prélèvements sociaux.</p>`,
    calcul.exonerePetitPrix ? "<p>Exonération estimée pour prix de cession au plus égal à 15 000 €.</p>" : "",
    tableau([{ libelle: "Élément du calcul" }, { libelle: "Montant", droite: true }], lignesCession(saisie, calcul).map(
      ([libelle, montant]) => [echapper(libelle), eur(montant / 100)],
    )),
    "<p>Chiffrage indicatif établi à partir de la saisie. Remettez les justificatifs au notaire, qui établit la déclaration 2048-IMM.</p>",
  ].join("\n");
  try {
    const pdf = await rendrePdf(assemblerPage({ f: new Fusion(), titreDocument, corps, nomPied: "Fiche de calcul 2048-IMM", reference: `PVI-${annee}` }));
    return new Response(new Uint8Array(pdf), { headers: { ...prive, "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fiche-plus-value-${annee}.pdf"` } });
  } catch { return refus("Impossible de créer la fiche PDF. Réessayez depuis la page de calcul.", 503); }
}
