import { formaterDateHeureParis } from "./heure-paris";

// L'identifiant de stockage reste dans les liens. Le numéro annuel de suivi
// se lit de la même façon dans le dossier, la carte de mission et l'agenda.
export function dossierLisible(numero: string) {
  const suivi = /^INC-(\d{4})-(\d+)$/.exec(numero);
  if (suivi) return `Dossier n° ${suivi[2]} de ${suivi[1]}`;
  const ancien = /^INC-(\d+)$/.exec(numero);
  return ancien ? `Dossier n° ${ancien[1]}` : "Dossier d’intervention";
}

export function titreAlerteLisible(titre: string) {
  return titre.replace(/\bINC-[\da-z-]+/gi, dossierLisible);
}

// Les pièces d'origine gardent leur numéro. Pour les références techniques,
// les listes indiquent la date de dépôt à côté du client et du montant.
export function factureLisible(numero: string, depot?: string, prefixe = "Facture n°") {
  const technique = /^(?:FA-|FAC-|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$)/i;
  if (!technique.test(numero)) return `${prefixe} ${numero}`;
  const annuel = /^(?:FA|FAC)-(\d{4})-(\d+)$/i.exec(numero);
  if (annuel) return `Facture n° ${annuel[2]} de ${annuel[1]}`;
  return depot ? "Facture enregistrée le " + formaterDateHeureParis(depot) : "Facture";
}

export function annulationLisible(numero: string, depot: string) {
  return factureLisible(numero, depot).replace(/^Facture/, "Annule la facture");
}
