import { FUSEAU_PARIS } from "@/lib/heure-paris";

export type Plage = { debut: string; fin: string };
export type Creneau = Plage & { id: string };
export type Planning = { confirme: Creneau | null; depose: boolean; desaccord: boolean };
export type Proposition = { cle: string; dates: Plage[] };

const format = new Intl.DateTimeFormat("sv-SE", {
  timeZone: FUSEAU_PARIS, dateStyle: "short", timeStyle: "short", hourCycle: "h23",
});

// Le formulaire saisit des minutes civiles à Paris, indépendamment du téléphone.
// Retenir uniquement un instant qui revient à la minute saisie. Le passage
// à l’heure d’été peut en donner zéro et celui à l’heure d’hiver deux.
export function instantParis(heure: string) {
  if (typeof heure !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(heure)) throw new Error("Date incorrecte.");
  const candidats = ["+01:00","+02:00"].map(offset => new Date(heure + offset))
    .filter(d => Number.isFinite(d.getTime()) && format.format(d).replace(" ", "T") === heure);
  if (candidats.length !== 1) throw new Error("Heure de Paris inexistante ou ambiguë.");
  return candidats[0].toISOString();
}

export function lireProposition(p: Proposition): Proposition {
  if (typeof p.cle !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(p.cle)
    || !Array.isArray(p.dates) || p.dates.length < 1 || p.dates.length > 64) {
    throw new Error("Indiquez de une à 64 disponibilités.");
  }
  const dates = p.dates.map(({ debut, fin }) => {
    const plage = { debut: instantParis(debut), fin: instantParis(fin) };
    if (plage.debut >= plage.fin || debut.slice(0,10) !== fin.slice(0,10)) throw new Error("Plage incorrecte.");
    return plage;
  }).sort((a,b) => a.debut.localeCompare(b.debut));
  if (dates.some((d,i) => i > 0 && dates[i-1].fin > d.debut)) throw new Error("Créneaux en double ou superposés.");
  return { cle: p.cle, dates };
}

// Les deux listes sont normalisées par lireProposition. On garde l’intersection
// réelle des heures, sans exposer les autres disponibilités à l’autre personne.
export function plagesCommunes(a: Plage[], b: Plage[]) {
  const communes: Plage[] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const debut = a[i].debut > b[j].debut ? a[i].debut : b[j].debut;
    const fin = a[i].fin < b[j].fin ? a[i].fin : b[j].fin;
    if (debut < fin) communes.push({ debut, fin });
    if (a[i].fin <= b[j].fin) i++;
    else j++;
  }
  return communes;
}
