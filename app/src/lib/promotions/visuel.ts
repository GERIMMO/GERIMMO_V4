import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CHARTE_GERIMMO } from "@/lib/charte-gerimmo";
import { MARQUE } from "@/lib/marque";
import { rendreImageMarketing } from "@/lib/documents/rendu";
import { GRATUITE_PROMOTION, THEMES, type GabaritPromotion } from "./contenu";

type SujetVisuel = { theme: string; gabarit: GabaritPromotion; variante_visuelle: number; gratuit: boolean };
type Assets = { logo: string; titre: string; interface: string; tableau: string };
let chargement: Promise<Assets> | undefined;

function assets() {
  if (!chargement) {
    chargement = Promise.all([
      readFile(join(process.cwd(), "public/logo/gerimmo-officiel.png")),
      readFile(join(process.cwd(), "src/app/polices/manrope-latin-wght-normal.woff2")),
      readFile(join(process.cwd(), "src/app/polices/figtree-latin-wght-normal.woff2")),
      readFile(join(process.cwd(), "public/illustrations/tableau-thira-demo.jpg")),
    ]).then(([logo, titre, interface_, tableau]) => ({
      logo: logo.toString("base64"), titre: titre.toString("base64"), interface: interface_.toString("base64"), tableau: tableau.toString("base64"),
    })).catch(erreur => { chargement = undefined; throw erreur; });
  }
  return chargement;
}

const echapper = (texte: string) => texte.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function composition(gabarit: GabaritPromotion, details: readonly string[], gratuit: boolean, capture: string) {
  const etapes = details.map((d, i) => `<div class="ligne"><i>${i + 1}</i><span>${echapper(d)}</span></div>`).join("");
  const tableau = `<div class="ecran"><div class="barre">Mon espace propriétaire <b>Démonstration</b></div><div class="apercu"><div>Logements <strong>2</strong></div><div>À traiter <strong>1</strong></div></div><div class="rang"><span>Appartement démo</span><strong>Suivi ouvert</strong></div><div class="rang"><span>Studio démo</span><strong>À jour</strong></div></div>`;
  switch (gabarit) {
    case "tableau": return `<div class="scene tableau"><img class="capture" src="data:image/jpeg;base64,${capture}" alt="Tableau de bord de démonstration"><small>Capture du tableau de bord · données fictives</small></div>`;
    case "appareils": return `<div class="scene appareils">${tableau}<div class="mobile"><b>Mes locations</b>${etapes}</div><small>Aperçu de démonstration · données fictives</small></div>`;
    case "gratuit": return `<div class="scene offre"><strong>${gratuit ? GRATUITE_PROMOTION : "Découvrez l’espace propriétaire"}</strong>${etapes}</div>`;
    case "solution": return `<div class="scene solution"><div><b>Le dossier à suivre</b>${etapes}</div><div class="reponse"><b>Au même endroit</b><span>Les informations liées à votre location</span></div></div>`;
    case "nouveaute": return `<div class="scene nouveaute"><b>À découvrir dans Thira</b>${etapes}</div>`;
    default: return `<div class="scene fonction">${etapes}</div>`;
  }
}

