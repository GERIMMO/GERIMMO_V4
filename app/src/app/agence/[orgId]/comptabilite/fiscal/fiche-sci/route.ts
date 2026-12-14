// FICHE SCI (2072-S) PRÉREMPLIE (PDF) — 29/11/2026. Envoyée par un formulaire POST : les noms des associés ne passent pas par
// l'adresse (journaux du serveur). Seule la demande d'enregistrement conserve une version. Mêmes lectures et même calcul que l'écran
// « Préparer ma déclaration », ouvert à une SCI confirmée à l'impôt sur le revenu (profil-fiscal, `sciAuRevenuFoncier`).
import { rendrePdf } from "@/lib/documents/rendu";
import { verifierAccesEspace } from "@/lib/espace";
import { estUuid } from "@/lib/identifiants";
import { lireAnneeExercice } from "@/lib/annee-exercice";
import { aujourdhuiParis } from "@/lib/ged";
import { lireCadreFiscal } from "@/lib/lecture-profils-fiscaux";
import { phraseLimiteAtteinte } from "@/lib/lectures-fiscales";
import { assemblerLivreFiscal, lireColonnesImmeubles, lireLivreFiscal, lirePerimetreFiscal, verifierProprietairesFiche } from "@/lib/fiscal-2044/donnees";
import { MESSAGE_SCI_INDIVISION, calculerFicheSci, lireAssocies } from "@/lib/fiscal-2072/fiche";
import { documentFicheSci } from "@/lib/fiscal-2072/document";
import { associesPourRevenusCourants, lireDroitsSci } from "@/lib/fiscal-2072/droits";
import { millesime2072 } from "@/lib/fiscal-2072/lignes";
import { baseEspace } from "@/lib/racine-espace";
import { sansJargon } from "@/lib/erreurs";

const entetes = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const refus = (message: string, status: number) => new Response(message, { status, headers: { ...entetes, "Content-Type": "text/plain; charset=utf-8" } });
const champ = (f: FormData, nom: string) => { const v = f.get(nom); return typeof v === "string" ? v : ""; };

