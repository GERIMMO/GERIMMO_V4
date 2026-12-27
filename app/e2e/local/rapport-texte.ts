import type { DefautTexte } from "./texte-brut";

export type VueTexte = { ecran: string; capture: string; defauts: DefautTexte[] };

// Une ligne par occurrence, y compris si le même texte revient dans la vue.
// Un cas lu dans un espace client bloque toujours, même s'il est aussi en supervision.
export function resultatTexte(persona: string, vues: VueTexte[], inclureV09 = false) {
  const cas = vues.flatMap(v => v.defauts.map(d => ({ ecran: v.ecran, capture: v.capture, ...d })));
  const differe = persona === "superadmin" && !inclureV09;
  return {
    cas,
    bloquants: differe ? [] : cas,
    etat: !cas.length ? "Vérifié" : differe ? "V09 · Après publication" : "Échec du contrôle",
  };
}

function proteger(valeur: string) {
  return valeur.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// Rapport autonome dans l'archive navigateur, à côté des captures locales.
export function rapportTexte(persona: string, largeur: number, vues: VueTexte[], inclureV09 = false) {
  const { cas, etat } = resultatTexte(persona, vues, inclureV09);
  const titre = `Texte brut · ${proteger(persona)} · ${largeur} px`;
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${titre}</title>
    <style>body{font:16px/1.5 system-ui;margin:2rem;color:#132c46;background:#fffcf6}table{background:white;border-collapse:collapse;width:100%}td,th{text-align:left;padding:.6rem;border-bottom:1px solid #ddd;overflow-wrap:anywhere}a{color:#064a86}</style>
    <h1>${titre}</h1><p>${etat} · ${vues.length} vues · ${cas.length} occurrences</p>
    <table><thead><tr><th>Écran et capture</th><th>Motif</th><th>Extrait affiché</th></tr></thead><tbody>
    ${cas.map(c => `<tr><td><a href="./${proteger(c.capture)}">${proteger(c.ecran)}</a></td><td>${proteger(c.motif)}</td><td>${proteger(c.extrait)}</td></tr>`).join("\n")}
    </tbody></table></html>`;
}