export async function htmlVisuelPromotion(sujet: SujetVisuel) {
  const theme = THEMES.find(t => t.id === sujet.theme);
  if (!theme) throw new Error("Le thème du visuel est indisponible.");
  const ressources = await assets();
  const c = CHARTE_GERIMMO;
  const direction = 25 + sujet.variante_visuelle;
  const fond = sujet.variante_visuelle % 2 ? "#eae8df" : "#f4f1e8";
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
  <title>${echapper(theme.titre)} — ${MARQUE.nom}</title>
  <style>
    @font-face{font-family:Manrope;src:url(data:font/woff2;base64,${ressources.titre}) format('woff2');font-weight:200 800}
    @font-face{font-family:Figtree;src:url(data:font/woff2;base64,${ressources.interface}) format('woff2');font-weight:300 900}
    *{box-sizing:border-box}html,body{margin:0;min-height:100%;background:${fond};color:${c.encre}}
    body{width:1080px;height:1350px;font:36px/1.26 Figtree,Arial,sans-serif}
    main{height:100%;display:flex;flex-direction:column;padding:75px 78px 67px;border:1px solid #d5c9ab;background:linear-gradient(${direction}deg,${fond},#f8f6ef)}
    header{display:flex;align-items:center;gap:32px;color:${c.nuit};font-weight:740;font-size:30px}
    header img{width:143px;height:113px;object-fit:contain;border-radius:20px}
    h1{font:800 88px/1.03 Manrope,Arial,sans-serif;letter-spacing:-.043em;margin:77px 0 42px;max-width:900px;overflow-wrap:break-word}
    .scene{display:grid;align-content:center;gap:18px;position:relative;min-height:530px;padding:38px;border-radius:34px;background:${c.nuit};color:white;border:2px solid #243b52;box-shadow:0 18px 35px #0e263226}
    .ligne{display:flex;align-items:center;gap:23px;padding:17px 20px;border:1px solid #bca97e60;border-radius:17px;background:#ffffff12;font-weight:650}
    i{display:grid;place-items:center;width:54px;height:54px;flex:none;border-radius:50%;background:#e2c789;color:${c.encre};font-style:normal;font-size:28px}
    .fonction{padding-inline:62px}.offre>strong,.nouveaute>b{font:750 53px/1.1 Manrope,Arial,sans-serif;color:#f0dcad;margin:0 0 11px}
    .solution{grid-template-columns:1.55fr 1fr;gap:21px}.solution b{display:block;color:#f0dcad;margin:0 0 17px}.solution .ligne{margin-bottom:10px;font-size:27px}
    .reponse{align-self:center;background:#28445d;padding:25px;border-radius:19px;font-size:29px}
    .ecran{background:#fffaf0;color:${c.encre};border:8px solid #77909e;border-radius:25px;padding:20px;font-size:28px}
    .barre,.rang{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #ddd7c8}
    .barre b{font-size:21px;color:#62543a}.apercu{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:17px 0}
    .apercu div{padding:17px;background:#efe6d2;border-radius:12px}.apercu strong{display:block;font-size:46px;color:${c.nuit}}
    .rang strong{color:#3f654a;font-size:23px}.tableau small,.appareils small{font-size:23px;color:#f1dfb8;margin-top:8px}
    .capture{width:100%;border:5px solid #77909e;border-radius:20px;display:block}
    .appareils{grid-template-columns:minmax(0,1fr) 235px}.appareils small{grid-column:1/-1}.appareils .ecran{padding:15px}.appareils .barre{font-size:23px}
    .mobile{align-self:center;border:7px solid #e2c789;border-radius:26px;background:#243c56;padding:15px;font-size:21px}
    .mobile .ligne{gap:7px;margin-top:9px;padding:8px;font-size:17px}.mobile i{width:29px;height:29px;font-size:17px}
    footer{margin-top:auto;padding-top:33px;display:flex;justify-content:space-between;align-items:center;gap:18px;color:${c.nuit};font-size:29px;font-weight:700}
    .domaine{background:${c.nuit};color:white;border-radius:40px;padding:17px 29px}
  </style><main><header><img src="data:image/png;base64,${ressources.logo}" alt="${MARQUE.nom}"><span>Gestion locative des propriétaires</span></header>
  <h1>${echapper(theme.titre)}</h1>${composition(sujet.gabarit, theme.details, sujet.gratuit, ressources.tableau)}
  <footer><span>${sujet.gratuit && sujet.gabarit !== "gratuit" ? GRATUITE_PROMOTION : "Particuliers et SCI"}</span><span class="domaine">www.${MARQUE.domaine}</span></footer></main></html>`;
}

export async function jpegPromotion(sujet: SujetVisuel) {
  return rendreImageMarketing(await htmlVisuelPromotion(sujet));
}
