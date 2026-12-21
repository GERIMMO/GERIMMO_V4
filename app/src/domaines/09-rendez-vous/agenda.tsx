"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { NOTE_FUSEAU, formaterDateHeureParis, formaterHeureParis } from "@/lib/heure-paris";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { lireProposition, type Proposition, type Creneau, type Planning } from "./reservation";

export function libelle(c: Creneau) {
  return formaterDateHeureParis(c.debut) + " – " + formaterHeureParis(c.fin);
}

export function lireDates(donnees: FormData) {
  const jours = donnees.getAll("jour"), debuts = donnees.getAll("debut"), fins = donnees.getAll("fin");
  return jours.map((jour,i) => ({ debut: jour + "T" + debuts[i], fin: jour + "T" + fins[i] }));
}

export function TroisDates({ exactement = false }: { exactement?: boolean }) {
  const [nombre, modifier] = useState(3);
  return <>
    {Array.from({ length: nombre }, (_,i) => <fieldset className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border p-3" key={i}>
      <legend>Créneau {i+1}</legend>
      <label className="col-span-2">Date<Input className="min-h-11" type="date" name="jour" required /></label>
      <label>Début<Input className="min-h-11" type="time" name="debut" required /></label>
      <label>Fin<Input className="min-h-11" type="time" name="fin" required /></label>
    </fieldset>)}
    {!exactement && <button className="min-h-11 underline" type="button" onClick={() => modifier(nombre + 1)}>Ajouter un créneau</button>}
    {nombre > 3 && <button className="min-h-11 underline" type="button" onClick={() => modifier(nombre - 1)}>Retirer le dernier</button>}
  </>;
}

export function Agenda({ planning, proposerAction, confirmerAction }: {
  planning: Planning;
  proposerAction?: (p: Proposition) => Promise<void>;
  confirmerAction?: (id: string) => Promise<Creneau>;
}) {
  const [rendezVous, retenir] = useState(planning.confirme);
  const [etat, changer] = useState<"repos" | "envoi" | "fini">("repos");
  const [erreur, alerter] = useState("");
  const verrou = useRef(false);
  const dernier = useRef<Proposition | null>(null);
  if (rendezVous) return <section className="mx-auto grid max-w-lg gap-2 p-4">
    <h1 className="text-xl font-semibold">Rendez-vous confirmé</h1>
    <p role="status">{libelle(rendezVous)}</p><p>{NOTE_FUSEAU}</p>
  </section>;
  if (etat === "fini") return <p role="status">Créneaux proposés. En attente du locataire.</p>;
  if (!proposerAction && !planning.choix.length) return <p>Aucun créneau disponible. En attente de nouvelles dates.</p>;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" method="post" data-saisie-confirmee onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const donnees = new FormData(e.currentTarget);
    preparerSoumission(e.currentTarget, donnees);
    verrou.current = true;
    changer("envoi");
    alerter("");
    try {
      if (proposerAction) {
        const dates = lireDates(donnees);
        if (!dernier.current || JSON.stringify(dates) !== JSON.stringify(dernier.current.dates)) {
          dernier.current = { dates, cle: crypto.randomUUID() };
        }
        lireProposition(dernier.current);
        await proposerAction(dernier.current);
      } else if (confirmerAction) {
        retenir(await confirmerAction(String(donnees.get("date"))));
      } else throw new Error();
      confirmerSoumission(donnees);
      changer("fini");
    } catch {
      changer("repos");
      alerter(proposerAction ? "Vérifiez les dates et vos disponibilités avant de réessayer."
        : "Réservation non confirmée. Actualisez les disponibilités avant de réessayer.");
    } finally { verrou.current = false; }
  }}>
    <h1 className="text-xl font-semibold">{proposerAction ? "Proposer des créneaux" : "Choisir un rendez-vous"}</h1>
    <p>{NOTE_FUSEAU}</p>
    <fieldset disabled={etat === "envoi"} className="grid min-w-0 gap-4">
      {proposerAction ? <>
        <legend className="mb-3">Indiquez au moins trois disponibilités.</legend>
        {planning.choix.length > 0 && <p>Cette proposition remplacera les créneaux en attente.</p>}
        <TroisDates />
      </> : <>
        <legend className="mb-3">Quand pouvez-vous accueillir l’artisan ?</legend>
        {planning.choix.map(c => <label className="flex min-h-11 items-center gap-3 rounded-xl border p-3" key={c.id}>
          <input type="radio" name="date" value={c.id} required />{libelle(c)}
        </label>)}
      </>}
    </fieldset>
    {erreur && <p role="alert">{erreur}</p>}
    <BoutonEnvoi className="min-h-11" enCours={etat === "envoi"}>
      {proposerAction ? "Envoyer les propositions" : "Confirmer le rendez-vous"}
    </BoutonEnvoi>
  </form>;
}
