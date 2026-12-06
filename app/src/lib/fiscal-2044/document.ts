// FICHE 2044 — le PDF (29/11/2026). Une aide à recopier, jamais une déclaration : bandeau « document non officiel » en tête,
// ni logo de l'administration, ni numéro Cerfa, ni maquette du formulaire (mentions légales impots.gouv.fr ; code pénal,
// art. 433-13 : pas de ressemblance pouvant créer une méprise). Lignes et libellés exacts, source et date citées (CRPA, L. 322-1).

import { Fusion, assemblerPage, cartouches, echapper, eur, section, sousSection, tableau, titre, formaterDateFr } from "@/lib/documents/gabarit";
import { LIBELLE_DEPENSES_EXCLUES, LIBELLE_RECETTES_EXCLUES, type RecapitulatifFiscal } from "@/lib/fiscal";
import type { Fiche2044, LigneFiche } from "./fiche";
import { CASES_2042, LIBELLES_RESULTAT, type Millesime2044 } from "./lignes";
import { MARQUE } from "../marque";

export type ContexteFiche2044 = {
  millesime: Millesime2044;
  /** Propriétaire(s) du périmètre, tels qu'enregistrés. */
  proprietaires: string;
  /** Le récapitulatif de l'écran pour tout le périmètre (alertes, montants écartés). */
  recap: RecapitulatifFiscal;
  /** Jour de production (AAAA-MM-JJ, Paris). */
  jour: string;
};

// Le signe moins typographique (U+2212) : un déficit se lit « −1 470 € », jamais avec un trait d’union.
const moins = (texte: string) => texte.replace(/^-/, "−");
const euros = (n: number) => moins(`${n.toLocaleString("fr-FR")} €`);
const exact = (cents: number) => moins(eur(cents / 100));
const aCompleter = (texte = "à compléter") => `<span class="fusion">${echapper(texte)}</span>`;

function cellules(l: LigneFiche, nbLocaux: number): [string, string] {
  switch (l.origine) {
    case "livre": return [exact(l.exactCents ?? 0), `<b>${euros(l.euros ?? 0)}</b>`];
    case "calcul": return [`<b>${exact(l.exactCents ?? 0)}</b>`, `<b>${euros(l.euros ?? 0)}</b>`];
    case "forfait": return [echapper(`20 € × ${nbLocaux} ${nbLocaux > 1 ? "locaux" : "local"} (proposé)`), `<b>${euros(l.euros ?? 0)}</b>`];
    case "aucun": return ["aucun intérêt enregistré", "<b>0 €</b>"];
    case "a_completer": return [aCompleter(), "—"];
    case "non_suivi": return [`non suivi par ${MARQUE.nom}`, "—"];
  }
}

