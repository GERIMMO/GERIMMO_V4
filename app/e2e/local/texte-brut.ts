// L'audit ne lit ni le HTML brut, ni les attributs de routage ou les champs cachés.
export type DefautTexte = { motif: string; extrait: string; ligne: number };

const formes: [string, RegExp][] = [
  ["mot avec soulignement", /[\p{L}\d]*_[\p{L}\d_]+|[\p{L}\d]+_/gu],
  ["unité en centimes", /(?<![\p{L}\d])(?:cents|centimes?)(?![\p{L}\d])/giu],
  ["identifiant", /\b(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-f0-9]{32}|(?<!-)(?=[a-f0-9]{0,7}[a-f])(?=[a-f0-9]{0,7}\d)[a-f0-9]{8}(?!-)|(?:FA|INC|DEV|FAC|INT|L60|RDV|BAIL|LOT|ORG|ID|TKT|USR|DOC)-[\p{L}\d-]+|(?:dossier|demande|test|mission|intervention|incident|réf\.?)\s*(?:·|:|#)?\s*[a-f0-9]{8})\b/giu],
  ["date technique", /\b\d{4}-\d\d-\d\dT\d\d:\d\d/gi],
  ["valeur technique", /\b(?:null|undefined|NaN)\b|\[object Object\]/gi],
  ["minuscule après ·", /·\s*\p{Ll}/gu],
];

// Un nombre seul peut être un jour, une durée, un compteur ou un code postal.
// On reconnaît les prix décimaux et les entiers annoncés par un libellé monétaire.
function montantSansEuro(avant: string, nombre: string, suite: string) {
  if (/(?:^|\()€\)?\s*$/.test(avant.trim()) || /^\s*(?:(?:TTC|HT)\s*)?€/i.test(suite)) return false;
  if (/^\s*(?:%|m²|m2\b|kWh|kg|km|jours?\b|mois\b|ans?\b|h\b|heures?\b|points?\b|documents?\b)/i.test(suite)) return false;
  return /[,.]\d{2}$/.test(nombre)
    || /^\s*(?:euros?|EUR|TTC|HT)\b/i.test(suite)
    || /(?:montant|prix|loyer|dépôt de garantie|solde|total|reste à (?:payer|régler|recevoir)|à régler|à payer|à rembourser|tarif|facturé|déclaré reçu|reçu déclaré|charges|coût|honoraires|somme|frais)(?:\s+(?:TTC|HT|mensuel|de|du|dû|à payer|total|unitaire|reçu|payé|déclaré|facturé|prévu|restant|net|brut))*\s*[:=]?\s*$/iu.test(avant);
}

export function releverTexteBrut(texte: string): DefautTexte[] {
  const erreurs: DefautTexte[] = [];
  const lignes = texte.replace(/·\s*\n\s*/g, "· ").split(/\n+/).map(l => l.trim()).filter(Boolean);
  for (const [i, valeur] of lignes.entries()) {
    const ligne = valeur.replace(/\s+/g, " ").trim();
    const ajouter = (motif: string, index: number) => erreurs.push({
      motif, ligne: i + 1, extrait: ligne.slice(Math.max(0, index - 42), index + 70),
    });
    for (const [motif, motifTexte] of formes) {
      for (const occurrence of ligne.matchAll(motifTexte)) ajouter(motif, occurrence.index);
    }
    for (const { 0: nombre, index } of ligne.matchAll(/(?<![\p{L}\d.,/-])(?<!\d:)[-−+]?\d+(?: \d{3})*(?:[,.]\d{2})?(?![\p{L}\d/-]|[.,:]\d)/gu)) {
      const avant = ligne.slice(0, index) || lignes[i - 1] || "";
      const suite = ligne.slice(index + nombre.length) || lignes[i + 1] || "";
      if (montantSansEuro(avant, nombre, suite)) ajouter("montant sans €", index);
    }
  }
  return erreurs;
}

// Exécuté par le navigateur juste avant chaque capture. Lire uniquement les
// textes rendus, même sous la ligne de flottaison d'une capture pleine page.
export function texteAffiche() {
  const morceaux: string[] = [];
  function lire(element: Element) {
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0" ||
      element.matches("script,style,template,noscript,.sr-only,[hidden]")) return;
    const bloc = !style.display.startsWith("inline") || element.tagName === "BR";
    if (bloc) morceaux.push("\n");
    if (element instanceof HTMLSelectElement) {
      morceaux.push(...Array.from(element.selectedOptions, o => o.label));
    } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      if (["text", "search", "tel", "number", "email", "url", "textarea"].includes(element.type)) {
        // Dans « Prix (€) [65,00] », l'unité appartient au libellé visible du champ.
        const libelle = element.closest("label")?.innerText.trim();
        morceaux.push(libelle?.endsWith("(€)") ? " " : "\n", element.value || element.placeholder);
      }
    } else {
      for (const enfant of element.childNodes) {
        if (enfant instanceof Element) {
          if (!(element instanceof HTMLDetailsElement) || element.open || enfant.tagName === "SUMMARY") lire(enfant);
        } else if (enfant instanceof Text) {
          const plage = document.createRange();
          plage.selectNodeContents(enfant);
          if (!plage.getClientRects().length) continue;
          const valeur = enfant.data.replace(/\s+/g, " ");
          morceaux.push(style.textTransform === "uppercase" ? valeur.toUpperCase() : valeur);
        }
      }
    }
    if (bloc) morceaux.push("\n");
  }
  lire(document.body);
  return morceaux.join("");
}
