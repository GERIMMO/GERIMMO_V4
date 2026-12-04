// LMNP AU RÉEL — le calcul complet d'un détenteur pour une année, partagé par l'écran et l'export (29/11/2026).
// Une seule source : l'export pour le comptable donne exactement les chiffres de l'écran.

import type { SupabaseClient } from "@supabase/supabase-js";
import { estSociete } from "@/lib/profil-fiscal";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { baseMicroBicCents, type ConventionJours } from "./amortissements";
import { lireAnneesReports, lireDonneesLmnp, lireProfilsFiscaux, lotsDeLAnnee, type DetenteurLmnp, type DonneesLmnp, type ReportsInitiaux } from "./lecture";
import { ABATTEMENT_MICRO_BIC_MEUBLE, parametreAnnee, PRELEVEMENTS_SOCIAUX_LMNP, SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, type ParametreDate, type RecettesReferenceMicroBic } from "./parametres";
import { anneeDeDepart, anneeIncomplete, assemblerExercice, enchainerExercices, premiereAnneeChainee, type ExerciceCalcule, type LigneAVerifier } from "./recapitulatif";

export type CalculLmnp =
  | { etat: "societe" }
  | { etat: "erreur"; message: string }
  | {
    etat: "ok";
    lecture: DonneesLmnp;
    debut: number;
    reports: ReportsInitiaux | null;
    autresReports: number[];
    chargesActivite: (annee: number) => number;
    calcul: ExerciceCalcule[] | null;
    courant: ExerciceCalcule | null;
    avisRegime: string | null;
    indivision: boolean;
    alertes: string[];
    aVerifier: LigneAVerifier[];
    prelevements: ParametreDate<number> | null;
    seuilMicro: ParametreDate<number> | null;
    baseMicroCents: number | null;
    recettesConnues: RecettesReferenceMicroBic;
    profilMicro: boolean;
  };

