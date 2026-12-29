// Socle de rendu des documents (sprint « Documents-0 »).
//
// L'ADN vient des épreuves `pdf-vierges/` (version 2026.11) : A4, corps
// Caladea 10,5 pt, titres en capitales très espacées entre deux filets,
// cartouches méta en deux colonnes, tableaux à filets fins, pied
// « Réf · Modèle · Empreinte · Généré avec Thira ». Les COULEURS, elles,
// ne viennent plus des épreuves mais de la charte de l'application — voir
// le bloc CHARTE ci-dessous.
//
// Règle de fusion : pendant l'assemblage, une donnée absente est matérialisée
// et collectée. La barrière commune `refusDocumentIncomplet` interdit ensuite
// le rendu PDF tant que cette liste n'est pas vide.

import { createHash } from "node:crypto";
import { CSS_POLICES } from "./polices";
import { ORIGINE_DEFINITIVE_SITE } from "@/lib/site";
import { jourDuMois } from "@/lib/jour-du-mois";
import { MARQUE } from "../marque";

export const VERSION_MODELES = "2026.11-g8";
// Le domaine de marque imprimé est identique sur les PDF de tous les déploiements.
export const DOMAINE_PIED_DOCUMENT = new URL(ORIGINE_DEFINITIVE_SITE).hostname;

// ------------------------------------------------------------------
// La charte, en valeurs imprimables
// ------------------------------------------------------------------
// Un PDF n'a ni feuille de style ni jetons CSS : la valeur doit bien être
// écrite quelque part. Elle l'est ICI, UNE FOIS — même patron que
// `src/lib/page-erreur-fichier.ts`, qui a résolu le 2026-09-11 le même
// problème pour les routes qui servent un fichier.
//
// Jusqu'ici, gabarit.ts portait une charte PARALLÈLE : un laiton #9a7b3f
// quand l'application dit #854f0b, des filets, des gris et une crème tous
// décalés d'un cran. Un mandant recevait donc des documents qui ne
// ressemblaient pas au produit, et la marque blanche (module 17) ne les
// atteignait pas : une agence qui changeait ses couleurs ne changeait pas
// ses PDF. C'était le plus gros trou restant du module.
//
// Chaque entrée nomme le jeton de src/app/globals.css qu'elle reflète. Si
// la charte bouge, ce bloc est le SEUL à suivre — la feuille du document
// comme le pied de page puppeteer (qui vit hors de cette feuille) s'y
// alimentent tous les deux.
const CHARTE = {
  encre: "#14304f",           // --encre : titres, filets de titre, bandeaux
  surEncre: "#f5efe3",        // --sur-encre : texte posé sur un aplat encre
  laiton: "#854f0b",          // --or-texte : le laiton LISIBLE sur fond clair
  laitonFilet: "#c9a227",     // --or : liseré et pastille — jamais du texte
  corps: "#1c2024",           // --corps : corps de texte
  texteSecondaire: "#4a4844", // --texte-secondaire : mentions légales
  libelle: "#6e675a",         // --libelle : étiquettes, pied, champs à remplir
  creme: "#faf7f0",           // --creme : fond d'un encadré
  filet: "#e4dcca",           // --filet
  filetLeger: "#f1efe8",      // --filet-leger
} as const;

// ------------------------------------------------------------------
// Collecte des champs : valeur ou libellé d'épreuve
// ------------------------------------------------------------------
export class Fusion {
  manquants: string[] = [];
  /** Phase 3, lot 46 (T19) : l'origine de l'en-tête imprimé (enTete), que la liste « À renseigner » suit. */
  emetteur?: EmetteurEnTete;
  // Phase 3, lot 48 (U04) : un même libellé sert à l'en-tête et au corps (« domicile ou siège social » : l'agence en en-tête, le
  // bailleur au corps d'un contrat) et la liste n'en garde qu'une entrée. Les champs vides de l'en-tête sont notés à part
  // (`enTeteEnCours`, posé par enTete), pour que le lien « renseigner » suive l'information qui manque vraiment.
  enTeteEnCours = false;
  private readonly videsEnTete = new Set<string>();
  private readonly videsAilleurs = new Set<string>();
  // Reprise du lot 48 (U04, U06) : « adresse électronique » sert aussi au bailleur ET au locataire d'un contrat, et la qualité
  // d'un bailleur vide ne dit pas s'il existe. Les champs vides du bloc du BAILLEUR (corps d'un contrat ou d'un acte, rendu
  // par `bailleur`) sont notés à part : le lien mène à la fiche du détenteur, ou à la détention du lot s'il n'y en a aucun.
  private blocBailleurEnCours = false;
  private readonly videsBailleur = new Set<string>();

