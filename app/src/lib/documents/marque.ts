import { CHARTE_GERIMMO } from "@/lib/charte-gerimmo";
import { MARQUE } from "../marque";
import { couleurLisible, couleurValide, domaineValide, echapperMarque, enteteMarqueHtml, nomMarque, type MarqueOrganisation } from "../marque-organisation";
import { DOMAINE_PIED_DOCUMENT, type DocumentAssemble } from "./gabarit";

/** Only validated inline images enter the PDF; an agency logo cannot make Chromium fetch a remote URL. */
export function appliquerMarqueDocument(document: DocumentAssemble, marque: MarqueOrganisation | null): DocumentAssemble {
  if (!marque) return document;
  const accent = couleurLisible(couleurValide(marque.couleur_primaire) ? marque.couleur_primaire : CHARTE_GERIMMO.marque);
  const encre = couleurLisible(couleurValide(marque.couleur_secondaire) ? marque.couleur_secondaire : CHARTE_GERIMMO.encre);
  const css = `<style>:root{--encre:${encre};--sur-encre:#fff;--laiton:${accent};--laiton-filet:${accent};--creme:#f6f7fb}</style>`;
  const nom = echapperMarque(nomMarque(marque));
  const domaine = marque.domaine_personnalise_verifie_le && marque.domaine_personnalise && domaineValide(marque.domaine_personnalise)
    ? marque.domaine_personnalise
    : DOMAINE_PIED_DOCUMENT;
  return {
    ...document,
    html: document.html.replace("</head>", `${css}</head>`).replace("<body>", `<body>${enteteMarqueHtml(marque)}`),
    piedHtml: document.piedHtml
      .replace(`>${MARQUE.nomCapitales}</span>`, () => `>${nom}</span>`)
      .replace(`>${DOMAINE_PIED_DOCUMENT}</span>`, () => `>${echapperMarque(domaine)}</span>`),
  };
}
