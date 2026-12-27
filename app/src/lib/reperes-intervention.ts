import { formaterDateHeureParis } from "./heure-paris";

// L'identifiant de stockage reste dans les liens. Le numéro annuel de suivi
// se lit de la même façon dans le dossier, la carte de mission et l'agenda.
export function dossierLisible(numero: string) {
  const suivi = /^INC-(\d{4})-(\d+)$/.exec(numero);
  return suivi ? `Dossier n° ${suivi[2]} de ${suivi[1]}` : "Dossier d’intervention";
}

export function titreAlerteLisible(titre: string) {
  return titre.replace(/\bINC-[\da-z-]+/gi, dossierLisible);
}

// Les pièces d'origine gardent leur numéro. Pour les références techniques,
// les listes indiquent la date de dépôt à côté du client et du montant.
export function factureLisible(numero: string, depot?: string) {
  if (!/^FA-/i.test(numero)) return `Facture n° ${numero}`;
  const annuel = /^FA-(\d{4})-(\d+)$/.exec(numero);
  if (annuel) return `Facture n° ${annuel[2]} de ${annuel[1]}`;
  return depot ? "Facture enregistrée le " + formaterDateHeureParis(depot) : "Facture";
}
