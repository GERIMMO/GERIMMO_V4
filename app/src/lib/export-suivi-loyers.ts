import { neutraliserFormule } from "./csv-sur";
import { assemblerPage, echapper, Fusion, tableau, titre } from "./documents/gabarit";
import { eur, moisEnFrancais } from "./ged";
import { LIBELLE_REPRIS_AU_DECOMPTE } from "./libelle-decompte-depart";
import { ventilerLoyersMensuels, type MontantsLoyerMensuels } from "./loyers-parc-mois";

const colonnesMontants = [
  { cle: "attendu", libelle: "Attendu" },
  { cle: "recu", libelle: "Reçu" },
  { cle: "compense", libelle: "Compensé" },
  { cle: "aEncaisser", libelle: "À encaisser" },
  { cle: "reprisAuDecompte", libelle: LIBELLE_REPRIS_AU_DECOMPTE },
] as const;
type LigneExport = Parameters<typeof ventilerLoyersMensuels>[0][number] & { lot_nom: string; locataire: string | null };
type LoyerARattacher = Pick<LigneExport, "lot_nom" | "montant_du">;

const titreARattacher = "Loyers à rattacher, exclus du total";
const decrireLoyerARattacher = (l: LoyerARattacher) => `${l.lot_nom} · ${eur(Number(l.montant_du))} demandé`;

function preparerRapport(lignes: ReadonlyArray<LigneExport>, totaux: MontantsLoyerMensuels, format: (valeur: number) => string, colonnesFixes = false) {
  const facultatives = ["compense", "reprisAuDecompte"];
  const montants = colonnesFixes ? colonnesMontants : colonnesMontants.filter(c => !facultatives.includes(c.cle) || totaux[c.cle] !== 0);
  const valeurs = (ligne: MontantsLoyerMensuels) => montants.map(c =>
    facultatives.includes(c.cle) && ligne[c.cle] === 0 ? "" : format(ligne[c.cle]));
  return {
    colonnes: ["Logement", "Locataire", ...montants.map(c => c.libelle)],
    lignes: lignes.map(ligne => {
      const montants = ventilerLoyersMensuels([ligne]);
      if (!montants) throw new Error("Montants de l’échéance indisponibles.");
      return { noms: [ligne.lot_nom, ligne.locataire ?? ""], valeurs: valeurs(montants) };
    }),
    total: ["Total", "", ...valeurs(totaux)],
  };
}

export function csvSuiviLoyers(lignes: ReadonlyArray<LigneExport>, totaux: MontantsLoyerMensuels, aRattacher: ReadonlyArray<LoyerARattacher> = []) {
  function texte(valeur: string) { return `"${neutraliserFormule(valeur.trim()).replaceAll('"', '""')}"`; }
  const rapport = preparerRapport(lignes, totaux, v => v.toFixed(2).replace(".", ","), true);
  // Les loyers exclus restent une note, en dehors des colonnes à additionner.
  const notes = aRattacher.length ? [titreARattacher, ...aRattacher.map(decrireLoyerARattacher)] : [];
  return "\ufeff" + [
    rapport.colonnes,
    ...rapport.lignes.map(l => [...l.noms.map(texte), ...l.valeurs]),
    rapport.total,
    ...notes.map(note => [texte(note), ...Array<string>(rapport.colonnes.length - 1).fill("")]),
  ].map(l => l.join(";")).join("\r\n") + "\r\n";
}

export function documentSuiviLoyers(lignes: ReadonlyArray<LigneExport>, totaux: MontantsLoyerMensuels, contexte: {
  mois: string; espace: string; selection: string; aRattacher?: ReadonlyArray<LoyerARattacher>;
}) {
  const rapport = preparerRapport(lignes, totaux, eur);
  const aRattacher = contexte.aRattacher ?? [];
  return assemblerPage({
    f: new Fusion(), titreDocument: "Suivi des loyers", nomPied: "Suivi des loyers", reference: contexte.mois,
    corps: titre("Suivi des loyers", echapper(`${moisEnFrancais(contexte.mois)} · ${contexte.espace} · ${contexte.selection}`), [])
      + `<p>Récapitulatif de gestion des échéances sélectionnées. Les avances et les crédits non imputés sont exclus.</p>`
      + tableau(rapport.colonnes.map((libelle, i) => ({ libelle, droite: i >= 2 })), [
        ...rapport.lignes.map(l => [...l.noms.map(echapper), ...l.valeurs]),
        rapport.total,
      ])
      + (totaux.reprisAuDecompte > 0 ? "<p>Les montants repris au décompte de départ sont exclus du montant à encaisser. Les décomptes sont accessibles dans le détail des loyers.</p>" : "")
      + (aRattacher.length ? `<h2>${titreARattacher}</h2><ul>${aRattacher.map(l => `<li>${echapper(decrireLoyerARattacher(l))}</li>`).join("")}</ul>` : ""),
  });
}
