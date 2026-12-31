"use client";

import { natureLotDuBien, TYPES_LOT } from "@/lib/type-lot";
import { nombreAffiche } from "@/lib/nombre-affiche";
import { useId, useState, type FormEvent } from "react";
import { AlerteSurfaceLogement } from "@/components/alerte-surface-logement";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { modifierLot, type EtatParc } from "@/app/actions/parc";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { LabelBail as Label } from "@/components/pastille-bail";

const INSTALLATIONS = {
  chauffage: [
    ["Individuel", ["Électricité", "Gaz", "Pompe à chaleur", "Bois ou granulés", "Fioul", "Autre énergie"]],
    ["Collectif", ["Gaz", "Réseau de chaleur", "Pompe à chaleur", "Électricité", "Bois ou granulés", "Fioul", "Autre énergie"]],
  ],
  eau_chaude: [
    ["Individuelle", ["Ballon électrique", "Chauffe-eau thermodynamique", "Gaz", "Solaire", "Autre énergie"]],
    ["Collective", ["Gaz", "Réseau de chaleur", "Électricité", "Pompe à chaleur", "Solaire", "Autre énergie"]],
  ],
} as const;

function ChoixInstallation({ champ, titre, valeur, erreur }: {
  champ: keyof typeof INSTALLATIONS;
  titre: string;
  valeur?: string | null;
  erreur?: string;
}) {
  const id = useId();
  const choix = INSTALLATIONS[champ].map(([mode, energies]) => [mode, energies.map(energie => `${mode} : ${energie}`)] as const);
  const historique = valeur && valeur !== "Sans installation" && !choix.some(([, options]) => options.includes(valeur));
  return (
    <>
      <Label htmlFor={id} champ={`lot.${champ}`} renseigne={Boolean(valeur?.trim())}>{titre} *</Label>
      <select
        id={id}
        name={champ}
        required
        defaultValue={valeur ?? ""}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur ? `${id}-erreur` : undefined}
        className="min-h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
      >
        <option value="">Choisir</option>
        {historique && <option value={valeur}>Valeur enregistrée : {valeur}</option>}
        {choix.map(([mode, options]) => (
          <optgroup label={mode} key={mode}>
            {options.map(option => <option key={option} value={option}>{option}</option>)}
          </optgroup>
        ))}
        <option value="Sans installation">Sans installation</option>
      </select>
      <ErreurRequise id={id} message={erreur} />
    </>
  );
}

const MESSAGES_REQUIS: Record<string, string | undefined> = {
  nom: "Le nom du lot est obligatoire.",
  pieces: "Le nombre de pièces est obligatoire.",
  chauffage: "Choisissez le chauffage ou sélectionnez « Sans installation ».",
  eau_chaude: "Choisissez l’eau chaude ou sélectionnez « Sans installation ».",
  locaux_privatifs: "Indiquez les locaux privatifs ou saisissez « Néant ».",
  description: "Indiquez les autres parties du logement ou saisissez « Néant ».",
};

function ErreurRequise({ id, message }: { id: string; message?: string }) {
  return message && <p id={`${id}-erreur`} role="alert" className="text-sm text-destructive">{message}</p>;
}

export type LotFormulaire = {
  id: string;
  nom: string;
  type_lot?: keyof typeof TYPES_LOT;
  etat?: string;
  surface_m2: number | null;
  surface_carrez: number | null;
  pieces: number | null;
  meuble: boolean;
  etage: string | null;
  description: string | null;
  tantieme: number | null;
  identifiant_fiscal: string | null;
  chauffage: string | null;
  eau_chaude: string | null;
  locaux_privatifs: string | null;
};

