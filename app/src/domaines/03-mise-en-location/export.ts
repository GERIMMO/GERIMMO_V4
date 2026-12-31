import "server-only";
import sharp from "sharp";
import { echapper } from "@/lib/documents/gabarit";
import { creerZip, type EntreeZip } from "@/lib/zip";
import { preparerAnnonce, type Apercu, type SourceAnnonce } from "./annonce";
import { couleurs } from "./couleurs";
import type { Fiche } from "./fiche";
import type { Classe } from "./loyers";
import type { Offre } from "./vacance";

type Version = Pick<Fiche, "organisationId" | "lotId" | "evenementVacanceId" | "revision">;
type Photo = Version & { autorisee: boolean; jpeg: Uint8Array };
type Annonce = NonNullable<Apercu["annonce"]>;
export type ActionExport = "copier" | "telecharger";
export type Sortie =
  | { type:"refus"; motifs:string[] }
  | { type:"copier"; texte:string }
  | { type:"telecharger"; archive:Uint8Array };

// Projection de confiance, relue par 00 dans la session du propriétaire
// à chaque clic. Aucune URL fournie par le navigateur, aucun accès distant.
export type LectureExport = {
  source: SourceAnnonce;
  aujourdHui: string;
  etat: Offre["etat"];
  supportCompatible: boolean;
  visite: Version & { codePublic: string; active: boolean };
  photos: readonly Photo[];
};

function correspond(a: Version, b: Version) {
  return a.organisationId === b.organisationId && a.lotId === b.lotId
    && a.evenementVacanceId === b.evenementVacanceId && a.revision === b.revision;
}

function etiquette(nom: keyof typeof couleurs, classe: Classe) {
  const niveaux = Array.from("ABCDEFG", (lettre, index) => {
    const x = 14 + index * 84;
    const cadre = lettre === classe ? `<rect x="${x-4}" y="48" width="82" height="74" rx="8" fill="#152238"/>` : "";
    return `${cadre}<rect x="${x}" y="52" width="74" height="66" fill="white"/>
      <rect x="${x}" y="52" width="74" height="30" fill="${couleurs[nom][index]}"/>
      <text x="${x+37}" y="109" text-anchor="middle">${lettre}</text>`;
  });
  // Uniquement des constantes et une classe contrôlée. Le fichier livré
  // au propriétaire est une image plate, sans script ni ressource externe.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="606" height="136">
    <rect width="100%" height="100%" fill="white"/>
    <g font-family="sans-serif" font-size="24" font-weight="bold" fill="#152238">
      <text x="12" y="32">${nom} · Classe ${classe}</text>${niveaux.join("")}</g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function rendu(a: Annonce, lien: string, photos: string[]) {
  const paragraphes = (lignes: string[]) => lignes.map(t => "<p>" + echapper(t) + "</p>").join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${echapper(a.titre)}</title>
    <style>body{max-width:42rem;margin:auto;padding:1rem;font:1rem/1.5 sans-serif;color:#152238;overflow-wrap:anywhere}
    img{display:block;max-width:100%;margin:1rem 0}strong{font-size:1.35rem}</style></head>
    <body><h1>${echapper(a.titre)}</h1><p>${echapper(a.logement)}</p><strong>${echapper(a.prix)}</strong>
    ${paragraphes(a.frais)}
    <img src="energie.png" alt="Énergie · Classe ${a.classe}">
    <img src="climat.png" alt="Climat · Classe ${a.climat}">
    ${paragraphes(a.informations)}<p><a href="${lien}">Voir les disponibilités</a></p>
    ${photos.map((nom,i) => `<img src="${nom}" alt="Photo du logement ${i+1}">`).join("")}</body></html>`;
}

export async function exporterAnnonce(attendue: Version, action: ActionExport, origine: string,
  relire: () => Promise<LectureExport | null>): Promise<Sortie> {
  const lecture = await relire();
  if (!lecture || !correspond(attendue, lecture.source.fiche) || lecture.etat !== "ouverte") {
    return { type:"refus", motifs:["Rouvrez la version actuelle de l’annonce depuis votre espace."] };
  }
  const { source, aujourdHui, visite, photos } = lecture;
  const { annonce, blocages } = preparerAnnonce(source, aujourdHui);
  if (!annonce) return { type:"refus", motifs:blocages };
  if (lecture.supportCompatible !== true) {
    return { type:"refus", motifs:["Ce support ne permet pas de reprendre toutes les mentions et les étiquettes."] };
  }
  if (!correspond(attendue, visite) || visite.active !== true || typeof visite.codePublic !== "string"
      || !/^[a-zA-Z0-9-]{12,100}$/.test(visite.codePublic) || !origine.startsWith("https://")
      || !URL.canParse(origine) || new URL(origine).origin !== origine) {
    return { type:"refus", motifs:["Vérifiez le lien public de visite."] };
  }
  if (!photos.every(p => correspond(attendue,p) && p.autorisee === true &&
    p.jpeg instanceof Uint8Array && p.jpeg[0] === 255 && p.jpeg[1] === 216 && p.jpeg[2] === 255)) {
    return { type:"refus", motifs:["Vérifiez les photos et leur autorisation de diffusion."] };
  }

  const lien = origine + "/visites/" + visite.codePublic;
  const texte = [annonce.titre, annonce.logement, annonce.prix, ...annonce.frais,
    "Énergie · Classe " + annonce.classe, "Climat · Classe " + annonce.climat, ...annonce.informations,
    "Voir les disponibilités", lien].join("\n");
  if (action === "copier") return { type:"copier", texte };
  if (action !== "telecharger") throw new Error("Choisissez une action proposée pour cette annonce.");

  const fichiers: EntreeZip[] = [
    { nom:"annonce.txt", contenu:texte },
    { nom:"energie.png", contenu:await etiquette("Énergie", annonce.classe) },
    { nom:"climat.png", contenu:await etiquette("Climat", annonce.climat) },
  ];
  const noms: string[] = [];
  for (const photo of photos) {
    // Réencoder sans les coordonnées GPS, le nom du fichier ni les autres métadonnées.
    const contenu = await sharp(photo.jpeg).autoOrient().jpeg().toBuffer();
    const nom = "photo-" + (noms.length + 1) + ".jpg";
    fichiers.push({ nom, contenu });
    noms.push(nom);
  }
  fichiers.push({ nom:"annonce.html", contenu:rendu(annonce, lien, noms) });
  const date = new Date(aujourdHui + "T00:00:00Z");
  return { type:"telecharger", archive:creerZip(fichiers.map(f => ({ ...f, date }))) };
}
