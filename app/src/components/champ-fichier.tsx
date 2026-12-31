"use client";

import { MARQUEUR_DEPOT, EVENEMENT_DEPOT, MAX_DEPOT_DIRECT, MAX_FORMULAIRE_DIRECT } from "@/lib/depot-direct-commun";
import { messageFichierTropGros } from "@/lib/taille-fichiers";
import { erreurVolumeDepot } from "@/lib/limite-depot";

import { useEffect, useImperativeHandle, useRef, useState, type ChangeEvent, type Ref } from "react";

// Un fichier de 0 octet affiche bien son nom, mais n'a rien à envoyer : le
// dire dès la sélection plutôt que « Choisissez un fichier » au retour du
// serveur (audit #264, DOC-11).
export function fichierVide(fichiers: FileList | File[] | null | undefined): string | null {
  const vide = Array.from(fichiers ?? []).find((f) => f.size === 0);
  return vide ? `Le fichier « ${vide.name} » est vide : choisissez le document complet.` : null;
}

// CHAMP FICHIER EN FRANÇAIS (relevé du 25/09, D10). Un `<input type="file">`
// nu rend le libellé du navigateur — « Choose File / No file chosen » sur un
// navigateur en anglais, quel que soit le `lang` de la page. Ici, le champ
// natif reste (c'est lui que le formulaire envoie et que `required` vérifie),
// mais il est masqué : ce que l'on voit est un bouton « Choisir un fichier »
// et le nom de ce qui a été choisi. Le focus clavier tombe toujours sur le
// champ natif ; l'anneau du Design System (3 px, champagne foncé) s'affiche
// autour du champ entier (`has-[:focus-visible]`).
// Dessin (20/11/2026) : rayon de champ commun. Un appelant qui encadre le champ
// d'un filet de 2 px pour le téléphone (espace artisan, `border-2`) retrouve au
// bureau le filet d'un pixel de ses autres champs.
export function ChampFichier({
  id,
  name,
  accept,
  multiple = false,
  depotDirect = false,
  required = false,
  disabled = false,
  libelle,
  vide = "Aucun fichier choisi",
  className = "",
  onChange,
  ref,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
}: {
  /** Requis : c'est lui qui relie le bouton (label) au champ natif. */
  id: string;
  name: string;
  accept?: string;
  multiple?: boolean;
  /** Seulement pour les actions qui résolvent le transit privé. */
  depotDirect?: boolean;
  required?: boolean;
  /** Le champ grisé pendant un envoi ou une lecture en cours. */
  disabled?: boolean;
  /** Le mot du bouton ; par défaut selon `multiple`. */
  libelle?: string;
  /** Ce qui se lit tant que rien n'est choisi. */
  vide?: string;
  className?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  ref?: Ref<HTMLInputElement>;
  "aria-label"?: string;
  /** Une aide affichée à côté du champ (son `id`), lue avec lui. */
  "aria-describedby"?: string;
}) {
  const [noms, setNoms] = useState<string[]>([]);
  const [transfert, setTransfert] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => champ.current!);
  useEffect(() => {
    const formulaire = champ.current?.form;
    const effacer = (event: Event) => {
      // Les actions React remettent aussi le formulaire à zéro après un refus.
      // Ne pas afficher un nom de fichier qui n’est plus joint au formulaire.
      queueMicrotask(() => {
        if (!event.defaultPrevented) { setNoms([]); setErreur(null); setTransfert(null); }
      });
    };
    const verifier = (event: Event) => {
      if (!formulaire) return;
      const champs = Array.from(formulaire.querySelectorAll<HTMLInputElement>('input[type="file"]'))
        .filter(c => c.name && !c.matches(":disabled"));
      const directs = champs.filter(c => c.dataset.depotDirect === "oui").flatMap(c => Array.from(c.files ?? []));
      const classiques = champs.filter(c => c.dataset.depotDirect !== "oui" && c.name && !c.disabled).flatMap(c => Array.from(c.files ?? []));
      const tropGros = directs.find(f => f.size > MAX_DEPOT_DIRECT);
      const message = fichierVide(champ.current?.files) ?? (tropGros ? messageFichierTropGros(tropGros.name, tropGros.size, MAX_DEPOT_DIRECT)
        : directs.length > 10 || directs.reduce((n,f) => n + f.size, 0) > MAX_FORMULAIRE_DIRECT ? "Déposez au maximum dix fichiers et 50 Mo par envoi." : erreurVolumeDepot(classiques));
      setErreur(message);
      if (message) { event.preventDefault(); event.stopImmediatePropagation(); champ.current?.focus(); }
    };
    const corriger = () => setErreur(null);
    const suivre = (event: Event) => setTransfert(String((event as CustomEvent).detail));
    const element = champ.current;
    element?.addEventListener(EVENEMENT_DEPOT, suivre);
    formulaire?.addEventListener("reset", effacer);
    formulaire?.addEventListener("submit", verifier, true);
    formulaire?.addEventListener("change", corriger);
    return () => {
      element?.removeEventListener(EVENEMENT_DEPOT, suivre);
      formulaire?.removeEventListener("reset", effacer);
      formulaire?.removeEventListener("submit", verifier, true);
      formulaire?.removeEventListener("change", corriger);
    };
  }, []);
  const mot = libelle ?? (multiple ? "Choisir des fichiers" : "Choisir un fichier");
  const resume =
    noms.length === 0
      ? vide
      : noms.length <= 2
        ? noms.join(", ")
        : `${noms.length} fichiers : ${noms.slice(0, 2).join(", ")}…`;
  return (
    <span
      className={`inline-flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--rayon-champ)] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[color:var(--prestige-champagne-texte)] min-[1000px]:[&.border-2]:border ${className}`}
    >
      {/* Le champ natif, présent pour le formulaire et le clavier, invisible à l'œil */}
      <input
        ref={champ}
        id={id}
        name={name}
        type="file"
        data-depot-direct={depotDirect ? "oui" : undefined}
        accept={accept}
        multiple={multiple}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={[ariaDescribedBy, erreur ? `${id}-volume` : null].filter(Boolean).join(" ") || undefined}
        className="sr-only"
        onChange={(e) => {
          // Les noms se lisent AVANT tout traitement (compression) : la liste
          // du champ peut être remplacée ensuite, les noms restent les mêmes.
          setTransfert(null);
          setNoms(Array.from(e.currentTarget.files ?? []).map((f) => f.name));
          setErreur(fichierVide(e.currentTarget.files));
          onChange?.(e);
        }}
      />
      {depotDirect && <input type="hidden" name={MARQUEUR_DEPOT} value={JSON.stringify({id,nom:name})} />}
      {/* Un label est le seul élément qui ouvre le sélecteur sans script,
          d'où le bouton dessiné dessus ; `id` est requis pour l'association. */}
      <label htmlFor={id} className="btn-secondaire shrink-0 cursor-pointer">
        {mot}
      </label>
      {/* Un nom sans espace doit pouvoir se replier, y compris dans une grille. */}
      <span className="min-w-0 flex-[1_1_10rem] wrap-anywhere text-[length:var(--pas-mention)] text-muted-foreground" aria-live="polite">
        {resume}
      </span>
      {transfert && <span role="status" aria-label="Transfert du fichier" className="w-full min-w-0 wrap-anywhere text-sm text-muted-foreground">{transfert}</span>}
      {erreur && <span id={`${id}-volume`} role="alert" className="w-full min-w-0 wrap-anywhere text-sm text-destructive">{erreur}</span>}
    </span>
  );
}
