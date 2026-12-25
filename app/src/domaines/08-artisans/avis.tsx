"use client";

import { useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import type { AvisMission, InvitationAvis, Notes } from "@/socle/interventions/avis";

type Props = {
  role: "bailleur" | "locataire";
  avis: AvisMission;
  noterAction: (invitation: InvitationAvis, notes: Notes) => Promise<void>;
};

const valeurs = [1,2,3,4,5] as const;

// Reprendre un des cinq choix affichés, sans convertir un texte arbitraire.
function lireNotes(role: Props["role"], donnees: FormData): Notes | null {
  const note = (nom: string) => valeurs.find(n => String(n) === donnees.get(nom));
  if (role === "locataire") {
    const globale = note("globale");
    return globale ? { globale } : null;
  }
  const qualite = note("qualite"), delai = note("delai"), prix = note("prix");
  return qualite && delai && prix ? { qualite, delai, prix } : null;
}

function Critere({ nom, libelle }: { nom: string; libelle: string }) {
  return <fieldset className="min-w-0">
    <legend className="mb-2 font-medium">{libelle}</legend>
    <div className="flex flex-wrap gap-2">
      {valeurs.map(valeur => <label key={valeur} className="cursor-pointer">
        <input className="peer sr-only" type="radio" name={nom} value={valeur} required />
        <span className="grid size-11 place-items-center rounded-lg border border-input bg-background font-medium
          peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2
          peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-70">
          {valeur}<span className="sr-only"> sur 5</span>
        </span>
      </label>)}
    </div>
  </fieldset>;
}

export function AvisArtisan({ role, avis, noterAction }: Props) {
  if (avis.etat === "retire") return <section className="grid gap-1 break-words p-3">
    <h4 className="font-medium">Votre avis a été retiré</h4>
    <p>Il ne compte plus dans la moyenne de l’artisan.</p>
    {avis.motif && <p>Motif du retrait · {avis.motif}</p>}
  </section>;
  if (avis.etat === "depose") return <p role="status" className="p-3">Votre avis est enregistré.</p>;

  // Après une réouverture, les anciennes réponses ne doivent pas préremplir le nouvel avis.
  const { intervention, periode } = avis.invitation;
  return <Formulaire key={role + intervention + periode} role={role} avis={avis} noterAction={noterAction} />;
}

function Formulaire({ role, avis, noterAction }: Props & { avis: Extract<AvisMission,{ etat: "invite" }> }) {
  const verrou = useRef(false);
  const [etat, indiquer] = useState<"repos" | "invalide" | "envoi" | "incertain" | "fini">("repos");
  // Une perte de réponse ne permet pas de substituer une autre note au premier envoi.
  const enAttente = useRef<Notes | null>(null);
  if (etat === "fini") return <p role="status" className="p-3">Votre avis est enregistré.</p>;
  return <form className="mx-auto grid min-w-0 max-w-lg gap-4 rounded-xl border bg-card p-3 sm:p-5"
    method="post" data-saisie-confirmee onSubmit={async e => {
      e.preventDefault();
      if (verrou.current) return;
      const donnees = new FormData(e.currentTarget);
      enAttente.current ??= lireNotes(role,donnees);
      if (!enAttente.current) { indiquer("invalide"); return; }
      preparerSoumission(e.currentTarget,donnees);
      verrou.current = true;
      indiquer("envoi");
      try {
        await noterAction(avis.invitation,enAttente.current);
        confirmerSoumission(donnees);
        indiquer("fini");
      } catch {
        indiquer("incertain");
      } finally {
        verrou.current = false;
      }
    }}>
    <h4 className="break-words text-lg font-semibold">Votre avis sur {avis.entreprise}</h4>
    <p>De 1 (très insatisfait) à 5 (très satisfait). L’artisan voit la moyenne à partir de trois avis, sans votre nom.</p>
    <fieldset disabled={etat === "envoi" || etat === "incertain"} className="grid min-w-0 gap-4">
      <legend className="sr-only">Votre évaluation</legend>
      {role === "locataire" ? <Critere nom="globale" libelle="Satisfaction générale" /> : <>
        <Critere nom="qualite" libelle="Qualité des travaux" />
        <Critere nom="delai" libelle="Respect des délais" />
        <Critere nom="prix" libelle="Prix de la prestation" />
      </>}
    </fieldset>
    {etat === "invalide" && <p role="alert">Choisissez une note de 1 à 5 pour chaque ligne.</p>}
    {etat === "incertain" && <p role="alert">Envoi non confirmé. Renvoyez le même avis ou actualisez le dossier pour vérifier.</p>}
    <BoutonEnvoi enCours={etat === "envoi"} className="min-h-11">
      {etat === "incertain" ? "Renvoyer le même avis" : "Envoyer mon avis"}
    </BoutonEnvoi>
  </form>;
}

// Le compte artisan reçoit uniquement ce bilan, sans avis individuels.
export function NoteArtisan({ note }: { note: { nombre: number; moyenne: number | null } }) {
  const manque = 3 - note.nombre;
  return <section className="grid gap-2 rounded-xl border bg-card p-4">
    <h3 className="text-lg font-semibold">Mes évaluations</h3>
    {manque > 0
      ? <p>{manque === 1 ? "Encore un avis" : "Encore " + manque + " avis"} avant publication de votre moyenne.</p>
      : note.moyenne === null ? <p>Moyenne indisponible pour le moment.</p>
      : <p><strong>{note.moyenne.toLocaleString("fr-FR",{ maximumFractionDigits: 1 })} sur 5</strong> · {note.nombre} avis</p>}
  </section>;
}