export function documentFiche2044(fiche: Fiche2044, contexte: ContexteFiche2044) {
  const { millesime, recap } = contexte;
  const { annee } = fiche;
  const corps: string[] = [];
  corps.push(titre(`Fiche d’aide — revenus fonciers ${annee}`, echapper(`Déclaration n° 2044 · à recopier en ${annee + 1} · ${contexte.proprietaires}`), []));
  corps.push(`<div class="encadre"><p><b>Document non officiel établi par ${MARQUE.nom} à partir de votre livre. Ne l’envoyez pas à l’administration :</b> recopiez ces montants dans votre déclaration en ligne (ou sur le formulaire n° 2044). ${MARQUE.nom} ne dépose rien et ne calcule pas votre impôt.</p><p>Aide préparatoire : les montants viennent de votre livre et de vos choix ; chaque ligne montre le montant du livre et le montant à inscrire. Vérifiez-les, et vérifiez qu’ils correspondent à votre situation, avant de déclarer.</p>${Number(contexte.jour.slice(0, 4)) <= annee ? `<p><b>Année ${annee} en cours :</b> les montants changeront jusqu’au 31 décembre. Créez à nouveau la fiche après la clôture de l’année.</p>` : ""}${millesime.verifie ? "" : `<p><b>Formulaire ${millesime.millesime} pas encore publié :</b> les lignes ci-dessous sont celles du formulaire ${millesime.millesime - 1}. Recontrôlez-les sur le formulaire ${millesime.millesime} avant de recopier.</p>`}</div>`);

  // En bref : les cases de la 2042.
  const c = fiche.cases2042;
  // Relecture du 29/11 (point 3) : sans la ligne 222, les cases imprimées seraient fausses ; elles restent à recalculer.
  const sans222 = fiche.colonnesSans222.length > 0;
  const montantCase = (n: number) => sans222 ? aCompleter("à recalculer après la ligne 222") : `<b>${euros(n)}</b>`;
  const bref: string[][] = [];
  if (c["4BA"] !== null) bref.push(["4BA", echapper(CASES_2042["4BA"]), montantCase(c["4BA"])]);
  if (c["4BB"] !== null) bref.push(["4BB", echapper(CASES_2042["4BB"]), montantCase(c["4BB"])]);
  if (c["4BC"] !== null) bref.push(["4BC", echapper(CASES_2042["4BC"]), montantCase(c["4BC"])]);
  bref.push(["4BD", echapper(CASES_2042["4BD"]), aCompleter("colonne C de votre 2044 de l’an dernier")]);
  corps.push(section("En bref : votre déclaration n° 2042"));
  corps.push(`<p>Si tous vos biens loués nus sont gérés dans ${MARQUE.nom} et que vous ne détenez pas de parts de société immobilière, voici les cases à reporter. Sinon, ajoutez vos autres biens : une seule déclaration n° 2044 est faite pour tout le foyer fiscal.</p>`);
  corps.push(tableau([{ libelle: "Case" }, { libelle: "Libellé" }, { libelle: "Montant", droite: true }], bref));

  // À vérifier.
  const verifier: string[] = [];
  if (sans222) verifier.push(`Ligne 222 à compléter (immeuble${fiche.colonnesSans222.length > 1 ? "s" : ""} n° ${fiche.colonnesSans222.join(", ")}) : en indivision, ${MARQUE.nom} ne calcule pas votre part du forfait de 20 € par local. Inscrivez-la ligne 222, ajoutez-la au total de la ligne 240, puis refaites les lignes 261, 263 et 420 à 442 : les totaux et le résultat imprimés ci-dessous ne la comprennent pas.`);
  if (fiche.colonnes.length > 8) verifier.push(`${fiche.colonnes.length} immeubles : le formulaire n’a que 8 colonnes et sa notice ne dit pas comment déclarer les suivants (regroupement ou état annexe) ; à vérifier.`);
  verifier.push("Si l’un de vos immeubles relève d’un régime particulier prévu par la notice (par exemple un monument historique), c’est la déclaration n° 2044 spéciale (case 4BZ) qui s’applique : cette fiche ne convient pas.");
  verifier.push("Une seule déclaration n° 2044 par foyer fiscal : un couple marié ou pacsé la remplit ensemble, avec les biens de chacun.");
  if (fiche.colonnes.some(col => col.lignes.some(l => l.origine === "forfait"))) verifier.push(`Ligne 222 : ${MARQUE.nom} compte un local par logement loué nu dans l’année. Un garage ou une cave loué au même locataire avec le logement ne compte pas à part (notice 2044, § 222) : corrigez le nombre si besoin.`);
  if (fiche.colonnesSansInterets.length) verifier.push(`Aucun intérêt d’emprunt n’est enregistré pour l’immeuble${fiche.colonnesSansInterets.length > 1 ? "s" : ""} n° ${fiche.colonnesSansInterets.join(", ")}. S’il est financé par un emprunt, ajoutez les intérêts de l’année à votre livre (ligne 250) et créez à nouveau la fiche.`);
  if (recap.ventile) verifier.push("Indivision : les montants sont ceux de la part détenue, telle qu’enregistrée ; chaque foyer déclare la sienne.");
  verifier.push(`Montants arrondis par ${MARQUE.nom} à l’euro le plus proche, 0,50 compté pour 1 (le formulaire demande des montants sans centimes ; la règle d’arrondi n’y est pas précisée). Le montant exact du livre est imprimé à côté.`);
  for (const a of recap.alertes) verifier.push(a);
  corps.push(section("À vérifier avant de recopier"));
  corps.push(`<ul>${verifier.map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`);

  // Rubrique 200 et lignes 211 à 263, immeuble par immeuble.
  corps.push(section("Vos immeubles : lignes 211 à 263"));
  corps.push(`<p>Une colonne du formulaire par immeuble, dans l’ordre ci-dessous. Les lignes « non suivi par ${MARQUE.nom} » restent à remplir par vous si elles vous concernent ; les totaux devront alors être refaits.</p>`);
  for (const col of fiche.colonnes) {
    corps.push(sousSection(`Immeuble ${col.numero} — ${col.bien.nom}`));
    corps.push(cartouches([
      ["Adresse", echapper(col.bien.adresse)],
      ["Nombre de locaux", echapper(String(col.bien.nbLocaux))],
      ["Date d’acquisition de l’immeuble", aCompleter()],
      ["Nom et prénom du locataire", aCompleter()],
    ]));
    corps.push(tableau(
      [{ libelle: "Ligne" }, { libelle: "Libellé du formulaire" }, { libelle: `Livre ${MARQUE.nom}`, droite: true }, { libelle: "À inscrire", droite: true }],
      col.lignes.map(l => { const [livre, inscrire] = cellules(l, col.bien.nbLocaux); return [l.total ? `<b>${l.code}</b>` : l.code, l.total ? `<b>${echapper(l.libelle)}</b>` : echapper(l.libelle), livre, inscrire]; }),
    ));
  }

  // Colonne « Total » (page 3) et page 4.
  const t = fiche.totaux;
  corps.push(section("Totaux à reporter (colonne « Total »)"));
  // Six rangées courtes : gardées ensemble sur une page (la case I partait seule en tête de la page suivante).
  corps.push(`<div style="break-inside:avoid-page;page-break-inside:avoid">${tableau([{ libelle: "Case" }, { libelle: "Ligne" }, { libelle: "Montant", droite: true }], [
    ["E", "215", euros(t.E)], ["K", "224bis", "—"], ["F", "240", euros(t.F)], ["G", "250", euros(t.G)], ["H", "262", "—"], ["I", "263", `<b>${euros(t.I)}</b>`],
  ])}</div>`);
  corps.push(section("Calcul du résultat foncier (page 4)"));
  const resultat: string[][] = [["420", echapper(LIBELLES_RESULTAT["420"]), `<b>${euros(fiche.l420)}</b>`]];
  const d = fiche.deficit;
  if (d) {
    resultat.push(["431", echapper(LIBELLES_RESULTAT["431"]), euros(d.l431)], ["432", echapper(LIBELLES_RESULTAT["432"]), euros(d.l432)], ["433", echapper(LIBELLES_RESULTAT["433"]), euros(d.l433)], ["434", echapper(LIBELLES_RESULTAT["434"]), euros(d.l434)]);
    if (d.cas === "interets") resultat.push(["436", echapper(LIBELLES_RESULTAT["436"]), `<b>${euros(d.l436 ?? 0)}</b> → 4BC`], ["437", echapper(LIBELLES_RESULTAT["437"]), euros(d.l437 ?? 0)], ["438", echapper(LIBELLES_RESULTAT["438"]), euros(d.l438 ?? 0)], ["439", echapper(LIBELLES_RESULTAT["439"]), `<b>${euros(d.l439 ?? 0)}</b> → 4BB`]);
    else resultat.push(["441", echapper(LIBELLES_RESULTAT["441"]), `<b>${euros(d.l441 ?? 0)}</b> → 4BC`], ["442", echapper(LIBELLES_RESULTAT["442"]), `<b>${euros(d.l442 ?? 0)}</b> → 4BB`]);
  }
  corps.push(tableau([{ libelle: "Ligne" }, { libelle: "Libellé du formulaire" }, { libelle: "Montant", droite: true }], resultat));
  corps.push(`<p class="mentions">${d
    ? `Déficit : les lignes 431 à 442 suivent le calcul imprimé sur le formulaire, avec la limite de 10 700 € (code général des impôts, art. 156, I, 3°). Les limites de 15 300 € (dispositif « Cosse », ligne 228) et jusqu’à 21 400 € (travaux de rénovation énergétique, ligne 224bis, sur option) ne sont pas appliquées : ces lignes ne sont pas suivies par ${MARQUE.nom}.`
    : "Bénéfice : la ligne 420 se reporte case 4BA de la déclaration n° 2042 (case D, parts de sociétés, non comprise)."}</p>`);

  // À compléter par le propriétaire.
  corps.push(section("À compléter par vous"));
  corps.push(`<ul>${[
    "Rubrique 100 : votre état civil et votre adresse ; rubrique 120 : date et signature si vous déposez le formulaire papier.",
    "Rubrique 110 : vos parts de sociétés immobilières ou de fonds de placement immobilier, d’après l’attestation annuelle de chaque société.",
    "Rubrique 200 : date d’acquisition et locataire de chaque immeuble ; cases « Borloo ancien » et « Cosse » si vous êtes concerné.",
    `Rubrique 400 : vos factures de travaux (immeuble, nature des travaux, entreprise, date de paiement, montant), dont le total correspond à la ligne 224.`,
    "Rubrique 410 : vos emprunts (organisme prêteur, date du prêt, intérêts versés), dont le total correspond à la ligne 250.",
    "Tableau 450 et ligne 451 (case 4BD) : vos déficits antérieurs non encore imputés, repris de la colonne C de votre déclaration de l’an dernier.",
    "Lignes 214, 224bis, 226, 228 et 262, si elles vous concernent ; rubrique 460 en cas de vente ou de fin de location d’un immeuble.",
  ].map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`);

  // Ce qui reste hors de la fiche.
  const hors: string[] = [];
  if (recap.meuble.nbEcritures > 0) hors.push(`Locations meublées : ${eur(recap.meuble.recettes)} de recettes et ${eur(recap.meuble.depenses)} de dépenses, qui relèvent des bénéfices industriels et commerciaux, pas de la déclaration n° 2044.`);
  if (recap.chargesRecuperees !== 0) hors.push(`${eur(recap.chargesRecuperees)} de ${LIBELLE_RECETTES_EXCLUES} : ni revenus, ni charges déductibles.`);
  if (recap.teomExclue !== 0) hors.push(`${eur(recap.teomExclue)} de ${LIBELLE_DEPENSES_EXCLUES}.`);
  if (recap.fondsTravauxAlur > 0) hors.push(`${eur(recap.fondsTravauxAlur)} versés au fonds de travaux ALUR : ils se déduisent l’année où les travaux sont réalisés, pas celle du versement.`);
  if (recap.nonDeductible !== 0) hors.push(`${eur(recap.nonDeductible)} de dépenses que vous avez qualifiées non déductibles.`);
  if (hors.length) { corps.push(section("Hors de cette fiche")); corps.push(`<ul>${hors.map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`); }

  corps.push(`<div class="mentions"><p>Source des lignes et libellés : ${echapper(millesime.source)}. Montants : livre recettes-dépenses de ${MARQUE.nom}, pièces qualifiées pour la déclaration (règles ${echapper(recap.versionRegles)}). Fiche établie le ${echapper(formaterDateFr(contexte.jour))}.</p><p>Cette fiche est une aide au calcul à partir de vos propres choix de qualification ; elle ne vaut ni déclaration, ni conseil fiscal.</p></div>`);

  return assemblerPage({
    f: new Fusion(),
    titreDocument: `Fiche d’aide 2044 — revenus ${annee}`,
    nomPied: "Fiche d’aide 2044 · document non officiel",
    reference: `2044-${annee}`,
    corps: corps.join("\n"),
  });
}
