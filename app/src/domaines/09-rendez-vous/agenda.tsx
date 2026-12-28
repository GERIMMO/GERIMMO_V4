"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { NOTE_FUSEAU, formaterDateHeureParis, formaterHeureParis } from "@/lib/heure-paris";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireProposition, type Plage, type Proposition, type Creneau, type Planning } from "./reservation";

export function libelle(c: Creneau) {
  return formaterDateHeureParis(c.debut) + " – " + formaterHeureParis(c.fin);
}

export function lireDates(donnees: FormData) {
  const jours = donnees.getAll("jour"), debuts = donnees.getAll("debut"), fins = donnees.getAll("fin");
  return jours.map((jour,i) => ({ debut: jour + "T" + debuts[i], fin: jour + "T" + fins[i] }));
}

export function ChampsHoraires({ report = false, exemple }: { report?: boolean; exemple?: Plage }) {
  const [nombre, modifier] = useState(report ? 3 : 1);
  return <>
    {Array.from({ length: nombre }, (_,i) => <fieldset className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border p-3" key={i}>
      <legend>Créneau {i+1}</legend>
      <label className="col-span-2">Date<Input className="min-h-11" type="date" name="jour" defaultValue={i ? undefined : exemple?.debut.slice(0,10)} required /></label>
      <label>Début<Input className="min-h-11" type="time" name="debut" defaultValue={i ? undefined : exemple?.debut.slice(11)} required /></label>
      <label>Fin<Input className="min-h-11" type="time" name="fin" defaultValue={i ? undefined : exemple?.fin.slice(11)} required /></label>
    </fieldset>)}
    {!report && nombre < 64 && <button className="min-h-11 underline" type="button" onClick={() => modifier(nombre + 1)}>Ajouter un créneau</button>}
    {!report && nombre > 1 && <button className="min-h-11 underline" type="button" onClick={() => modifier(nombre - 1)}>Retirer le dernier</button>}
  </>;
}

export function Agenda({ planning, deposerAction, exemple }: {
  planning: Planning;
  deposerAction: (p: Proposition) => Promise<Planning>;
  exemple?: Plage;
}) {
  const [vue, actualiser] = useState(planning);
  const [envoi, changer] = useState(false);
  const [erreur, alerter] = useState("");
  const verrou = useRef(false);
  const dernier = useRef<Proposition | null>(null);
  if (vue.confirme) return <section className="mx-auto grid max-w-lg gap-2 p-4">
    <h1 className="text-xl font-semibold">Rendez-vous confirmé</h1>
    <p role="status">{libelle(vue.confirme)}</p><p>{NOTE_FUSEAU}</p>
  </section>;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const donnees = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    changer(true);
    alerter("");
    try {
      const dates = lireDates(donnees);
      if (!dernier.current || JSON.stringify(dates) !== JSON.stringify(dernier.current.dates)) {
        dernier.current = { dates, cle: crypto.randomUUID() };
      }
      lireProposition(dernier.current);
      actualiser(await deposerAction(dernier.current));
      confirmerSoumission(donnees);
    } catch {
      alerter("Enregistrement impossible. Vérifiez vos horaires ou actualisez le rendez-vous avant de réessayer.");
    } finally { verrou.current = false; changer(false); }
  }}>
    <h1 className="text-xl font-semibold">Vos disponibilités</h1>
    <p>Indiquez quand vous êtes disponible. Dès que chacun a répondu, le premier créneau commun libre est réservé automatiquement.</p>
    <p>{NOTE_FUSEAU}</p>
    {vue.desaccord ? <p role="status">Aucun créneau commun libre. Vous pouvez proposer d’autres horaires.</p>
      : vue.depose && <p role="status">Disponibilités enregistrées. En attente de l’autre personne.</p>}
    <fieldset disabled={envoi} className="grid min-w-0 gap-4">
      <legend className="mb-3">{vue.depose ? "Remplacer vos horaires" : "Une seule plage suffit"}</legend>
      <ChampsHoraires exemple={exemple} />
    </fieldset>
    {erreur && <p role="alert">{erreur}</p>}
    <BoutonEnvoi className="min-h-11" enCours={envoi}>
      {vue.depose ? "Remplacer mes disponibilités" : "Enregistrer mes disponibilités"}
    </BoutonEnvoi>
  </form>;
}
