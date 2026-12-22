"use client";

import { useId, useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { Input } from "@/components/ui/input";
import { ConseilImputation } from "./prise-en-charge";
import type { ApercuIncident, Qualification, Signalement } from "./signalement";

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
  const attente = useRef<{ commande: Signalement; saisie: FormData } | null>(null);
  const verrou = useRef(false);

  async function envoyer(formulaire: HTMLFormElement) {
    if (verrou.current || fini) return;
    verrou.current = true;
    patienter(true);
    signaler("");
    try {
      if (!attente.current) {
        const saisie = new FormData(formulaire);
        const titre = String(saisie.get("titre") ?? "").trim();
        if (!locataire && !titre) {
          signaler("Donnez un titre au signalement.");
          return;
        }
        preparerSoumission(formulaire, saisie);
        const photoId = photo ? await deposerAction(photo, contexte.cle) : null;
        const commande = {
          ...contexte, titre, description: String(saisie.get("description") ?? ""),
          urgent: saisie.has("urgent"), photoId,
        };
        attente.current = { saisie, commande };
      }
      // Après une réponse perdue, reprendre le même dépôt et la même clé.
      await declarerAction(attente.current.commande);
      confirmerSoumission(attente.current.saisie);
      terminer(true);
    } catch {
      figer(!!attente.current);
      signaler(attente.current
        ? "Enregistrement non confirmé. Réessayez avec le même signalement."
        : "Photo indisponible. Vérifiez le fichier puis réessayez.");
    } finally { verrou.current = false; patienter(false); }
  }

  if (fini) return <p role="status">Signalement enregistré pour {logement}.</p>;
  return <form method="post" data-saisie-confirmee className="mx-auto grid max-w-lg gap-4 p-4" onSubmit={e => {
    e.preventDefault();
    void envoyer(e.currentTarget);
  }}>
    <h1 className="text-xl font-semibold">Signaler un incident</h1>
    <p className="break-words">{logement}</p>
    <fieldset disabled={enCours || fige} className="grid min-w-0 gap-4">
      <legend className="sr-only">Détails de l’incident</legend>
      {!locataire && <label>Titre<Input name="titre" maxLength={120} required /></label>}
      <input id={fichierId} name="photo" className="peer sr-only" type="file" accept="image/jpeg,image/png" required={locataire}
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
    <BoutonEnvoi className="min-h-11" enCours={enCours} enCoursTexte="Enregistrement…">
      {erreur ? "Réessayer" : "Envoyer le signalement"}
    </BoutonEnvoi>
  </form>;
}

export function QualifierIncident({ fiche, qualifierAction }: {
  fiche: ApercuIncident; qualifierAction: (q: Qualification) => Promise<void>;
}) {
  const [etat, definir] = useState<"vide" | "attente" | "erreur" | "fini">("vide");
  const verrou = useRef(false);
  if (etat === "fini") return <p role="status">Imputation enregistrée. Aucun paiement lancé.</p>;
  return <form method="post" data-saisie-confirmee className="mx-auto grid max-w-lg gap-4 p-4" onSubmit={async e => {
    e.preventDefault();
    if (verrou.current) return;
    const saisie = new FormData(e.currentTarget);
    const imputation = saisie.get("imputation");
    const justification = String(saisie.get("justification") ?? "").trim();
    if (!justification || !["bailleur", "locataire", "tiers"].includes(String(imputation))) {
      definir("erreur");
      return;
    }
    preparerSoumission(e.currentTarget, saisie);
    verrou.current = true;
    definir("attente");
    try {
      await qualifierAction({ imputation: imputation as Qualification["imputation"], justification });
      confirmerSoumission(saisie);
      definir("fini");
    } catch { definir("erreur"); }
    finally { verrou.current = false; }
  }}>
    <h1 className="text-xl font-semibold">Qualifier l’incident</h1>
    <section aria-label="Signalement reçu" className="grid min-w-0 gap-2 break-words rounded-xl border p-3">
      {fiche.urgent && <strong>Incident urgent</strong>}
      {fiche.titre && <h2 className="font-semibold">{fiche.titre}</h2>}
      {fiche.description && <p>{fiche.description}</p>}
      {fiche.photoPrivee && <picture>
        <img alt="Photo privée du signalement" src={fiche.photoPrivee} width={320} className="h-auto max-w-full rounded-lg" />
      </picture>}
    </section>
    <ConseilImputation />
    <label>Imputation
      <select name="imputation" disabled={etat === "attente"} required className="block min-h-11 w-full rounded-md border p-2" defaultValue="">
        <option value="" disabled>Choisir</option>
        <option value="bailleur">Bailleur</option>
        <option value="locataire">Locataire</option>
        <option value="tiers">Tiers</option>
      </select>
    </label>
    <label>Justification
      <textarea name="justification" disabled={etat === "attente"} required maxLength={1000} className="block w-full rounded-md border p-2" />
    </label>
    {etat === "erreur" && <p role="alert">Qualification non confirmée. Vérifiez l’imputation et sa justification.</p>}
    <BoutonEnvoi className="min-h-11" enCours={etat === "attente"}>Confirmer l’imputation</BoutonEnvoi>
  </form>;
}