export function FormulaireLot({
  orgId,
  bienId,
  lot,
  verrouille,
  copropriete,
  typeBien,
  libelleEnregistrer = "Enregistrer",
  champsVisibles,
}: {
  orgId: string;
  bienId: string;
  lot: LotFormulaire;
  verrouille: boolean;
  copropriete?: boolean | null;
  typeBien?: string;
  libelleEnregistrer?: string;
  /** Présentation ciblée du bail : les autres champs restent montés et soumis. */
  champsVisibles?: string[];
}) {
  const [typeLot, setTypeLot] = useState(lot.type_lot ?? natureLotDuBien(typeBien));
  const habitation = typeLot === "logement";
  const propresAuLogement = ["identifiant_fiscal", "pieces", "chauffage", "eau_chaude", "locaux_privatifs", "meuble"];
  const masquer = (champ: string) => (champsVisibles !== undefined && !champsVisibles.includes(champ)) || (!habitation && propresAuLogement.includes(champ));
  const actionLiee = modifierLot.bind(null, orgId, bienId, lot.id);
  const { etat, soumettre: action, enCours } = useActionFormulaire<EtatParc>(actionLiee);
  const [surface, setSurface] = useState(lot.surface_m2 == null ? "" : nombreAffiche(Number(lot.surface_m2), { useGrouping: false }));
  const [carrez, setCarrez] = useState(lot.surface_carrez == null ? "" : nombreAffiche(Number(lot.surface_carrez), { useGrouping: false }));
  const [identifiantFiscal, setIdentifiantFiscal] = useState(lot.identifiant_fiscal ?? "");
  const [erreursRequises, setErreursRequises] = useState<Record<string, string | undefined>>({});
  const erreurSurface = etat.champErreur === "surface_m2" && etat.valeurs?.surface_m2 === surface ? etat.erreur : undefined;
  const erreurCarrez = etat.champErreur === "surface_carrez" && etat.valeurs?.surface_carrez === carrez ? etat.erreur : undefined;
  const erreurFiscal = etat.champErreur === "identifiant_fiscal" && etat.valeurs?.identifiant_fiscal === identifiantFiscal ? etat.erreur : undefined;
  const erreurRequise = (nom: string) => masquer(nom) || (verrouille && nom === "pieces") ? undefined : erreursRequises[nom];
  const attributsErreur = (nom: string, id: string) => erreurRequise(nom)
    ? { "aria-invalid": true, "aria-describedby": `${id}-erreur` }
    : {};

  function soumettre(event: FormEvent<HTMLFormElement>) {
    const erreurs: Record<string, string> = {};
    let premier: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | undefined;
    for (const controle of event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input[required], textarea[required], select[required]")) {
      const { name, validity } = controle;
      const message = MESSAGES_REQUIS[name];
      if (!message || controle.disabled || masquer(name)) continue;
      const erreur = validity.badInput || validity.stepMismatch ? "Saisissez un nombre entier de pièces."
        : validity.rangeUnderflow ? "Le nombre de pièces doit être au moins égal à 1."
        : controle.value.trim() ? undefined : message;
      if (!erreur) continue;
      erreurs[name] = erreur;
      premier ??= controle;
    }
    setErreursRequises(erreurs);
    if (premier) {
      event.preventDefault();
      const champErreur = premier;
      requestAnimationFrame(() => champErreur.focus());
      return;
    }
    void action(event);
  }

  function effacerErreur(event: FormEvent<HTMLFormElement>) {
    const nom = (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).name;
    if (erreursRequises[nom]) setErreursRequises(courantes => ({ ...courantes, [nom]: undefined }));
  }

  return (
    <form data-saisie-confirmee data-champs-cibles={champsVisibles !== undefined || undefined} noValidate onSubmit={soumettre} onInput={effacerErreur} className="space-y-4">
      {/* defaultValue={etat.valeurs?.…} : en erreur, le reset React retombe sur
          la saisie, pas sur les valeurs d'origine (recette 22/08). */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div hidden={masquer("nom")} className="space-y-2">
          <Label htmlFor="lot-nom">Nom du lot *</Label>
          <Input id="lot-nom" name="nom" required maxLength={120} defaultValue={etat.valeurs?.nom ?? lot.nom} {...attributsErreur("nom", "lot-nom")} />
          <ErreurRequise id="lot-nom" message={erreurRequise("nom")} />
        </div>
        {champsVisibles === undefined && <div className="space-y-2">
          <Label htmlFor="lot-type-form">Type de lot</Label>
          <select id="lot-type-form" name="type_lot" value={typeLot} disabled={verrouille || (Boolean(lot.etat) && lot.etat !== "brouillon")} onChange={event => setTypeLot(event.target.value as keyof typeof TYPES_LOT)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
            {Object.entries(TYPES_LOT).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
          </select>
        </div>}
        <div hidden={masquer("etage")} className="space-y-2">
          <Label htmlFor="lot-etage">Étage (facultatif)</Label>
          <Input id="lot-etage" name="etage" maxLength={40} defaultValue={etat.valeurs?.etage ?? lot.etage ?? ""} />
        </div>
        <div hidden={masquer("identifiant_fiscal")} className="space-y-2 sm:col-span-2">
          <Label htmlFor="lot-fiscal" champ="lot.identifiant_fiscal" renseigne={identifiantFiscal.trim() !== ""}>Identifiant fiscal du logement *</Label>
          <Input
            id="lot-fiscal"
            name="identifiant_fiscal"
            required={habitation}
            disabled={!habitation}
            autoCapitalize="characters"
            spellCheck={false}
            value={identifiantFiscal}
            onChange={event => setIdentifiantFiscal(event.target.value)}
            aria-invalid={Boolean(erreurFiscal)}
            aria-describedby={erreurFiscal ? "lot-fiscal-erreur lot-fiscal-aide" : "lot-fiscal-aide"}
          />
          {erreurFiscal && <p id="lot-fiscal-erreur" role="alert" className="text-sm text-destructive">{erreurFiscal}</p>}
          <p id="lot-fiscal-aide" className="text-sm text-muted-foreground">
            Retrouvez les 12 caractères dans « Biens immobiliers » sur impots.gouv.fr. Recopiez aussi la lettre finale si elle est indiquée.
          </p>
        </div>
        <div hidden={masquer("surface_m2")} className="space-y-2">
          <Label htmlFor="lot-surface-form" champ="lot.surface_m2" renseigne={String(etat.valeurs?.surface_m2 ?? lot.surface_m2 ?? "").trim() !== ""}>Surface (m²){habitation && " *"}</Label>
          <Input
            id="lot-surface-form"
            name="surface_m2"
            type="text"
            inputMode="decimal"
            aria-required={habitation}
            value={surface}
            onChange={event => setSurface(event.target.value)}
            aria-invalid={Boolean(erreurSurface)}
            aria-describedby={erreurSurface ? "lot-surface-erreur lot-surface-aide" : "lot-surface-aide"}
            disabled={verrouille}
          />
          {erreurSurface && <p id="lot-surface-erreur" role="alert" className="text-sm text-destructive">{erreurSurface}</p>}
          {habitation && <AlerteSurfaceLogement id="lot-surface-aide" surface={surface} typeBien="appartement" />}
        </div>
        <div hidden={masquer("surface_carrez")} className="space-y-2">
          <Label htmlFor="lot-carrez">Surface Carrez (m²) (facultatif)</Label>
          <Input
            id="lot-carrez"
            name="surface_carrez"
            type="text"
            inputMode="decimal"
            value={carrez}
            onChange={event => setCarrez(event.target.value)}
            aria-invalid={Boolean(erreurCarrez)}
            aria-describedby={erreurCarrez ? "lot-carrez-erreur lot-carrez-aide" : "lot-carrez-aide"}
            disabled={verrouille}
          />
          {erreurCarrez && <p id="lot-carrez-erreur" role="alert" className="text-sm text-destructive">{erreurCarrez}</p>}
          <p id="lot-carrez-aide" className="text-sm text-muted-foreground">
            Reprenez la surface privative indiquée sur l’attestation Carrez, si le logement est concerné.
          </p>
        </div>
        <div hidden={masquer("pieces")} className="space-y-2">
          <Label htmlFor="lot-pieces-form" champ="lot.pieces" renseigne={String(etat.valeurs?.pieces ?? lot.pieces ?? "").trim() !== ""}>Pièces *</Label>
          <Input
            id="lot-pieces-form"
            name="pieces"
            type="number"
            min={1}
            required={!verrouille && !masquer("pieces")}
            defaultValue={etat.valeurs?.pieces ?? lot.pieces ?? ""}
            disabled={verrouille}
            {...attributsErreur("pieces", "lot-pieces-form")}
          />
          <ErreurRequise id="lot-pieces-form" message={erreurRequise("pieces")} />
        </div>
        <div hidden={copropriete === false || masquer("tantieme")} className="space-y-2">
          <Label htmlFor="lot-tantieme">Tantième de copropriété (facultatif)</Label>
          <Input
            id="lot-tantieme"
            name="tantieme"
            type="text"
            inputMode="decimal"
            defaultValue={etat.valeurs?.tantieme ?? (lot.tantieme == null ? "" : nombreAffiche(Number(lot.tantieme), { useGrouping: false }))}
          />
        </div>
        {/* Régimes de chauffage/eau chaude et accessoires : repris tels quels
            dans la désignation du bail (art. 3 loi 89-462) */}
        <div hidden={masquer("chauffage")} className="space-y-2">
          <ChoixInstallation champ="chauffage" titre="Chauffage" valeur={etat.valeurs?.chauffage ?? lot.chauffage} erreur={erreurRequise("chauffage")} />
        </div>
        <div hidden={masquer("eau_chaude")} className="space-y-2">
          <ChoixInstallation champ="eau_chaude" titre="Eau chaude" valeur={etat.valeurs?.eau_chaude ?? lot.eau_chaude} erreur={erreurRequise("eau_chaude")} />
        </div>
        <div hidden={masquer("locaux_privatifs")} className="space-y-2 sm:col-span-2">
          <Label htmlFor="lot-locaux-privatifs" champ="lot.locaux_privatifs" renseigne={String(etat.valeurs?.locaux_privatifs ?? lot.locaux_privatifs ?? "").trim() !== ""}>Locaux privatifs *</Label>
          <Input
            id="lot-locaux-privatifs"
            name="locaux_privatifs"
            maxLength={300}
            required
            defaultValue={etat.valeurs?.locaux_privatifs ?? lot.locaux_privatifs ?? ""}
            placeholder="Cave n° 4, parking n° 12…"
            {...attributsErreur("locaux_privatifs", "lot-locaux-privatifs")}
          />
          <ErreurRequise id="lot-locaux-privatifs" message={erreurRequise("locaux_privatifs")} />
        </div>
        <div hidden={masquer("meuble")} className="flex items-center gap-2 pt-2">
          <input
            id="lot-meuble"
            name="meuble"
            type="checkbox"
            defaultChecked={etat.valeurs ? etat.valeurs.meuble === "on" : lot.meuble}
            className="size-4"
          />
          <Label htmlFor="lot-meuble">Meublé</Label>
        </div>
      </div>
      <div hidden={masquer("description")} className="space-y-2">
        <Label htmlFor="lot-description" champ="lot.description" renseigne={String(etat.valeurs?.description ?? lot.description ?? "").trim() !== ""}>{habitation ? "Autres parties du logement *" : "Description (facultative)"}</Label>
        <textarea
          id="lot-description"
          name="description"
          rows={3}
          maxLength={2000}
          required={habitation}
          placeholder={habitation ? "Balcon, terrasse, jardin… ou Néant" : "Ex. accès par la cour"}
          defaultValue={etat.valeurs?.description ?? lot.description ?? ""}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
          {...attributsErreur("description", "lot-description")}
        />
        <ErreurRequise id="lot-description" message={erreurRequise("description")} />
      </div>
      {etat.erreur && (!etat.champErreur || masquer(etat.champErreur)) && (
        <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>
      )}
      {etat.succes && (
        <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
      <BoutonEnvoi enCours={enCours} enCoursTexte="Enregistrement…">
        {libelleEnregistrer}
      </BoutonEnvoi>
    </form>
  );
}
