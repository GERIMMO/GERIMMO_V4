"use client";

import { useId, useRef, useState } from "react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { localisationIncident, type Signalement } from "./signalement";

export type PhotoBot = { cle: string; photoId: string; apercu: string };

type Props = {
  contexte: Pick<Signalement,"organisationId" | "lotId" | "bailId" | "cle">;
  nom: string;
  reprise: PhotoBot | null;
  // Le socle choisit le mode d’affichage. Le dépôt privé garde ses messages
  // de reprise, même après le remplacement de la photo.
  essaiTemporaire?: boolean;
  deposerAction: (photo: File, cle: string) => Promise<PhotoBot>;
  declarerAction: (s: Signalement) => Promise<void>;
};

// Dialogue intégré à l’application. La photo reste privée tant que le locataire
// n’a pas confirmé. Aucun contenu n’est confié à une messagerie externe.
export function BotIncident({ contexte, nom, reprise, essaiTemporaire = false, deposerAction, declarerAction }: Props) {
  const champ = useId();
  const [photo, afficher] = useState(reprise);
  const [etat, definir] = useState<"repos" | "photo" | "envoi" | "incertain" | "fini">("repos");
  const [alerte, avertir] = useState("");
  const verrou = useRef(false);
  const enAttente = useRef<{ demande: Signalement; donnees: FormData } | null>(null);
  const enCours = etat === "photo" || etat === "envoi";
  const fige = enCours || etat === "incertain";

  async function joindre(fichier: File) {
    if (verrou.current || fige) return;
    if (fichier.size > 4_194_304) {
      avertir("Cette photo dépasse 4 Mo. Choisissez une image plus petite.");
      return;
    }
    verrou.current = true;
    definir("photo");
    avertir("");
    try {
      const cle = photo ? crypto.randomUUID() : contexte.cle;
      afficher(await deposerAction(fichier,cle));
    } catch {
      avertir(essaiTemporaire
        ? "Je ne peux pas afficher cette image. Choisissez un fichier JPEG ou PNG."
        : "Je ne peux pas confirmer cette photo. Vérifiez le format puis actualisez pour retrouver votre demande.");
    } finally { verrou.current = false; definir("repos"); }
  }

  async function confirmer(formulaire: HTMLFormElement) {
    if (verrou.current || !photo || etat === "fini") return;
    verrou.current = true;
    definir("envoi");
    avertir("");
    try {
      if (!enAttente.current) {
        const donnees = new FormData(formulaire);
        let localisation;
        try {
          localisation = localisationIncident({
            piece: String(donnees.get("piece") ?? ""), element: String(donnees.get("element") ?? ""),
          });
        } catch {
          avertir("Indiquez la pièce et l’élément ou laissez les deux champs vides.");
          definir("repos");
          return;
        }
        preparerSoumission(formulaire,donnees);
        const demande: Signalement = {
          ...contexte, auteur: "locataire", cle: photo.cle, photoId: photo.photoId,
          localisation, titre: "", urgent: donnees.has("urgent"), description: String(donnees.get("description") ?? ""),
        };
        enAttente.current = { demande, donnees };
      }
      await declarerAction(enAttente.current.demande);
      confirmerSoumission(enAttente.current.donnees);
      definir("fini");
    } catch {
      // Ne pas reconstruire la demande si la réponse a été perdue.
      definir("incertain");
      avertir(essaiTemporaire
        ? "Essai interrompu. Réessayez sans actualiser la page."
        : "Réponse interrompue. Réessayez avec la même demande ou actualisez pour consulter son état.");
    } finally { verrou.current = false; }
  }

  if (etat === "fini") return <p role="status">{essaiTemporaire
    ? "Signalement simulé."
    : `Signalement enregistré pour ${nom}. Retrouvez-le dans Mes demandes.`}</p>;
  return <section aria-label="Assistant de signalement" className="grid min-w-0 gap-4 rounded-xl border p-4">
    <div className="flex items-center justify-between gap-2 text-sm font-medium">
      <h3>Assistant de signalement</h3><span>{photo ? "2 sur 2" : "1 sur 2"}</span>
    </div>
    <div className="mr-3 rounded-xl rounded-tl-none bg-muted p-3">
      {essaiTemporaire ? <>
        <p>Signalement d’essai pour <strong>{nom}</strong>.</p>
        <p className="mt-1 text-sm">Actualiser efface l’image et les informations saisies.</p>
      </> : <>
        <p>{reprise ? "Reprenons votre demande pour" : "Quel est le problème dans"} <strong>{nom}</strong>{reprise ? "." : " ?"}</p>
        <p className="mt-1 text-sm">{reprise
          ? "J’ai retrouvé la photo. Vérifiez-la avant de confirmer."
          : "Montrez-moi le problème avec une photo. Elle suffit pour ouvrir un dossier."}</p>
      </>}
    </div>
    <div className="grid justify-items-end gap-1">
      {photo && <picture><img src={photo.apercu} alt="Votre photo avant envoi" width={180}
        className="max-h-44 max-w-full rounded-xl object-contain" /></picture>}
      <input id={champ} type="file" accept="image/jpeg,image/png" disabled={fige}
        className="peer sr-only" onChange={event => {
          const image = event.target.files?.[0];
          event.target.value = "";
          if (image) void joindre(image);
        }} />
      <label htmlFor={champ} className="flex min-h-11 cursor-pointer items-center rounded-full border px-4 font-medium peer-focus-visible:ring-2 peer-disabled:opacity-60">
        {photo ? "Changer la photo" : "Ajouter une photo"}
      </label>
      <p className="text-sm text-muted-foreground">JPEG ou PNG · 4 Mo maximum</p>
    </div>
    {etat === "photo" && <p role="status">Je vérifie la photo…</p>}
    {photo && <form method="post" className="grid gap-3" data-saisie-confirmee onSubmit={event => {
      event.preventDefault();
      void confirmer(event.currentTarget);
    }}>
      <div role="status" className="mr-3 rounded-xl rounded-tl-none bg-muted p-3">
        {essaiTemporaire ? "Image prête pour l’essai." : "Photo enregistrée."} Voulez-vous ajouter un détail ou signaler une urgence ?
      </div>
      <fieldset disabled={fige} className="grid min-w-0 gap-2">
        <legend className="sr-only">Avant envoi</legend>
        <p>Pour retrouver une panne au même endroit, précisez ces deux informations si vous les connaissez.</p>
        <label>Pièce (facultatif)
          <input name="piece" maxLength={80} placeholder="Cuisine" className="block min-h-11 w-full rounded-md border p-2" />
        </label>
        <label>Élément (facultatif)
          <input name="element" maxLength={80} placeholder="Robinet de l’évier" className="block min-h-11 w-full rounded-md border p-2" />
        </label>
        <label>Description (facultatif)
          <textarea name="description" rows={2} maxLength={2000} className="block w-full rounded-md border p-2" />
        </label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="urgent" />Incident urgent</label>
      </fieldset>
      {!essaiTemporaire && <p className="text-sm text-muted-foreground">
        Si vous quittez maintenant, seule la photo sera conservée pour la reprise.
      </p>}
      <BoutonEnvoi enCours={enCours} className="min-h-11">
        {etat === "incertain" ? "Réessayer" : "Envoyer le signalement"}
      </BoutonEnvoi>
    </form>}
    {alerte && <p role="alert">{alerte}</p>}
  </section>;
}