export async function calculerLmnp(supabase: SupabaseClient, orgId: string, personne: DetenteurLmnp, annee: number, convention: ConventionJours,
  { lireRecettesDeReference = false }: { lireRecettesDeReference?: boolean } = {}): Promise<CalculLmnp> {
  const profils = await lireProfilsFiscaux(supabase, orgId, personne.id);
  if (estSociete(personne.qualite) || profils?.get(annee)?.imposition === "is") return { etat: "societe" };
  if (!profils) return { etat: "erreur", message: "Impossible de lire le profil fiscal de ce propriétaire. Rechargez la page." };
  const regime = (a: number) => profils.get(a)?.locationMeublee ?? null;
  const anneesReports = await lireAnneesReports(supabase, orgId, personne.id);
  if (!anneesReports) return { etat: "erreur", message: "Impossible de lire les reports saisis. Rechargez la page." };
  // Départ : les reports saisis par le loueur (au 1er janvier de leur année), sinon les années « au réel » du profil où
  // Gerimmo a des loyers complets. Aucun stock différé reconstitué sur des années inconnues ou incomplètes.
  const debutLecture = anneeDeDepart(annee, anneesReports, premiereAnneeChainee(annee, regime, () => true));
  const seuilMicro = parametreAnnee(SEUIL_MICRO_BIC_MEUBLE_LONGUE_DUREE, annee);
  const indivision = normaliserQualiteBailleur(personne.qualite) === "Indivision (personnes physiques)";
  const elargir = lireRecettesDeReference && seuilMicro && !indivision && debutLecture > annee - 2;
  const lueElargie = elargir ? await lireDonneesLmnp(supabase, orgId, personne.id, annee - 2, annee) : null;
  // Une panne de lecture des années de référence ne doit pas rendre le calcul de l'année inutilisable.
  const lue = lueElargie?.ok ? lueElargie : await lireDonneesLmnp(supabase, orgId, personne.id, debutLecture, annee);
  if (!lue.ok) return { etat: "erreur", message: lue.message };
  const lecture: DonneesLmnp = lue;

  const aDesLoyers = (a: number) => {
    const lots = new Set(lotsDeLAnnee(lecture, a).map(l => l.id));
    return lecture.appels.some(x => x.periode.startsWith(String(a)) && lots.has(x.lotId));
  };
  const debut = anneeDeDepart(annee, anneesReports, premiereAnneeChainee(annee, regime, a => aDesLoyers(a) && !anneeIncomplete(lotsDeLAnnee(lecture, a), a)));
  const horsReel = Array.from({ length: annee - debut }, (_, i) => debut + i).filter(a => regime(a) !== "reel");
  const reports = lecture.reports.get(debut) ?? null;
  const chargesActivite = (a: number) => lecture.chargesActivite.filter(x => x.annee === a).reduce((s, x) => s + x.montantCents, 0);
  const assembler = (a: number, lots = lotsDeLAnnee(lecture, a)) =>
    assemblerExercice(a, lots, lecture.appels, lecture.ecritures, lecture.lotsParBien, lecture.classements, lecture.regularisations);
  const recettesConnuesEnEuros = (a: number) => {
    const lotsConfirmes = lotsDeLAnnee(lecture, a).filter(lot => lot.periodesMeublees?.length);
    const montant = assembler(a, lotsConfirmes).loyersAcquisCents;
    return montant > 0 ? montant / 100 : null;
  };
  const calcul = enchainerExercices({
    debut, fin: annee, convention, immobilisations: lecture.registre, chargesActiviteCents: chargesActivite,
    reportsInitiaux: reports ? { amortissementsDifferesCents: reports.amortissementsDifferesCents, deficits: reports.deficits } : undefined,
    donnees: assembler,
  });
  const regimeAnnee = regime(annee);
  const avisRegime = regimeAnnee === "reel" ? null
    : regimeAnnee === "micro" ? `Votre profil fiscal indique le micro-BIC pour ${annee} : ce calcul au réel est une simulation.`
    : regimeAnnee === "non_concerne" ? `Votre profil fiscal indique « non concerné » par la location meublée en ${annee}.`
    : `Le régime de la location meublée de ${annee} est à confirmer dans votre profil fiscal (Finances, déclaration fiscale).`;
  const courant = calcul?.at(-1) ?? null;
  return {
    etat: "ok", lecture, debut, reports, chargesActivite, calcul, courant, avisRegime,
    autresReports: [...lecture.reports.keys()].filter(a => a !== debut),
    indivision,
    alertes: [...new Set([
      ...(horsReel.length ? [`Le calcul part de vos reports au 1er janvier ${debut}, mais votre profil fiscal n'indique pas le réel pour ${horsReel.join(", ")}.`] : []),
      ...(normaliserQualiteBailleur(personne.qualite) === "Indivision (personnes physiques)" ? ["Indivision : ce résultat est celui de l'indivision ; chaque indivisaire déclare sa part, avec son comptable."] : []),
      ...(calcul ?? []).flatMap(x => x.alertes.map(a => x.donnees.annee === annee ? a : `${x.donnees.annee} : ${a}`)),
    ])],
    aVerifier: (calcul ?? []).flatMap(x => [...x.donnees.aClasser, ...x.donnees.aRepartir]),
    prelevements: parametreAnnee(PRELEVEMENTS_SOCIAUX_LMNP, annee),
    seuilMicro,
    baseMicroCents: courant ? baseMicroBicCents(courant.donnees.loyersAcquisCents, ABATTEMENT_MICRO_BIC_MEUBLE.valeur.taux, ABATTEMENT_MICRO_BIC_MEUBLE.valeur.minimum) : null,
    recettesConnues: lireRecettesDeReference && seuilMicro && !indivision
      ? { precedente: recettesConnuesEnEuros(annee - 1), avantDerniere: recettesConnuesEnEuros(annee - 2) }
      : {},
    profilMicro: regimeAnnee === "micro",
  };
}