export async function POST(req: Request, ctx: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await ctx.params;
  const { supabase, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || traverseeLectureSeule) return refus("Accès refusé.", 403);
  let f: FormData;
  try { f = await req.formData(); } catch { return refus("Formulaire illisible : rechargez la page.", 400); }
  const annee = lireAnneeExercice(champ(f, "annee"));
  if (annee === null || annee > Number(aujourdhuiParis().slice(0, 4))) return refus("Année invalide.", 400);
  const millesime = millesime2072(annee);
  if (!millesime) return refus("La fiche SCI couvre les revenus 2025 et 2026 : les lignes des autres années n’ont pas été vérifiées.", 409);
  const entite = champ(f, "entite");
  if (!estUuid(entite)) return refus("Choisissez la société.", 400);
  const modeDroits = champ(f, "mode_droits") === "oui";
  if (modeDroits && annee >= Number(aujourdhuiParis().slice(0, 4))) return refus("Terminez l’année civile avant de confirmer les droits au 31 décembre.", 409);
  if (!modeDroits && (champ(f, "pleine_propriete") !== "oui" || champ(f, "sans_changement") !== "oui")) {
    return refus("Confirmez les conditions de la fiche simple ou renseignez les cessions et les droits des associés.", 409);
  }
  const lectureDroits = modeDroits ? lireDroitsSci(f, annee) : null;
  if (lectureDroits && "erreur" in lectureDroits) return refus(lectureDroits.erreur, 400);
  const droits = lectureDroits?.dossier;
  const associes = droits ? { associes: associesPourRevenusCourants(droits) }
    : lireAssocies(f.getAll("associe_nom").map(String), f.getAll("associe_parts").map(String), champ(f, "total_parts"));
  if ("erreur" in associes) return refus(associes.erreur, 400);
  const enregistrer = champ(f, "enregistrer_repartition") === "oui";
  const version = champ(f, "version_repartition");
  if (enregistrer && (req.headers.get("origin") !== new URL(req.url).origin || !/^\d{1,9}$/.test(version))) {
    return refus("Rechargez la page avant d’enregistrer la répartition.", 403);
  }

  const perimetre = await lirePerimetreFiscal(supabase, orgId, annee, undefined, entite);
  if (perimetre.entiteIntrouvable) return refus("La société n’a pas pu être vérifiée.", 404);
  const cadre = await lireCadreFiscal(supabase, orgId, annee, perimetre.perimetre ?? undefined);
  if (cadre.erreur) return refus(cadre.erreur, 503);
  if (!cadre.sciIr || cadre.sciIr.id !== entite) return refus("Cette fiche concerne une SCI seule, dont la situation de l’année est confirmée à l’impôt sur le revenu.", 409);
  if (!droits && annee < Number(aujourdhuiParis().slice(0, 4))) {
    const registre = await supabase.from("sci_droits_exercices").select("id")
      .eq("organization_id", orgId).eq("person_id", entite).eq("annee", annee).limit(1);
    if (registre.error) return refus("Le registre des droits de la société n’a pas pu être lu.", 503);
    if (registre.data?.length) return refus("Les droits de cette année sont enregistrés. Ouvrez la fiche des cessions et du démembrement.", 409);
  }

  const lecture = await lireLivreFiscal(supabase, orgId, annee, true);
  if (lecture.enEchec.length) return refus(`Aucune fiche n’est produite : ${lecture.enEchec.join(", ")} n’ont pas pu être lus. Réessayez dans un instant.`, 503);
  if (lecture.tronquees.length) return refus(`Aucune fiche n’est produite : ${phraseLimiteAtteinte(lecture.tronquees)}.`, 503);
  const assemblage = assemblerLivreFiscal(lecture, annee, perimetre.perimetre, undefined, entite);
  if (assemblage.taxeFonciereARattacher) return refus("Un avis de taxe foncière du patrimoine reste à rattacher à un bien : la fiche se remplit immeuble par immeuble.", 409);
  const { recap } = assemblage;
  if (recap.incomplet) return refus("Complétez d’abord le récapitulatif de la société (pièces à qualifier, régularisation 230) : la fiche reprend exactement ses montants.", 409);
  if (recap.meuble.nbEcritures > 0) return refus("Location meublée détectée : faites vérifier le maintien de la société à l’impôt sur le revenu avant de préparer la déclaration.", 409);
  if (recap.nbEcritures === 0) return refus(`Aucune écriture de ${annee} à reprendre.`, 409);

  const controle = await verifierProprietairesFiche(supabase, orgId, annee, assemblage, new Set([entite]));
  if (controle) return refus(controle.erreur.replace(" S’il s’agit de votre conjoint, créez la fiche du foyer.", ""), controle.status);
  const lues = await lireColonnesImmeubles(supabase, orgId, annee, assemblage, lecture.lotsRows);
  if ("erreur" in lues) return refus(lues.erreur, lues.status);
  if (recap.ventile || lues.colonnes.some(c => c.indivision)) return refus(MESSAGE_SCI_INDIVISION, 409);

  if (enregistrer) {
    const { error } = droits ? await supabase.rpc("enregistrer_droits_sci", {
      p_org: orgId, p_personne: entite, p_annee: annee, p_version: Number(version),
      p_parts: droits.total_parts, p_justification: droits.justification, p_associes: droits.associes,
      p_demembrements: droits.demembrements, p_cessions: droits.cessions, p_confirme: true,
    }) : await supabase.rpc("enregistrer_associes_sci", {
      p_org: orgId, p_personne: entite, p_annee: annee, p_version: Number(version),
      p_parts: associes.associes.reduce((total, a) => total + a.parts, 0), p_associes: associes.associes,
      p_pleine_propriete: true, p_sans_changement: true,
    });
    if (error) return refus(sansJargon(error.message), 409);
    const location = `${baseEspace(orgId, estProprietaire)}/comptabilite/fiscal?annee=${annee}&entite=${encodeURIComponent(entite)}#fiche-sci`;
    return new Response(null, { status: 303, headers: { ...entetes, Location: location } });
  }
  const fiche = calculerFicheSci(annee, lues.colonnes, recap.ventile, associes.associes);
  const societe = perimetre.entite?.nom ?? [cadre.sciIr.prenom, cadre.sciIr.nom].filter(Boolean).join(" ");
  try {
    const pdf = await rendrePdf(documentFicheSci(fiche, { millesime, societe, recap, jour: aujourdhuiParis(), droits }));
    return new Response(new Uint8Array(pdf), { headers: { ...entetes, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="fiche-sci-2072-revenus-${annee}.pdf"` } });
  } catch {
    return refus("Le PDF n’a pas pu être préparé. Réessayez dans un instant.", 503);
  }
}
