"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Qualification, Signalement } from "./signalement";

type Props = {
  contexte: Pick<Signalement, "organisationId" | "lotId" | "bailId" | "cle" | "auteur">;
  logement: string;
  deposerAction: (photo: File, cle: string) => Promise<string>;
  declarerAction: (s: Signalement) => Promise<void>;
};

export function DeclarerIncident(props: Props) {
  return <Formulaire key={props.contexte.cle} {...props} />;
}

function Formulaire({ contexte, logement, deposerAction, declarerAction }: Props) {
  const fichierId = useId();
  const locataire = contexte.auteur === "locataire";
  const [photo, choisir] = useState<File | null>(null);
  const [enCours, patienter] = useState(false);
  const [erreur, signaler] = useState("");
  const [fige, figer] = useState(false);
  const [fini, terminer] = useState(false);
  const attente = useRef<Signalement | null>(null);

  async function envoyer(formulaire: HTMLFormElement) {
    if (enCours || fini) return;
    patienter(true);
    signaler("");
    try {
      if (!attente.current) {
        const saisie = new FormData(formulaire);
        attente.current = {
          ...contexte, titre: String(saisie.get("titre") ?? ""),
          description: String(saisie.get("description") ?? ""), urgent: saisie.has("urgent"),
          photoId: photo ? await deposerAction(photo, contexte.cle) : null,
        };
      }
      // Après une réponse perdue, reprendre le même dépôt et la même clé.
      await declarerAction(attente.current);
      terminer(true);
    } catch {
      figer(!!attente.current);
      signaler(attente.current
        ? "Enregistrement non confirmé. Réessayez avec le même signalement."
        : "Photo indisponible. Vérifiez le fichier puis réessayez.");
    } finally { patienter(false); }
  }

  if (fini) return <p role="status">Signalement enregistré pour {logement}.</p>;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" onSubmit={e => {
    e.preventDefault();
    void envoyer(e.currentTarget);
  }}>
    <h1 className="text-xl font-semibold">Signaler un incident</h1>
    <p className="break-words">{logement}</p>
    <fieldset disabled={enCours || fige} className="grid min-w-0 gap-4">
      <legend className="sr-only">Détails de l’incident</legend>
      {!locataire && <label>Titre<Input name="titre" maxLength={120} required /></label>}
      <input id={fichierId} className="peer sr-only" type="file" accept="image/jpeg,image/png" required={locataire}
        onChange={e => choisir(e.target.files?.[0] ?? null)} />
      <label htmlFor={fichierId}
        className="flex min-h-12 cursor-pointer items-center justify-center rounded-md border p-2 peer-focus-visible:ring-2">
        {photo ? "Changer la photo" : locataire ? "Ajouter une photo" : "Ajouter une photo (facultatif)"}
      </label>
      {photo && <p role="status">Une photo sélectionnée</p>}
      <label>Description (facultatif)
        <textarea name="description" rows={3} maxLength={2000} className="block w-full rounded-md border p-2" />
      </label>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="urgent" />Incident urgent</label>
    </fieldset>
    {erreur && <p role="alert">{erreur}</p>}
    <Button className="min-h-11" type="submit" disabled={enCours}>
      {enCours ? "Enregistrement…" : erreur ? "Réessayer" : "Envoyer le signalement"}
    </Button>
  </form>;
}

export function QualifierIncident({ qualifierAction }: { qualifierAction: (q: Qualification) => Promise<void> }) {
  const [etat, definir] = useState<"vide" | "attente" | "erreur" | "fini">("vide");
  if (etat === "fini") return <p role="status">Imputation enregistrée. Aucun paiement lancé.</p>;
  return <form className="mx-auto grid max-w-lg gap-4 p-4" onSubmit={async e => {
    e.preventDefault();
    const saisie = new FormData(e.currentTarget);
    const imputation = saisie.get("imputation");
    const justification = String(saisie.get("justification") ?? "").trim();
    if (!justification || !["bailleur", "locataire", "tiers"].includes(String(imputation))) {
      definir("erreur");
      return;
    }
    definir("attente");
    try {
      await qualifierAction({ imputation: imputation as Qualification["imputation"], justification });
      definir("fini");
    } catch { definir("erreur"); }
  }}>
    <h1 className="text-xl font-semibold">Qualifier l’incident</h1>
    <label>Imputation
      <select name="imputation" required className="block min-h-11 w-full rounded-md border p-2" defaultValue="">
        <option value="" disabled>Choisir</option>
        <option value="bailleur">Bailleur</option>
        <option value="locataire">Locataire</option>
        <option value="tiers">Tiers</option>
      </select>
    </label>
    <label>Justification
      <textarea name="justification" required maxLength={1000} className="block w-full rounded-md border p-2" />
    </label>
    {etat === "erreur" && <p role="alert">Qualification non confirmée. Vérifiez l’imputation et sa justification.</p>}
    <Button type="submit" className="min-h-11" disabled={etat === "attente"}>Confirmer l’imputation</Button>
  </form>;
}
