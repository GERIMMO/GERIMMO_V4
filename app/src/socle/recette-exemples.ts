import "server-only";
import { verifierEnvironnement } from "../../scripts/deploiement/garde-environnement.mjs";
import { preparerQuittance } from "@/domaines/01-location/quittance";
import { jourParis } from "@/domaines/09-rendez-vous/rappels";
import { lireProposition } from "@/domaines/09-rendez-vous/reservation";

// La route n’existe que dans la recette isolée. Aucun paramètre de navigation
// et aucune identité de visiteur ne peuvent activer cet aperçu.
export function recetteDisponible(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL_ENV !== "preview" || env.VERCEL_TARGET_ENV !== "recette"
    || env.GERIMMO_PREPRODUCTION_VALIDEE !== "1") return false;
  try { return Boolean(verifierEnvironnement(env)); }
  catch { return false; }
}

// Petit document témoin suivant le modèle du PDF fictif des tests navigateur.
// Aucun texte libre. En R4, le serveur relit le montant et la référence de la mission.
export function factureExemple(euros: number, reference?: string) {
  if (reference !== undefined && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(reference)) {
    throw new Error("Référence invalide.");
  }
  const contenu = "BT /F1 16 Tf 42 752 Td (EXEMPLE FICTIF - SANS VALEUR) Tj 0 -48 Td " +
    (reference ? "(Intervention " + reference + ") Tj 0 -32 Td (" + euros.toFixed(2)
      : "(Remplacement du joint - " + euros) + " EUR TTC) Tj ET\n";
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + contenu.length + " >>\nstream\n" + contenu + "endstream",
  ];
  let pdf = "%PDF-1.7\n";
  let index = "xref\n0 6\n0000000000 65535 f \n";
  objets.forEach((objet,i) => {
    index += String(pdf.length).padStart(10,"0") + " 00000 n \n";
    pdf += (i+1) + " 0 obj\n" + objet + "\nendobj\n";
  });
  const fin = "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + pdf.length + "\n%%EOF\n";
  return Buffer.from(pdf + index + fin).toString("base64");
}

export function exemplesRecette(maintenant: Date) {
  const cible = { organisationId: "essai", bailId: "logement-fictif" };
  const personne = { compteId: "lou", organisationId: cible.organisationId, role: "locataire" as const };
  const droit = { compteId: personne.compteId, adhesion: { ...personne, statut: "active" as const },
    lien: { ...personne, bailId: cible.bailId } };
  const ref = { ...cible, appelId: "avril" };
  const terme = { ...ref, periode: "2026-04-01", du: "2026-04-01", au: "2026-04-30",
    loyerHcCentimes: 80000, chargesCentimes: 10000, montantDuCentimes: 90000 };
  const parties = { ...cible, bailleurs: ["Camille Exemple"], adresseBailleur: "1 rue de Test, Paris",
    locataires: ["Lou Démo"], adresseLogement: "2 rue de Test, Lille" };
  const avance = { ...ref, encaissementId: "essai-a", ordre: 1, datePaiement: "2026-04-03", montantCentimes: 30000 };
  const solde = { ...ref, encaissementId: "essai-b", ordre: 2, datePaiement: "2026-04-07", montantCentimes: 60000 };
  const partiel = preparerQuittance(droit,terme,[avance],parties,avance.datePaiement);
  const complet = preparerQuittance(droit,terme,[avance,solde],parties,solde.datePaiement);
  const reprise = preparerQuittance(droit,terme,[avance,solde,solde],parties,solde.datePaiement);
  if (!complet.quittance || partiel.quittance || reprise.quittance?.texte !== complet.quittance.texte) {
    throw new Error("Exemple de paiement incohérent.");
  }

  const jour = (n: number) => jourParis(new Date(+maintenant + n * 86400000));
  const offres = ["Plomberie Alpha","Atelier Bravo"].map((entreprise,i) => ({
    entreprise, artisanId: "artisan-" + i, devisId: "devis-" + i, centimes: 11000 + i * 1000,
    emisLe: jour(0), valableJusquAu: jour(14), disponible: true, pdf: factureExemple(110 + i * 10),
  }));
  const proposition = lireProposition({ cle: "00000000-0000-4000-8000-000000000001",
    dates: [{ debut: jour(5) + "T10:00", fin: jour(5) + "T12:00" }] });
  return { recu: partiel.recus[0].montantCentimes, reste: partiel.resteCentimes,
    quittance: complet.quittance.texte, reprise: reprise.quittance.texte, offres,
    disponibilite: { debut: jour(5) + "T09:00", fin: jour(5) + "T11:00" },
    dates: proposition.dates.map((d,i) => ({ ...d,id: "date-" + i })) };
}
export type ExemplesRecette = ReturnType<typeof exemplesRecette>;
