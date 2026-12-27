import { formaterDateHeureParis } from "./heure-paris";

// L'identifiant de stockage reste dans les liens. Le numéro annuel de suivi
// se lit de la même façon dans le dossier, la carte de mission et l'agenda.
export function dossierLisible(numero: string) {
  const suivi = /^INC-(\d{4})-(\d+)$/.exec(numero);
  if (suivi) return `Dossier n° ${suivi[2]} de ${suivi[1]}`;
  const ancien = /^INC-(\d+)$/.exec(numero);
  if (ancien) return `Dossier n° ${ancien[1]}`;
  return "Dossier d’intervention" + finReference(numero);
}

export function titreAlerteLisible(titre: string) {
  return titre.replace(/\bINC-[\da-z-]+/gi, dossierLisible);
}

// Seuls les anciens identifiants techniques sont abrégés. La fin de la
// référence permet de rapprocher deux entrées même dans la même minute.
function finReference(numero: string) {
  const fin = numero.split("-").pop() || "";
  const extrait = fin.length < 3 ? numero.slice(-6) : fin.slice(-4);
  return extrait ? ` (fin …${extrait})` : "";
}

// La présentation des séries annuelles conserve le préfixe, l’année et le
// numéro avec ses zéros. Les pièces et les numéros enregistrés restent intacts.
export function factureLisible(numero: string, depot?: string, prefixe = "Facture n°") {
  const serie = /^(FA|FAC)-(?:(\d{4})-)?(.+)$/i.exec(numero);
  const automatique = /^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[a-f0-9]{32})$/i;
  if (!serie && !automatique.test(numero)) return `${prefixe} ${numero}`;
  if (serie) {
    const [, code, annee, rang] = serie;
    const technique = automatique.test(rang) || (/^[a-f0-9]{8}(?:-|$)/i.test(rang) && !/^\d+$/.test(rang));
    if (!technique) return `Facture n° ${rang}${annee ? " de " + annee : ""} (série ${code})`;
  }
  const titre = depot ? "Facture enregistrée le " + formaterDateHeureParis(depot) : "Facture";
  return titre + finReference(numero);
}

export function annulationLisible(numero: string, depot: string) {
  return factureLisible(numero, depot).replace(/^Facture/, "Annule la facture");
}