  // Une valeur présente s'imprime ; absente, le libellé de l'épreuve reste
  // en réserve et le champ est compté manquant (une seule fois par libellé).
  // `nom`, s'il est donné, est ce que la liste des manquants affiche à la
  // place du libellé d'épreuve : « cave, grenier, balcon… » reste imprimé sur
  // les pointillés du contrat, mais l'utilisateur lit « autres parties du
  // logement » et sait quel champ ouvrir (retour recette 01/10).
  champ(valeur: string | number | null | undefined, libelle: string, nom?: string): string {
    const v = valeur === null || valeur === undefined ? "" : String(valeur).trim();
    if (v !== "") return `<span class="v">${echapper(v)}</span>`;
    const manquant = nom ?? libelle;
    if (!this.manquants.includes(manquant)) this.manquants.push(manquant);
    (this.enTeteEnCours ? this.videsEnTete : this.videsAilleurs).add(manquant);
    if (this.blocBailleurEnCours) this.videsBailleur.add(manquant);
    return `<span class="fusion">${echapper(libelle)}</span>`;
  }

  /**
   * Le bloc du bailleur, rendu tel quel (même texte, mêmes champs, même ordre) : seuls ses manques sont notés à part
   * (reprise du lot 48). Appelé dans le gabarit, à la place du bloc : l'ordre de la liste « À renseigner » ne change pas.
   */
  bailleur(rendu: () => string): string {
    const avant = this.blocBailleurEnCours;
    this.blocBailleurEnCours = true;
    try {
      return rendu();
    } finally {
      this.blocBailleurEnCours = avant;
    }
  }

  date(iso: string | null | undefined, libelle = "jj/mm/aaaa"): string {
    return this.champ(iso ? formaterDateFr(iso) : null, libelle);
  }

  montant(n: number | string | null | undefined, libelle = "montant"): string {
    if (n === null || n === undefined || n === "") return this.champ(null, libelle);
    return this.champ(eur(Number(n)), libelle);
  }

  /** Les manquants restés vides dans l'en-tête SEULEMENT (lot 48, U04) ; un libellé vide aussi ailleurs n'y figure pas. */
  get seulementEnTete(): string[] {
    return this.manquants.filter((m) => this.videsEnTete.has(m) && !this.videsAilleurs.has(m));
  }

  /** Les manquants restés vides dans le bloc du bailleur (reprise du lot 48), qu'ils manquent aussi ailleurs ou non. */
  get auBailleur(): string[] {
    return this.manquants.filter((m) => this.videsBailleur.has(m));
  }
}

// Un champ EXPRESSÉMENT FACULTATIF au sens du contrat type (téléphone, IBAN) :
// la valeur si elle existe, un tiret sinon — jamais compté manquant. Sans ça,
// une organisation sans téléphone imprimait le mot « facultatif » sur des
// pointillés, puis s'entendait dire d'aller renseigner « facultatif » sur son
// profil. La règle vivait dans bail-nu.ts ; deux autres endroits y
// répondaient autrement — elle est désormais commune (11/09).
export function facultatif(valeur: string | number | null | undefined): string {
  const v = valeur === null || valeur === undefined ? "" : String(valeur).trim();
  return v ? `<span class="v">${echapper(v)}</span>` : "—";
}

// Une clause laissée vide au sens du contrat : « Néant. » — une clause
// volontairement vide n'est pas une donnée manquante.
export function ouNeant(valeur: string | null | undefined): string {
  const v = valeur?.trim();
  return v ? `<span class="v">${echapper(v)}</span>` : "Néant.";
}

