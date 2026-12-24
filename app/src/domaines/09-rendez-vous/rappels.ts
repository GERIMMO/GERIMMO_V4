import { FUSEAU_PARIS } from "@/lib/heure-paris";

export type Echeance = "j7" | "veille";
export type Destinataire = "artisan" | "locataire";
export type EtatRappel = "attente" | "suspendu" | "echec" | "simule" | "envoye" | "obsolete";

const jour = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSEAU_PARIS, dateStyle: "short" });
export const jourParis = (date: Date) => jour.format(date);

// Comparer deux jours du calendrier de Paris. Une nuit de changement
// d’heure dure une heure de plus ou de moins, sans décaler le rappel.
export function echeanceRappel(confirme: Date, debut: Date, maintenant: Date): Echeance | null {
  if (![confirme,debut,maintenant].every(d => Number.isFinite(d.getTime()))
    || confirme > maintenant || maintenant >= debut) return null;
  const jours = (Date.parse(jourParis(debut)) - Date.parse(jourParis(maintenant))) / 86400000;
  if (jours === 1) return "veille";
  if (jours === 7 && jourParis(confirme) < jourParis(maintenant)) return "j7";
  return null;
}

export function lireTicket(ticket: string) {
  if (typeof ticket !== "string" || !/^[A-Z][A-Z0-9-]{2,39}$/.test(ticket)) throw new Error("Ticket de reprise requis.");
  return ticket;
}
