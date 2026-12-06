// LMNP AU RÉEL — export CSV pour le comptable (29/11/2026). Mêmes chiffres que l'écran (lib/lmnp/calcul.ts).
// Tableur français : séparateur « ; », virgule décimale, BOM UTF-8 ; cellules de texte neutralisées contre les formules.

import { neutraliserFormule } from "@/lib/csv-sur";
import { dotationExercice, planAmortissement, tableauImmobilisations, type ConventionJours } from "./amortissements";
import type { CalculLmnp } from "./calcul";
import { MARQUE } from "../marque";

const LIBELLES_NATURE: Record<string, string> = {
  terrain: "Terrain", structure: "Bâti (gros œuvre)", composant: "Composant", mobilier: "Mobilier et équipement",
  travaux: "Travaux immobilisés", frais_acquisition: "Frais d'acquisition incorporés",
};

const texte = (v: string) => `"${neutraliserFormule(v.trim()).replaceAll('"', '""')}"`;
const montant = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const date = (iso: string | null | undefined) => iso ? iso.split("-").reverse().join("/") : "";

export function csvLmnp(calcul: Extract<CalculLmnp, { etat: "ok" }>, contexte: { personne: string; annee: number; convention: ConventionJours; conventionEnregistree: boolean }): string {
  const { annee, convention } = contexte;
  const lignes: string[][] = [];
  const vide = () => lignes.push([]);
  lignes.push([texte(`Meublé au réel (LMNP) — aide au calcul ${MARQUE.nom}, ce n'est pas une déclaration`)]);
  lignes.push([texte("Propriétaire"), texte(contexte.personne)]);
  lignes.push([texte("Année"), String(annee)]);
  // 30/11/2026 : le fichier dit si le décompte a été enregistré par le loueur ou s'il est seulement appliqué par défaut.
  lignes.push([texte("Décompte des jours"), texte(`${convention === "annee_360" ? "Année de 360 jours" : "Jours exacts"}${contexte.conventionEnregistree ? "" : " (par défaut, non enregistré)"}`)]);
  lignes.push([texte("Calcul depuis"), String(calcul.debut)]);
  if (calcul.reports) lignes.push([texte(`Reports saisis au 1er janvier ${calcul.debut}`), texte(calcul.reports.justification)]);
  vide();

  const c = calcul.courant, r = c?.resultat;
  lignes.push([texte("Résultat estimé"), texte("Montant (€)")]);
  if (!c || !r) lignes.push([texte("Calcul impossible : un élément du registre est incomplet.")]);
  else {
    const resultat: [string, number][] = [
      ["Loyers acquis (appels de l'année, provisions de charges comprises)", c.donnees.loyersAcquisCents],
      ["Charges du bien relevées dans le livre", c.donnees.chargesBienCents],
      ["Frais liés à l'activité", calcul.chargesActivite(annee)],
      ["Plafond d'amortissement (loyers − charges du bien)", r.plafondAmortissementCents],
      ["Amortissements de l'année", c.dotationsCents],
      ["Amortissement déduit", r.amortissementDeductibleCents],
      ["Amortissement différé reporté", r.amortissementsDifferesFinCents],
      ["Résultat de l'année", r.resultatExerciceCents],
      ["Déficits antérieurs imputés", r.deficitsImputes.reduce((s, d) => s + d.montantCents, 0)],
      ["Bénéfice imposable estimé", r.beneficeImposableCents],
      ["Déficit de l'année", r.deficitExerciceCents],
    ];
    for (const [libelle, cents] of resultat) lignes.push([texte(libelle), montant(cents)]);
    for (const d of r.deficitsReportesFin) lignes.push([texte(`Déficit de ${d.annee} restant à reporter`), montant(d.montantCents)]);
  }
  vide();

  lignes.push(["Élément", "Nature", "Logement", "Prix de revient (€)", "Acquisition", "Mise en service", "Durée (années)", `Dotation ${annee} (€)`, `Valeur nette fin ${annee} (€)`, "Sortie"].map(texte));
  for (const e of calcul.lecture.registre) {
    const dotation = dotationExercice(e, annee, convention);
    const fin = planAmortissement(e, convention)?.filter(l => l.annee <= annee).at(-1);
    lignes.push([
      texte(e.libelle), texte(LIBELLES_NATURE[e.nature] ?? e.nature), texte(e.lotNom), montant(e.valeurCents), date(e.acquisLe),
      date(e.miseEnService), e.dureeAnnees == null ? "" : String(e.dureeAnnees).replace(".", ","),
      dotation == null ? texte("à corriger") : montant(dotation), montant(fin ? fin.valeurNetteCents : e.valeurCents), date(e.sortieLe),
    ]);
  }
  vide();

  const tableau = tableauImmobilisations(calcul.lecture.registre, annee, convention);
  if (tableau?.length) {
    lignes.push([`Mouvements ${annee} (aide pour le tableau 2033-C, cases à recontrôler)`, "Valeur au 1er janvier", "Entrées", "Sorties", "Valeur au 31 décembre", "Amortissements au 1er janvier", "Dotations", "Amortissements sortis", "Amortissements au 31 décembre"].map(texte));
    for (const l of tableau) lignes.push([texte(l.groupe), ...[l.valeurDebutCents, l.augmentationsCents, l.diminutionsCents, l.valeurFinCents, l.amortissementsDebutCents, l.dotationsCents, l.amortissementsSortisCents, l.amortissementsFinCents].map(montant)]);
    vide();
  }

  lignes.push([texte(`Frais liés à l'activité ${annee}`), texte("Montant (€)")]);
  for (const f of calcul.lecture.chargesActivite.filter(x => x.annee === annee)) lignes.push([texte(f.libelle), montant(f.montantCents)]);
  vide();

  lignes.push(["Dépenses non comptées", "Date", "Catégorie", "Montant (€)", "Motif"].map(texte));
  for (const l of calcul.aVerifier) lignes.push([texte(l.libelle ?? l.categorie), date(l.date), texte(l.categorie), montant(l.montantCents), texte(l.motif)]);
  vide();

  lignes.push([texte("À vérifier")]);
  if (calcul.avisRegime) lignes.push([texte(calcul.avisRegime)]);
  for (const a of calcul.alertes) lignes.push([texte(a)]);
  lignes.push([texte("Plafond d'amortissement appliqué à l'ensemble des logements meublés retenus ; à valider avec votre comptable.")]);

  return "﻿" + lignes.map(l => l.join(";")).join("\r\n") + "\r\n";
}
