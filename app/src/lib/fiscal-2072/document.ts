// FICHE SCI (2072-S) — le PDF (29/11/2026). Un guide de saisie de la déclaration en ligne, jamais un formulaire : la 2072-S se
// dépose obligatoirement par voie dématérialisée (CGI, art. 1649 quater B quater, VI ; formulaire 2072-S-SD, millésime 2026).
// Bandeau « document non officiel », ni logo ni numéro Cerfa (mêmes règles que la fiche 2044).

import { Fusion, assemblerPage, cartouches, echapper, eur, formaterDateFr, section, sousSection, tableau, titre } from "@/lib/documents/gabarit";
import { LIBELLE_DEPENSES_EXCLUES, LIBELLE_RECETTES_EXCLUES, type RecapitulatifFiscal } from "@/lib/fiscal";
import type { FicheSci, LigneA1 } from "./fiche";
import { droitsCloture, type DroitsSci } from "./droits";
import { CASES_R, LIBELLE_A1_23, LIGNES_A2, type Millesime2072 } from "./lignes";
import { MARQUE } from "../marque";

export type ContexteFicheSci = { millesime: Millesime2072; societe: string; recap: RecapitulatifFiscal; jour: string; droits?: DroitsSci };

const moins = (texte: string) => texte.replace(/^-/, "−");
const euros = (n: number) => moins(`${n.toLocaleString("fr-FR")} €`);
const exact = (cents: number) => moins(eur(cents / 100));
const aCompleter = (texte = "à compléter") => `<span class="fusion">${echapper(texte)}</span>`;
const pourcentage = (parts: number, total: number) => `${(Math.round(parts / total * 10000) / 100).toLocaleString("fr-FR")} %`;

function cellules(l: LigneA1, nbLocaux: number): [string, string] {
  switch (l.origine) {
    case "livre": return [exact(l.exactCents ?? 0), `<b>${euros(l.euros ?? 0)}</b>`];
    case "calcul": return [`<b>${exact(l.exactCents ?? 0)}</b>`, `<b>${euros(l.euros ?? 0)}</b>`];
    case "forfait": return [echapper(`20 € × ${nbLocaux} ${nbLocaux > 1 ? "locaux" : "local"} (proposé)`), `<b>${euros(l.euros ?? 0)}</b>`];
    case "aucun": return ["aucun intérêt enregistré", "<b>0 €</b>"];
    case "a_completer": return [aCompleter(), "—"];
    case "non_suivi": return [`non suivi par ${MARQUE.nom}`, "—"];
  }
}

