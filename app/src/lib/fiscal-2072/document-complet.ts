import { assemblerPage, echapper, eur, Fusion, section, tableau, titre } from "@/lib/documents/gabarit";
import { versEuros } from "@/lib/fiscal-2044/fiche";
import { ANNEE_2072_C, calculer2072C, FONCIER_2072_C, REGIMES_ASSOCIE_2072_C, RE_2072_C, type Saisie2072C } from "./complete";

const cols = [{ libelle: "Case" }, { libelle: "Rubrique" }, { libelle: "Montant à reporter", droite: true }];
const euros = (centimes: number) => eur(versEuros(centimes));

export function document2072C(societe: string, saisie: Saisie2072C) {
  const calcule = calculer2072C(saisie);
  const nom = `Fiche de préparation 2072-C · Revenus ${ANNEE_2072_C}`;
  const { foncier, bicis, ba } = calcule;
  const corps = [
    titre(nom, echapper(societe), []),
    `<p>Références des pièces : ${echapper(saisie.references)}. Capital exprimé en ${saisie.capital} parts.</p>`,
    "<p>Déclarez dans l’espace professionnel de la société, rubrique « Revenus SCI non soumises à l’IS ». Vérifiez les données, arrondis et renvois dans la notice du millésime 2026.</p>",
    section("Cadre I · Résultats de la SCI"),
    tableau(cols, [
      ["A1", "Revenus bruts, selon les renvois de la notice de répartition", euros(foncier.A)],
      ["A1", "Dont paiements sur travaux", euros(foncier.travaux)],
      ["A1", "Frais et charges hors intérêts", euros(foncier.B)],
      ["A1", "Intérêts", euros(foncier.D)],
      ["26", "Revenu foncier ou déficit foncier", euros(foncier.F)],
      ["RE35", "Résultat fiscal BIC / IS", euros(bicis["35"])],
      ["RE35", "Résultat fiscal BA", euros(ba["35"])],
    ]),
    section("Cadres I et III · CRL et autres produits"),
    tableau(cols, [
      ["A", "Recettes imposables à la CRL", euros(saisie.recettesCrl)], ["B", "Taux de la CRL", "2,5 %"],
      ["C", "Contribution due", euros(calcule.crl)], ["D", "Acompte versé", euros(saisie.acompteCrl)],
      [calcule.soldeCrl < 0 ? "F" : "E", calcule.soldeCrl < 0 ? "Excédent à restituer" : "Solde à payer", eur(Math.abs(calcule.soldeCrl))],
      ["R6", "Produits financiers", euros(saisie.r6)], ["R7", "Plus-values", euros(saisie.r7)], ["R8", "Moins-values", euros(saisie.r8)],
    ]),
    section("Annexe A1 · Revenus fonciers par immeuble"),
    ...calcule.biens.flatMap((b, i) => [
      `<h3>IV-${i + 1} · ${echapper(b.nom)}</h3><p>${echapper(b.adresse)}</p>`,
      tableau(cols, [
        ...FONCIER_2072_C.map(([code, label]) => [code, echapper(label), euros(b.lignes[code] ?? 0)]),
        ["5", "Recettes totales", euros(b.lignes["5"])], ["17", "Frais et charges", euros(b.lignes["17"])],
        ["21", "Résultat de l’immeuble", euros(b.lignes["21"])], ["24", "Résultat net avant parts d’autres SCI", euros(b.lignes["24"])],
        ["26", "Résultat à répartir", euros(b.lignes["26"])],
      ]),
    ]),
    section("Cadre X · Revenus professionnels"),
    tableau([{ libelle: "Case" }, { libelle: "Libellé" }, { libelle: "BIC/IS", droite: true }, { libelle: "BA", droite: true }],
      [...RE_2072_C, ["03","Produits d’exploitation"], ["09","Charges d’exploitation"], ["10","Résultat d’exploitation"],
        ["13","Produits financiers"], ["16","Charges financières"], ["17","Résultat financier"], ["20","Produits exceptionnels"],
        ["23","Charges exceptionnelles"], ["24","Résultat exceptionnel"], ["25","Résultat comptable"], ["29","Réintégrations"],
        ["34","Déductions"], ["35","Résultat fiscal"]].sort(([c], [d]) => c.localeCompare(d))
        .map(([c, label]) => [`RE${c}`, echapper(label), euros((bicis as Record<string, number>)[c] ?? 0), euros((ba as Record<string, number>)[c] ?? 0)])),
    section("Annexe A2 · Associés et usufruitiers"),
    ...calcule.repartition.flatMap((a, i) => [
      `<h3>A${i + 1} · ${echapper(a.nom)} · ${REGIMES_ASSOCIE_2072_C[a.regime]}</h3><p>${a.siren ? `SIREN ${a.siren}. ` : ""}Parts en pleine propriété : ${a.pleine}. Nue-propriété : ${a.nue}. Usufruit : ${a.usufruit}. Droits au résultat courant : ${a.droits}/${saisie.capital}.</p>`,
      tableau(cols, [
        ...Object.entries(a.revenus).map(([c, n]) => [c, ({
          A: "Recettes brutes", B: "Frais et charges", C: "Dont rénovation énergétique", D: "Intérêts", E: "Amortissement", F: "Résultat foncier net", "30": "Résultat professionnel",
        } as Record<string, string>)[c] ?? "", eur(n)]),
        [a.regime === "foncier" ? "20" : "25", "Quote-part des moins-values", eur(a.r8)],
        [a.regime === "foncier" ? "21" : "26", "Quote-part des plus-values", eur(a.r7)],
        [a.regime === "foncier" ? "22" : "27", "Quote-part des produits financiers", eur(a.r6)],
      ]),
    ]),
    section("Éléments à compléter dans la déclaration"),
    "<p>Reprenez les identités complètes, les cessions et liens de démembrement, les immeubles en jouissance gratuite, les tableaux d’amortissement détaillés et l’annexe libre à partir des pièces. Vérifiez les droits sur les résultats exceptionnels et les conventions de répartition. Le cas échéant, préparez aussi la déclaration 2072-E.</p>",
  ];
  return assemblerPage({ f: new Fusion(), corps: corps.join("\n"), titreDocument: nom, nomPied: "Dossier de préparation 2072-C", reference: `2072C-${ANNEE_2072_C}` });
}