export function echapper(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Un JOUR (« AAAA-MM-JJ ») est une date du calendrier : il s'écrit tel quel (midi du jour, lu dans le même fuseau, ne change
// jamais de jour). Un INSTANT (l'heure de production `new Date().toISOString()`, un horodatage de la base comme la signature d'un
// état des lieux) s'écrit au jour de PARIS : lu dans le fuseau du serveur (UTC chez Vercel), un document produit à 0 h 30 à Paris
// portait la date de la veille dans « Fait le » et « Établi le » (décision du dirigeant du 15/10/2026, point 5).
export function formaterDateFr(iso: string): string {
  const options = { day: "2-digit", month: "2-digit", year: "numeric" } as const;
  if (iso.length <= 10) return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", options);
  return new Date(iso).toLocaleDateString("fr-FR", { ...options, timeZone: "Europe/Paris" });
}

// « septembre 2026 » pour un mois (AAAA-MM ou AAAA-MM-JJ). Né pour le rapport de gestion (catalogue-gestion), remonté ici en
// phase 3 (lot 36) pour que le journal, les relances et les titres de classement écrivent le mois de la même façon.
export function moisEnToutesLettres(mois: string): string {
  const [a, m] = mois.slice(0, 7).split("-").map(Number);
  if (!a || !m) return mois;
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function eur(n: number): string {
  return `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

// Un nombre de la base (surface, volume, index de compteur) au format français : virgule décimale, milliers séparés par
// une espace insécable, aucun zéro inutile (« 45 », « 24,5 », « 4 521,3 »). Imprimé tel que la base le rend (« 45.00 »,
// 210.5), il sortait au format anglais au milieu de montants en euros français (phase 3 : C10, C27, C39, C62). Jusqu'à six
// décimales : un index relevé n'est jamais arrondi en deçà de ce qui a été saisi.
export function nombreFr(valeur: number | string): string {
  const texte = String(valeur).trim();
  const n = typeof valeur === "number" ? valeur : Number(texte);
  if (texte === "" || !Number.isFinite(n)) return texte;
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
}

// Le point qui clôt une phrase après un texte saisi : rien quand la saisie finit déjà par une ponctuation finale. Le
// modèle ajoutait toujours son point : « … à la signature de l'acte.. » (phase 3 : C38, C85).
export function pointFinal(saisie: string | null | undefined): string {
  return /[.!?…]$/.test((saisie ?? "").trim()) ? "" : ".";
}

// Le jour du mois d'une échéance tel qu'il s'écrit : « le 1er », puis « le 2 », « le 15 »… (phase 3 : S10). La règle vit dans
// lib/jour-du-mois.ts (module sans dépendance, partagé avec les écrans depuis le lot 43) ; elle reste exportée ici.
export { jourDuMois };

// La typographie d'un contrat. Un bail préparé pour la signature avant la version g8 se relit, pour recalculer
// l'empreinte de son circuit (`typographieArchivee`, ou `presentationArchivee` pour un bail d'avant #331 ; voir
// communs.ts), avec la typographie d'alors : `TYPOGRAPHIE_ARCHIVEE` reproduit octet pour octet ce qu'il imprimait,
// défauts compris. Elle ne sert jamais à un document remis.
export type Typographie = {
  archivee: boolean;
  nombre: (valeur: number | string) => string;
  jour: (jour: number | string | null | undefined) => number | string | null;
  point: (saisie: string | null | undefined) => string;
  classe: (nom: "annonce" | "fait-a") => string;
  /**
   * Petites reprises du lot T2 (T2R-2, T2R-3) : mise en page des baux, par un style porté par l'élément lui-même. La feuille
   * commune n'est PAS touchée : elle entre dans le HTML, donc dans l'empreinte, de tous les documents signés en ligne
   * (avenant, état des lieux, acte de cautionnement…), qui n'ont pas de rendu archivé. Rien sous la typographie archivée :
   * le rendu d'un bail déjà préparé reste le même, octet pour octet.
   *  - `insecable` : attribut d'un alinéa qui ne se coupe pas entre deux pages (clause de solidarité, liste des annexes) ;
   *  - `finEnsemble` : ouverture et fermeture du bloc qui garde ensemble la rubrique des annexes et les signatures — le
   *    bloc « Date et signatures » ne part plus seul sur une page. (Une consigne « pas de saut avant les signatures » ne
   *    suffit pas : le moteur d'impression coupait alors entre deux rangées de cadres de signature.)
   */
  insecable: string;
  finEnsemble: [string, string];
  pourcent: string;
};

const STYLE_INSECABLE = "break-inside:avoid-page;page-break-inside:avoid";

export const TYPOGRAPHIE: Typographie = {
  archivee: false,
  nombre: nombreFr,
  jour: jourDuMois,
  point: pointFinal,
  classe: (nom) => ` class="${nom}"`,
  insecable: ` style="${STYLE_INSECABLE}"`,
  finEnsemble: [`<div data-fin-ensemble style="${STYLE_INSECABLE}">`, "</div>"],
  pourcent: "\u00a0%",
};

const TYPOGRAPHIE_ARCHIVEE: Typographie = {
  archivee: true,
  nombre: (valeur) => String(valeur),
  jour: (jour) => jour ?? null,
  point: () => ".",
  classe: () => "",
  insecable: "",
  finEnsemble: ["", ""],
  pourcent: " %",
};

export function typographie(archivee: boolean | undefined): Typographie {
  return archivee ? TYPOGRAPHIE_ARCHIVEE : TYPOGRAPHIE;
}

// Un montant dit en toutes lettres (dépôt de garantie du bail — exigence du
// modèle type). Couvre 0 à 999 999,99 €, largement au-delà des loyers réels.
export function montantEnLettres(n: number): string {
  const unites = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
    "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const dizaines = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  function centaine(x: number): string {
    const c = Math.floor(x / 100), r = x % 100;
    let s = c ? (c > 1 ? `${unites[c]} cent` : "cent") + (r ? " " : c > 1 && !r ? "s" : "") : "";
    if (r) {
      if (r < 20) s += unites[r];
      else {
        const d = Math.floor(r / 10), u = r % 10;
        const dz = dizaines[d];
        if (d === 7 || d === 9) s += `${dz}${u === 1 && d === 7 ? " et " : "-"}${unites[10 + u]}`;
        else s += dz + (u === 1 && d !== 8 ? " et un" : u ? `-${unites[u]}` : d === 8 ? "s" : "");
      }
    }
    return s;
  }
  const entier = Math.floor(n), cents = Math.round((n - entier) * 100);
  const milliers = Math.floor(entier / 1000), reste = entier % 1000;
  let s = "";
  if (milliers) s += (milliers > 1 ? `${centaine(milliers)} ` : "") + "mille" + (reste ? " " : "");
  if (reste || !milliers) s += centaine(reste) || (milliers ? "" : "zéro");
  s = s.trim() + (entier > 1 ? " euros" : " euro");
  if (cents) s += ` et ${centaine(cents)} centime${cents > 1 ? "s" : ""}`;
  return s;
}

// ------------------------------------------------------------------
// Briques HTML de l'épreuve
// ------------------------------------------------------------------
/**
 * Phase 3, lot 46 (T19) : d'où vient l'en-tête imprimé. « detenteurs » : les détenteurs du lot (bailleurs), hors espace d'agence ;
 * leur adresse et leur commune se complètent sur leur fiche. « espace » : l'espace de travail ; elles se complètent sur son profil.
 */
export type EmetteurEnTete = "detenteurs" | "espace";

export type EnTeteExpediteur = {
  nom: string | null | undefined;
  adresse: string | null | undefined;
  email: string | null | undefined;
  telephone?: string | null;
  contactGestion?: boolean;
  emetteur?: EmetteurEnTete;
  emailFacultatif?: boolean;
};

// Bloc expéditeur + cartouche référence, sous filet (page 1 de chaque épreuve)
export function enTete(
  f: Fusion,
  exp: EnTeteExpediteur,
  cartouche: { libelle: string; reference: string | null | undefined; etabliLe: string }
): string {
  if (exp.emetteur) f.emetteur = exp.emetteur;
  // Lot 48 (U04) : mêmes champs, dans le même ordre ; seuls leurs manques sont notés comme venant de l'en-tête.
  f.enTeteEnCours = true;
  try {
    const nom = f.champ(exp.nom, "nom et prénom(s), ou dénomination");
    const adresse = f.champ(exp.adresse, "domicile ou siège social");
    const email = exp.emailFacultatif ? facultatif(exp.email) : f.champ(exp.email, "adresse électronique");
    const reference = f.champ(cartouche.reference, "référence");
    const etabli = f.date(cartouche.etabliLe);
    return `<header class="entete">
    <div class="exp">
      <div class="exp-nom">${nom}</div>
      <div>${adresse}</div>
      <div>${exp.contactGestion ? "Contact de gestion : " : ""}${email}&nbsp;&nbsp;·&nbsp;&nbsp;${facultatif(exp.telephone)}</div>
    </div>
    <div class="cartouche-ref">
      <div>${echapper(cartouche.libelle)} <span class="mini">n°</span></div>
      <div class="exp-nom">${reference}</div>
      <div>Établi le ${etabli}</div>
    </div>
  </header>`;
  } finally {
    f.enTeteEnCours = false;
  }
}

// Titre du document entre deux filets encre + sous-titre laiton + base légale.
// `sousTitre` est du HTML DÉJÀ ASSEMBLÉ (la plupart des modèles y glissent un
// `f.date(...)`) : au contraire de `titrePrincipal` et des bases légales, il
// n'est pas échappé ici — c'est à l'appelant d'échapper toute valeur brute.
export function titre(titrePrincipal: string, sousTitre: string, basesLegales: string[]): string {
  return `<div class="bloc-titre">
    <h1>${echapper(titrePrincipal)}</h1>
    ${sousTitre ? `<div class="sous-titre">${sousTitre}</div>` : ""}
  </div>
  ${basesLegales.length ? `<div class="base-legale">${basesLegales.map(echapper).join("<br/>")}</div>` : ""}`;
}

export function section(t: string): string {
  return `<h2>${echapper(t)}</h2>`;
}

export function sousSection(t: string): string {
  return `<h3>${echapper(t)}</h3>`;
}

// Cartouches méta en 2 colonnes (BAILLEUR / LOCATAIRE…)
export function cartouches(paires: [string, string][]): string {
  const cases = paires
    .map(([lib, contenu]) => `<div class="case"><div class="etiquette">${echapper(lib)}</div><div>${contenu}</div></div>`)
    .join("");
  return `<div class="cartouches">${cases}</div>`;
}

// `fin` (phase 3, reprise du lot 53, W33) : des rangées déjà assemblées (un solde, une clôture) posées après la dernière ligne,
// avec elle, dans une dernière section insécable. Chrome ne revient pas dans un tableau terminé pour y couper plus tôt : ce
// qui suivait le tableau en le « gardant avec lui » (break-before:avoid) partait quand même seul en tête de page, ou se
// coupait (« Fait à » sans signature, image sans son libellé). Dans le tableau, la coupure se fait entre ses sections.
// Sans `fin`, le HTML est inchangé.
export function tableau(colonnes: { libelle: string; droite?: boolean }[], lignes: string[][], fin = ""): string {
  const tetes = colonnes
    .map((c) => `<th${c.droite ? ' class="d"' : ""}>${echapper(c.libelle)}</th>`)
    .join("");
  const rangees = (ls: string[][]) => ls
    .map((l) => `<tr>${l.map((cell, i) => `<td${colonnes[i]?.droite ? ' class="d"' : ""}>${cell}</td>`).join("")}</tr>`)
    .join("");
  if (!fin) return `<table><thead><tr>${tetes}</tr></thead><tbody>${rangees(lignes)}</tbody></table>`;
  return `<table><thead><tr>${tetes}</tr></thead><tbody>${rangees(lignes.slice(0, -1))}</tbody><tbody style="break-inside:avoid-page;page-break-inside:avoid">${rangees(lignes.slice(-1))}${fin}</tbody></table>`;
}

// Cartouche de signature à bandeau encre
export function cadreSignature(titreCadre: string, contenu: string): string {
  return `<div class="signature"><div class="bandeau">${echapper(titreCadre)}</div><div class="zone">${contenu}</div></div>`;
}

// Signature de l'émetteur (chantier documentaire 08/09) : l'image
// préenregistrée de l'organisation, apposée sur les documents qu'elle émet
// SEULE (quittances, reçus, courriers) — jamais sur un bail ni un EDL, où la
// signature est un acte des parties. Sans image : la zone reste vierge, à
// signer à la main.
export function blocSignatureEmetteur(nom: string | null | undefined, img: string | null): string {
  return `<div class="sig-emetteur">
    <div class="sig-libelle">Signature</div>
    ${img ? `<img src="${img}" alt="" class="sig-image"/>` : `<div class="sig-vide"></div>`}
    ${nom ? `<div class="sig-nom">${echapper(String(nom))}</div>` : ""}
  </div>`;
}

// La ligne « Fait à … le … » porte la classe `fait-a` : la feuille la garde avec ce qui précède et avec la signature
// qui suit (phase 3 : un avis d'échéance laissait la signature seule en page 2).
export function faitA(f: Fusion, ville: string | null | undefined, dateIso: string, suite = "."): string {
  return `<p class="fait-a">Fait à ${f.champ(ville, "commune")}, le ${f.date(dateIso)}${suite}</p>`;
}

// « Fait à …, le » d'un acte que les parties datent en le signant (avenants, inventaires du mobilier) : la date reste à compléter, comme dans les
// baux, au lieu du jour de génération imprimé au-dessus de cadres vides (phase 3, C23). Ce n'est pas une donnée manquante.
export function faitALaSignature(f: Fusion, ville: string | null | undefined, suite = "."): string {
  return `<p class="fait-a">Fait à ${f.champ(ville, "commune")}, le <span class="fusion">date effective à compléter lors de la signature</span>${suite}</p>`;
}

// La ligne de total posée sous un tableau, dans son propre tableau : la feuille ne la laisse jamais seule en haut d'une
// page (phase 3 : « Total des retenues après vétusté » imprimé seul en tête de la page 5 d'un état des lieux de sortie).
// `montant` est du HTML déjà assemblé (souvent un `f.montant(...)`).
export function ligneTotal(libelle: string, montant: string): string {
  return `<table class="ligne-total"><tbody><tr class="total"><td><b>${echapper(libelle)}</b></td><td class="d"><b>${montant}</b></td></tr></tbody></table>`;
}

// ------------------------------------------------------------------
// Page complète
// ------------------------------------------------------------------
export type DocumentAssemble = {
  html: string;
  // Pied puppeteer (répété sur chaque page)
  piedHtml: string;
  titreDocument: string;
  reference: string;
  empreinte: string;
  manquants: string[];
  /** L'origine de l'en-tête imprimé, quand il vient d'`expediteur` (lot 46, T19). */
  emetteur?: EmetteurEnTete;
  /** Les manquants vides dans l'en-tête seulement (Fusion.seulementEnTete, lot 48, U04). */
  seulementEnTete?: string[];
  /** Les manquants vides dans le bloc du bailleur d'un contrat ou d'un acte (Fusion.auBailleur, reprise du lot 48). */
  videsBailleur?: string[];
};

export function assemblerPage(params: {
  f: Fusion;
  titreDocument: string;
  nomPied: string;
  reference: string;
  corps: string;
  /** Feuille g7, sans les correctifs g8 : réservée au recalcul de l'empreinte d'un circuit de signature déjà enregistré. */
  feuilleArchivee?: boolean;
}): DocumentAssemble {
  const empreinte = createHash("sha256").update(params.corps).digest("hex").slice(0, 16);
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>
<title>${echapper(params.titreDocument)}</title>
<style>${CSS_POLICES}${params.feuilleArchivee ? CSS_DOCUMENT_G7 : CSS_DOCUMENT}</style></head>
<body>${params.corps}</body></html>`;
  const piedHtml = piedDePage(params.nomPied, params.reference, empreinte);
  return {
    html,
    piedHtml,
    titreDocument: params.titreDocument,
    reference: params.reference,
    empreinte,
    manquants: params.f.manquants,
    ...(params.f.emetteur ? { emetteur: params.f.emetteur } : {}),
    ...(params.f.seulementEnTete.length ? { seulementEnTete: params.f.seulementEnTete } : {}),
    ...(params.f.auBailleur.length ? { videsBailleur: params.f.auBailleur } : {}),
  };
}

// Pied fidèle à l'épreuve : nom du doc · Réf/Modèle/Empreinte · pagination,
// puis la ligne de marque. Le pied est un document À PART, rendu par le
// moteur d'impression : il n'a ni la feuille ci-dessous ni les fontes
// embarquées — d'où le serif système et les styles en ligne. Ses couleurs,
// elles, viennent du même CHARTE que la feuille : c'était le seul endroit du
// produit où le laiton du pied (#9a7b3f) ne ressemblait à celui de nulle part.
// La gouttière est en POINTS, comme le corps (`padding:44pt 56pt`) : en
// pixels, le filet du pied débordait le bloc de texte de ~28 px de chaque côté.
function piedDePage(nom: string, reference: string, empreinte: string): string {
  return `<div style="width:100%;font-family:Georgia,'Times New Roman',serif;color:${CHARTE.libelle};font-size:6.5px;padding:0 56pt;">
    <div style="border-top:0.5px solid ${CHARTE.filet};padding-top:4px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
      <span>${echapper(nom)}</span>
      <span>Réf. ${echapper(reference)} · Modèle ${VERSION_MODELES} · Empreinte ${empreinte}</span>
      <span style="white-space:nowrap;">Page <span class="pageNumber"></span> / <span class="totalPages"></span></span>
    </div>
    <div style="text-align:center;padding-top:3px;">
      <span style="color:${CHARTE.encre};letter-spacing:3px;font-size:7.5px;">${MARQUE.nomCapitales}</span>
      <span>&nbsp;&nbsp;Document généré avec ${MARQUE.nom}&nbsp;&nbsp;</span>
      <span style="color:${CHARTE.laiton};">${echapper(DOMAINE_PIED_DOCUMENT)}</span>
    </div>
  </div>`;
}

// La charte de l'application, en CSS d'impression. Une seule source de
// valeurs : CHARTE, tout en haut du fichier.
//
// La feuille g7 reste écrite telle quelle : un contrat préparé pour la signature avant la version g8 se relit avec elle
// pour recalculer son empreinte (`feuilleArchivee`). Les correctifs g8 viennent après elle et l'emportent.
const CSS_DOCUMENT_G7 = `
  :root { --encre:${CHARTE.encre}; --sur-encre:${CHARTE.surEncre};
          --laiton:${CHARTE.laiton}; --laiton-filet:${CHARTE.laitonFilet};
          --texte:${CHARTE.corps}; --texte-secondaire:${CHARTE.texteSecondaire};
          --libelle:${CHARTE.libelle}; --creme:${CHARTE.creme};
          --filet:${CHARTE.filet}; --filet-leger:${CHARTE.filetLeger}; }
  * { margin:0; padding:0; box-sizing:border-box; }
  html { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { font-family:'Caladea', Georgia, serif; font-size:10.5pt; color:var(--texte);
         line-height:1.55; padding:44pt 56pt 0; }
  @media print {
    @page { margin-top:44pt; }
    body { padding-top:0; }
  }
  .entete { display:flex; justify-content:space-between; align-items:flex-end;
            border-bottom:0.75pt solid var(--encre); padding-bottom:8pt; margin-bottom:18pt;
            font-size:8pt; color:var(--libelle); break-inside:avoid-page; page-break-inside:avoid; }
  .entete .exp-nom { font-weight:700; }
  .cartouche-ref { text-align:right; }
  .mini { font-size:6.5pt; color:var(--libelle); }
  .bloc-titre { border-top:0.75pt solid var(--encre); border-bottom:0.75pt solid var(--encre);
                text-align:center; padding:16pt 0 14pt; margin-bottom:10pt;
                break-inside:avoid-page; page-break-inside:avoid; }
  h1 { font-size:23pt; color:var(--encre); letter-spacing:0.32em; font-weight:700;
       text-transform:uppercase; }
  .sous-titre { color:var(--laiton); font-size:11pt; letter-spacing:0.22em;
                text-transform:uppercase; margin-top:6pt; }
  .base-legale { text-align:center; font-style:italic; font-size:7pt; color:var(--libelle);
                 margin:4pt 0 16pt; break-inside:avoid-page; page-break-inside:avoid; }
  h2 { font-size:13pt; color:var(--encre); letter-spacing:0.14em; text-transform:uppercase;
       font-weight:700; border-bottom:0.75pt solid var(--encre); padding-bottom:4pt;
       margin:20pt 0 10pt; break-after:avoid-page; page-break-after:avoid; }
  h3 { color:var(--laiton); font-size:10.5pt; font-weight:700; margin:12pt 0 6pt;
       break-after:avoid-page; page-break-after:avoid; }
  h2 + *, h3 + * { break-before:avoid-page; page-break-before:avoid; }
  p, li { orphans:3; widows:3; break-inside:avoid-page; page-break-inside:avoid; }
  p { margin:6pt 0; text-align:justify; }
  li { margin:3pt 0; }
  .fusion { font-style:italic; font-size:8pt; color:var(--libelle);
            border-bottom:0.75pt dotted var(--libelle); padding:0 14pt; white-space:nowrap; }
  .v { border-bottom:0.75pt dotted var(--filet); padding:0 2pt; }
  .cartouches { display:grid; grid-template-columns:1fr 1fr; gap:0 28pt;
                border-top:0.5pt solid var(--filet); margin:14pt 0;
                break-inside:avoid-page; page-break-inside:avoid; }
  .cartouches .case { border-bottom:0.5pt solid var(--filet); padding:7pt 0 8pt;
                      break-inside:avoid-page; page-break-inside:avoid; }
  .etiquette { color:var(--laiton); font-size:7.5pt; letter-spacing:0.14em;
               text-transform:uppercase; margin-bottom:3pt; }
  table { width:100%; border-collapse:collapse; margin:8pt 0; }
  thead { display:table-header-group; }
  tfoot { display:table-footer-group; }
  th { color:var(--laiton); font-size:7.5pt; letter-spacing:0.14em; text-transform:uppercase;
       text-align:left; font-weight:700; border-bottom:0.75pt solid var(--encre);
       padding:4pt 6pt 4pt 0; }
  td { border-bottom:0.5pt solid var(--filet-leger); padding:6pt 6pt 6pt 0;
       vertical-align:top; }
  th.d, td.d { text-align:right; padding-right:0; }
  th.d + th, td.d + td { padding-left:8pt; }
  tr, th, td { break-inside:avoid-page; page-break-inside:avoid; }
  .total { font-weight:700; color:var(--encre); border-top:0.75pt solid var(--encre); }
  .bloc-signataires { break-inside:avoid-page; page-break-inside:avoid; }
  .signatures { display:grid; grid-template-columns:1fr 1fr; gap:16pt; margin-top:12pt;
                break-inside:avoid-page; page-break-inside:avoid; }
  .signature { break-inside:avoid-page; page-break-inside:avoid; }
  .signature .bandeau { background:var(--encre); color:var(--sur-encre); font-weight:700;
                        padding:5pt 10pt; font-size:10pt; }
  .signature .zone { border:0.5pt solid var(--filet); border-top:none; min-height:70pt;
                     padding:8pt 10pt; font-size:8pt; color:var(--libelle); }
  .signatures-mention { margin-top:12pt; }
  .signatures-mention .signature:first-child .zone { min-height:270pt; }
  .signatures-mention .signature + .signature { margin-top:12pt; width:50%; }
  .mentions { font-size:8.5pt; color:var(--texte-secondaire); }
  .mentions p { margin:4pt 0; }
  .encadre { border-left:2.25pt solid var(--laiton-filet); background:var(--creme);
             padding:8pt 12pt; margin:10pt 0; break-inside:avoid-page; page-break-inside:avoid; }
  .deux-col { display:grid; grid-template-columns:1fr 1fr; gap:0 28pt;
              break-inside:avoid-page; page-break-inside:avoid; }
  .sig-emetteur { margin-top:14pt; margin-left:auto; width:180pt; text-align:center;
                  break-inside:avoid-page; page-break-inside:avoid; }
  .sig-libelle { color:var(--laiton); font-size:7.5pt; letter-spacing:0.14em;
                 text-transform:uppercase; margin-bottom:4pt; }
  .sig-image { max-height:52pt; max-width:170pt; }
  .sig-vide { height:44pt; border-bottom:0.75pt dotted var(--filet); }
  .sig-nom { font-size:8.5pt; color:var(--texte-secondaire); margin-top:3pt; }
  img, figure { break-inside:avoid-page; page-break-inside:avoid; }
  .saut { break-before:page; page-break-before:always; }
  .centre { text-align:center; }
`;

// Correctifs g8 (phase 3 de la mission palier 1, lot 35 : mise en forme et mise en page des documents).
const CSS_CORRECTIFS_G8 = `
  /* Un long paragraphe peut se couper entre deux pages, trois lignes au moins de chaque côté. Insécable, il partait
     entier à la page suivante : la page 1 du bail nu restait blanche aux deux cinquièmes, le titre « II — Objet du
     contrat » seul en bas (C11, C28). Un paragraphe de cinq lignes ou moins ne se coupe donc toujours pas. */
  p { break-inside:auto; page-break-inside:auto; }
  /* Le paragraphe qui annonce la suite (« … ainsi déterminé : », « … les pièces suivantes : ») reste avec elle. */
  .annonce { break-after:avoid-page; page-break-after:avoid; }
  /* « Fait à … le … » ne quitte ni ce qui précède ni la signature qui suit : jamais de signature seule sur une page
     (C51, C53, C69). */
  .fait-a { break-before:avoid-page; page-break-before:avoid; break-after:avoid-page; page-break-after:avoid; }
  /* Sans marge intérieure : elle laissait un blanc visible avant la ponctuation (« Lyon , le 23/11/2026 . », C75). */
  .v { padding:0; }
  /* Une colonne chiffrée ne coupe jamais un montant : « 520,00 » d'un côté, « € » à la ligne (C44, C87). */
  td.d { white-space:nowrap; }
  /* La ligne de total reste sous son tableau, jamais seule en haut d'une page (C45). */
  table.ligne-total { break-before:avoid-page; page-break-before:avoid; }
`;

const CSS_DOCUMENT = CSS_DOCUMENT_G7 + CSS_CORRECTIFS_G8;