export function documentFicheSci(fiche: FicheSci, contexte: ContexteFicheSci) {
  const { millesime, recap, droits } = contexte;
  const { annee } = fiche;
  const corps: string[] = [];
  corps.push(titre(`Fiche d’aide — SCI, revenus ${annee}`, echapper(`Déclaration n° 2072-S · à saisir en ligne en ${annee + 1} · ${contexte.societe}`), []));
  corps.push(`<div class="encadre"><p><b>Document non officiel établi par ${MARQUE.nom} à partir du livre de la société. Ne l’envoyez pas à l’administration.</b> La déclaration n° 2072-S se dépose obligatoirement en ligne : espace professionnel de la société, rubrique « Déclarer / Revenus SCI non soumises à l’IS », ou par un partenaire EDI. ${MARQUE.nom} ne dépose rien.</p><p>Aide préparatoire : les montants viennent du livre de la société, des choix enregistrés pour elle et des parts saisies à la création de cette fiche ; chaque ligne montre le montant du livre et le montant à saisir. Vérifiez-les, et vérifiez qu’ils correspondent à la situation de la société et de chaque associé, avant de déclarer.</p>${Number(contexte.jour.slice(0, 4)) <= annee ? `<p><b>Année ${annee} en cours :</b> les montants changeront jusqu’au 31 décembre.</p>` : ""}${millesime.verifie ? "" : `<p><b>Déclaration ${millesime.millesime} pas encore publiée :</b> les lignes ci-dessous sont celles de ${millesime.millesime - 1}. Recontrôlez-les avant de saisir.</p>`}<p>Date limite : le deuxième jour ouvré suivant le 1er mai (code général des impôts, annexe III, art. 46 C), avec 15 jours de plus pour une déclaration en ligne. Calendrier ${annee + 1} à vérifier sur impots.gouv.fr.</p></div>`);

  corps.push(section("Conditions retenues"));
  corps.push(droits
    ? `<p>La SCI relève de la 2072-S selon votre confirmation. La fiche applique les droits en pleine propriété et en usufruit au 31 décembre aux revenus fonciers courants. Relisez les statuts et les actes pour les résultats exceptionnels et les conventions particulières. Références fournies : ${echapper(droits.justification)}.</p>`
    : `<p>Vous avez indiqué que tous les associés sont des personnes physiques, qu’ils détiennent leurs parts en pleine propriété et qu’aucun associé n’est entré ni sorti, et qu’aucune part n’a été cédée, en ${annee}. La déclaration n° 2072-S (simplifiée) suppose aussi que la société ne détienne aucun immeuble spécial (monument historique, par exemple) ni aucun immeuble en nue-propriété, et qu’elle n’ait opté pour la déduction au titre de l’amortissement pour aucun immeuble (notice 2072-S, p. 2). Sinon, c’est la déclaration n° 2072-C, ou des retraitements à faire avec votre comptable.</p>`);

  const R = fiche.R;
  corps.push(section("En bref : cadre I, résultat à répartir"));
  corps.push(`<p>En ligne, ces cases sont calculées à partir des lignes de l’annexe 1 (notice 2072-S, p. 4).</p>`);
  corps.push(tableau([{ libelle: "Case" }, { libelle: "Libellé" }, { libelle: "Montant", droite: true }], [
    ["R1", echapper(CASES_R.R1), euros(R.R1)], ["R2", echapper(CASES_R.R2), euros(R.R2)], ["R3", echapper(CASES_R.R3), euros(R.R3)],
    ["R4", echapper(CASES_R.R4), euros(R.R4)], ["R5", echapper(CASES_R.R5), `<b>${euros(R.R5)}</b>`],
  ]));

  const verifier: string[] = [];
  if (fiche.colonnesSans222.length) verifier.push(`Ligne 7 à compléter (immeuble${fiche.colonnesSans222.length > 1 ? "s" : ""} n° ${fiche.colonnesSans222.join(", ")}) : la société ne détient pas ces logements en entier ; les totaux ne comprennent pas le forfait.`);
  if (fiche.colonnes.some(c => c.lignes.some(l => l.origine === "forfait"))) verifier.push(`Ligne 7 : ${MARQUE.nom} compte un local par logement loué nu dans l’année. Un garage ou une cave loué au même locataire avec le logement ne compte pas à part : corrigez le nombre si besoin.`);
  if (fiche.colonnesSansInterets.length) verifier.push(`Aucun intérêt d’emprunt n’est enregistré pour l’immeuble${fiche.colonnesSansInterets.length > 1 ? "s" : ""} n° ${fiche.colonnesSansInterets.join(", ")}. S’il est financé par un emprunt de la société, ajoutez les intérêts de l’année au livre et créez à nouveau la fiche.`);
  verifier.push(`${MARQUE.nom} reprend l’année civile ${annee}. Si l’exercice de la société ne se clôt pas le 31 décembre, cette fiche ne convient pas : la déclaration porte sur l’exercice clos dans l’année.`);
  verifier.push(`Montants arrondis par ${MARQUE.nom} à l’euro le plus proche, 0,50 compté pour 1 ; le montant exact du livre est imprimé à côté. Les quotes-parts arrondies des associés peuvent différer des totaux de quelques euros.`);
  for (const a of recap.alertes) verifier.push(a);
  corps.push(section("À vérifier avant de saisir"));
  corps.push(`<ul>${verifier.map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`);

  corps.push(section("Annexe 1 (2072-S-A1), cadre VII : revenus par immeuble"));
  corps.push(`<p>Une colonne par immeuble du cadre IV (liste des immeubles), dans l’ordre ci-dessous.</p>`);
  for (const col of fiche.colonnes) {
    corps.push(sousSection(`Immeuble ${col.numero} — ${col.bien.nom}`));
    corps.push(cartouches([
      ["Adresse", echapper(col.bien.adresse)],
      ["Nombre de locaux", echapper(String(col.bien.nbLocaux))],
      ["Nature de l’immeuble (codes A et B)", aCompleter()],
      ["Acquis en " + annee, aCompleter("oui ou non")],
    ]));
    corps.push(tableau(
      [{ libelle: "Ligne" }, { libelle: "Libellé de l’annexe" }, { libelle: `Livre ${MARQUE.nom}`, droite: true }, { libelle: "À saisir", droite: true }],
      col.lignes.map(l => { const [livre, saisir] = cellules(l, col.bien.nbLocaux); return [l.total ? `<b>${echapper(l.code)}</b>` : echapper(l.code), l.total ? `<b>${echapper(l.libelle)}</b>` : echapper(l.libelle), livre, saisir]; }),
    ));
  }
  corps.push(tableau([{ libelle: "Ligne" }, { libelle: "Libellé de l’annexe" }, { libelle: "Montant", droite: true }], [["23", `<b>${echapper(LIBELLE_A1_23)}</b>`, `<b>${euros(fiche.l23)}</b>`]]));

  if (droits) {
    const noms = new Map(droits.associes.map(a => [a.code, `A${a.code} · ${a.nom}`]));
    const personnes = droitsCloture(droits);
    if (droits.cessions.length) {
      corps.push(section("Cessions de parts de la SCI pendant l’année"));
      corps.push(tableau([{ libelle: "Date" }, { libelle: "Cédant" }, { libelle: "Acquéreur" }, { libelle: "Droits cédés" },
        { libelle: "Parts", droite: true }, { libelle: "Référence de l’acte" }],
      droits.cessions.map(c => [echapper(formaterDateFr(c.jour)), echapper(noms.get(c.cedant) ?? ""), echapper(noms.get(c.acheteur) ?? ""),
        ({ pleine: "Pleine propriété", nue: "Nue-propriété", usufruit: "Usufruit" })[c.droit], String(c.parts), echapper(c.acte)])));
    }
    corps.push(section("Droits au 31 décembre et personnes présentes pendant l’année"));
    corps.push(tableau([{ libelle: "Identité" }, { libelle: "Pleine propriété", droite: true }, { libelle: "Nue-propriété", droite: true },
      { libelle: "Usufruit", droite: true }], droits.associes.map(a => {
      const positions = personnes.get(a.code)!;
      return [echapper(noms.get(a.code) ?? ""), String(positions.pleine), String(positions.nue), String(positions.usufruit)];
    })));
    if (droits.demembrements.length) corps.push(tableau([{ libelle: "Nu-propriétaire" }, { libelle: "Usufruitier" }, { libelle: "Parts", droite: true }],
      droits.demembrements.map(d => [echapper(noms.get(d.nu) ?? ""), echapper(noms.get(d.usufruitier) ?? ""), String(d.parts)])));
  }
  corps.push(section("Annexe 2 (2072-S-A2), cadre IX : quote-part de chaque associé"));
  corps.push(`<p>Capital de la société : ${fiche.totalParts.toLocaleString("fr-FR")} parts. Complétez les renseignements d’identité, naissance, adresse et dates d’entrée dans l’annexe.</p>`);
  for (const q of fiche.quotesParts) {
    // Le nom de l'associé et ses cinq lignes restent sur la même page (la ligne A partait seule en bas de page).
    corps.push(`<div style="break-inside:avoid-page;page-break-inside:avoid">${sousSection(`${q.associe.nom} — ${q.associe.parts.toLocaleString("fr-FR")} part${q.associe.parts > 1 ? "s" : ""}${droits ? " ouvrant droit au revenu courant" : ""} (${pourcentage(q.associe.parts, fiche.totalParts)})`)}`);
    corps.push(tableau([{ libelle: "Ligne" }, { libelle: "Libellé de l’annexe" }, { libelle: "Montant", droite: true }, { libelle: "Sur la 2044 de l’associé" }], LIGNES_A2.map(l => {
      const montant = l.code === "A" ? euros(q.A) : l.code === "B" ? euros(q.B) : l.code === "D" ? euros(q.D) : l.code === "E" ? `<b>${euros(q.E)}</b>` : `non suivi par ${MARQUE.nom}`;
      return [l.code, echapper(l.libelle), montant, `ligne ${l.report}`];
    })) + "</div>");
  }
  corps.push(`<p>Chaque associé reporte sa quote-part dans la rubrique 110 de sa déclaration n° 2044 (une colonne par société), en ajoutant ligne 113 les intérêts des emprunts qu’il a lui-même contractés pour acheter ses parts, détaillés rubrique 410 (notice 2044, § 110). La société remet à chaque associé une attestation annuelle du détail des revenus et des charges (notice 2072-S) : ce tableau peut l’aider à la rédiger ; aucun modèle officiel n’a été lu.</p>`);
  // 30/11/2026 — réponse de l'expert-comptable (point 4), relue sur les textes : la dispense de 2044 est une faculté (notice 2044, § 110 ;
  // BOFiP BOI-RFPI-DECLA-30, § 70, version du 09/04/2026) ; la case 4BA ne reçoit qu'un bénéfice (notice 2044, § 420).
  corps.push(`<p>Un associé qui n’a pas d’autres revenus fonciers que ceux de parts de sociétés immobilières non soumises à l’impôt sur les sociétés est dispensé de déclaration n° 2044 : il peut porter ses revenus directement case 4BA de sa déclaration n° 2042, en joignant une note annexe (coordonnées des sociétés, revenus par société, intérêts de ses emprunts personnels) (notice 2044, § 110 ; BOFiP, BOI-RFPI-DECLA-30, § 70). La case 4BA ne reçoit qu’un bénéfice : si sa quote-part est un déficit, sa répartition entre les cases 4BB et 4BC se calcule aux lignes 430 à 442 de la déclaration n° 2044 ; ces textes ne traitent pas ce cas pour l’associé dispensé.</p>`);

  corps.push(section("À compléter dans la déclaration"));
  corps.push(`<ul>${[
    "Cadre II : dénomination, adresse et siège de la société, date de clôture, gérant, nombre d’associés, nombre et montant nominal des parts.",
    "Cadre III : produits financiers (R6), plus-values (R7) et moins-values (R8) de cession réalisées par la société.",
    "Cadre IV : nature de chaque immeuble (codes A et B), déduction spécifique éventuelle, acquisition dans l’année.",
    droits ? "Cadres V et VIII : occupants à titre gratuit et cessions réalisées par la société." : "Cadres V, VI et VIII : occupants à titre gratuit, cessions de parts, cessions réalisées par la société.",
    "Annexe 1, lignes 4, 9 bis, 11, 15, 19, 20 et 22, si elles concernent la société ; annexe 2, lignes 20 à 24.",
  ].map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`);

  const hors: string[] = [];
  if (recap.chargesRecuperees !== 0) hors.push(`${eur(recap.chargesRecuperees)} de ${LIBELLE_RECETTES_EXCLUES} : ni revenus, ni charges déductibles.`);
  if (recap.teomExclue !== 0) hors.push(`${eur(recap.teomExclue)} de ${LIBELLE_DEPENSES_EXCLUES}.`);
  if (recap.fondsTravauxAlur > 0) hors.push(`${eur(recap.fondsTravauxAlur)} versés au fonds de travaux ALUR : ils se déduisent l’année où les travaux sont réalisés.`);
  if (recap.nonDeductible !== 0) hors.push(`${eur(recap.nonDeductible)} de dépenses que vous avez qualifiées non déductibles.`);
  if (hors.length) { corps.push(section("Hors de cette fiche")); corps.push(`<ul>${hors.map(v => `<li>${echapper(v)}</li>`).join("")}</ul>`); }

  corps.push(`<div class="mentions"><p>Source des lignes et libellés : ${echapper(millesime.source)}. Montants : livre recettes-dépenses de ${MARQUE.nom}, pièces qualifiées (règles ${echapper(recap.versionRegles)}). Fiche établie le ${echapper(formaterDateFr(contexte.jour))}.</p><p>Cette fiche est une aide au calcul à partir de vos propres choix de qualification et des parts que vous avez saisies ; elle ne vaut ni déclaration, ni conseil fiscal.</p></div>`);

  return assemblerPage({
    f: new Fusion(),
    titreDocument: `Fiche d’aide SCI (2072-S) — revenus ${annee}`,
    nomPied: "Fiche d’aide 2072-S · document non officiel",
    reference: `2072S-${annee}`,
    corps: corps.join("\n"),
  });
}
