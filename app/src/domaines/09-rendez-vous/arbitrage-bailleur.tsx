"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { NOTE_FUSEAU } from "@/lib/heure-paris";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireAccord, type Accord, type AlertePlanning } from "./arbitrage";
import { libelle, lireDates } from "./agenda";
import type { Creneau } from "./reservation";

export function Arbitrage({ alerte, arbitrerAction }: {
  alerte: AlertePlanning;
  arbitrerAction: (accord: Accord) => Promise<Creneau>;
}) {
  const [date, retenir] = useState<Creneau>();
  const [erreur, alerter] = useState("");
  const [envoi, changer] = useState(false);
  const verrou = useRef(false);
  if (date) return <p role="status">Rendez-vous confirmé le {libelle(date)}. L’alerte est close.</p>;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const donnees = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget,donnees);
    verrou.current = true;
    changer(true);
    alerter("");
    try {
      const accord = { ...alerte, ...lireDates(donnees)[0], confirme: donnees.has("accord") };
      lireAccord(accord);
      retenir(await arbitrerAction(accord));
      confirmerSoumission(donnees);
    } catch {
      alerter("Rendez-vous non confirmé. Vérifiez la date et actualisez le dossier pour relire l’alerte.");
    } finally { verrou.current = false; changer(false); }
  }}>
    <h2 className="text-xl font-semibold">Rendez-vous à arbitrer</h2>
    <p>Aucun créneau commun libre. Contactez l’artisan et le locataire, puis indiquez l’horaire convenu avec eux.</p>
    <p>{NOTE_FUSEAU}</p>
    <fieldset disabled={envoi} className="grid min-w-0 grid-cols-2 gap-3">
      <legend className="mb-2">Horaire convenu</legend>
      <label className="col-span-2">Date<Input className="min-h-11" type="date" name="jour" required /></label>
      <label>Début<Input className="min-h-11" type="time" name="debut" required /></label>
      <label>Fin<Input className="min-h-11" type="time" name="fin" required /></label>
      <label className="col-span-2 flex min-h-11 items-center gap-3">
        <input type="checkbox" name="accord" required />L’artisan et le locataire ont accepté cet horaire.
      </label>
    </fieldset>
    {erreur && <p role="alert">{erreur}</p>}
    <BoutonEnvoi className="min-h-11" enCours={envoi}>Enregistrer l’accord</BoutonEnvoi>
  </form>;
}
