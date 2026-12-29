"use client";

import { useId, useState } from "react";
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

function ChoixInstallation({ champ, titre, valeur }: { champ: keyof typeof INSTALLATIONS; titre: string; valeur?: string | null }) {
  const id = useId();
  const choix = INSTALLATIONS[champ].map(([mode, energies]) => [mode, energies.map(energie => `${mode} : ${energie}`)] as const);
  const historique = valeur && valeur !== "Sans installation" && !choix.some(([, options]) => options.includes(valeur));
  return (
    <>
      <Label htmlFor={id} champ={`lot.${champ}`} renseigne={Boolean(valeur?.trim())}>{titre} *</Label>
      <select id={id} name={champ} required defaultValue={valeur ?? ""} className="min-h-9 w-full rounded-md border border-input bg-background px-2 text-sm">
        <option value="">Choisir</option>
        {historique && <option value={valeur}>Valeur enregistrée : {valeur}</option>}
        {choix.map(([mode, options]) => (
          <optgroup label={mode} key={mode}>
            {options.map(option => <option key={option} value={option}>{option}</option>)}
          </optgroup>
        ))}
        <option value="Sans installation">Sans installation</option>
      </select>
    </>
  );
}

export type LotFormulaire = {
  id: string;
  nom: string;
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
  const masquer = (champ: string) => champsVisibles !== undefined && !champsVisibles.includes(champ);
  const actionLiee = modifierLot.bind(null, orgId, bienId, lot.id);
  const { etat, soumettre: action, enCours } = useActionFormulaire<EtatParc>(actionLiee);
  const [surface, setSurface] = useState(String(lot.surface_m2 ?? ""));

  return (
    <form data-saisie-confirmee data-champs-cibles={champsVisibles !== undefined || undefined} onSubmit={action} className="space-y-4">
      {/* defaultValue={etat.valeurs?.…} : en erreur, le reset React retombe sur
          la saisie, pas sur les valeurs d'origine (recette 22/08). */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div hidden={masquer("nom")} className="space-y-2">
          <Label htmlFor="lot-nom">Nom du lot</Label>
          <Input id="lot-nom" name="nom" required maxLength={120} defaultValue={etat.valeurs?.nom ?? lot.nom} />
        </div>
        <div hidden={masquer("etage")} className="space-y-2">
          <Label htmlFor="lot-etage">Étage (facultatif)</Label>
          <Input id="lot-etage" name="etage" maxLength={40} defaultValue={etat.valeurs?.etage ?? lot.etage ?? ""} />
        </div>
        <div hidden={masquer("identifiant_fiscal")} className="space-y-2 sm:col-span-2">
          <Label htmlFor="lot-fiscal" champ="lot.identifiant_fiscal" renseigne={String(etat.valeurs?.identifiant_fiscal ?? lot.identifiant_fiscal ?? "").trim() !== ""}>Identifiant fiscal du logement *</Label>
          <Input
            id="lot-fiscal"
            name="identifiant_fiscal"
            maxLength={20}
            required
            defaultValue={etat.valeurs?.identifiant_fiscal ?? lot.identifiant_fiscal ?? ""}
            placeholder="13 chiffres (avis de taxe foncière) — obligatoire au bail"
          />
        </div>
        <div hidden={masquer("surface_m2")} className="space-y-2">
          <Label htmlFor="lot-surface-form" champ="lot.surface_m2" renseigne={String(etat.valeurs?.surface_m2 ?? lot.surface_m2 ?? "").trim() !== ""}>Surface (m²) *</Label>
          <Input
            id="lot-surface-form"
            name="surface_m2"
            type="text"
            inputMode="decimal"
            required
            value={surface}
            onChange={event => setSurface(event.target.value)}
            aria-describedby="lot-surface-aide"
            disabled={verrouille}
          />
          <AlerteSurfaceLogement id="lot-surface-aide" surface={surface} typeBien={typeBien} />
        </div>
        <div hidden={masquer("surface_carrez")} className="space-y-2">
          <Label htmlFor="lot-carrez">Surface Carrez (m²) (facultatif)</Label>
          <Input
            id="lot-carrez"
            name="surface_carrez"
            type="text"
            inputMode="decimal"
            defaultValue={etat.valeurs?.surface_carrez ?? lot.surface_carrez ?? ""}
            disabled={verrouille}
          />
          <p className="text-sm text-muted-foreground">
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
            required
            defaultValue={etat.valeurs?.pieces ?? lot.pieces ?? ""}
            disabled={verrouille}
          />
        </div>
        <div hidden={copropriete === false || masquer("tantieme")} className="space-y-2">
          <Label htmlFor="lot-tantieme">Tantième de copropriété (facultatif)</Label>
          <Input
            id="lot-tantieme"
            name="tantieme"
            type="text"
            inputMode="decimal"
            defaultValue={etat.valeurs?.tantieme ?? lot.tantieme ?? ""}
          />
        </div>
        {/* Régimes de chauffage/eau chaude et accessoires : repris tels quels
            dans la désignation du bail (art. 3 loi 89-462) */}
        <div hidden={masquer("chauffage")} className="space-y-2">
          <ChoixInstallation champ="chauffage" titre="Chauffage" valeur={etat.valeurs?.chauffage ?? lot.chauffage} />
        </div>
        <div hidden={masquer("eau_chaude")} className="space-y-2">
          <ChoixInstallation champ="eau_chaude" titre="Eau chaude" valeur={etat.valeurs?.eau_chaude ?? lot.eau_chaude} />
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
          />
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
        <Label htmlFor="lot-description" champ="lot.description" renseigne={String(etat.valeurs?.description ?? lot.description ?? "").trim() !== ""}>Autres parties du logement *</Label>
        <textarea
          id="lot-description"
          name="description"
          rows={3}
          maxLength={2000}
          required
          placeholder="Balcon, terrasse, jardin… ou Néant"
          defaultValue={etat.valeurs?.description ?? lot.description ?? ""}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
        />
      </div>
      {etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}
      {etat.succes && (
        <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
      <BoutonEnvoi enCours={enCours} enCoursTexte="Enregistrement…">
        {libelleEnregistrer}
      </BoutonEnvoi>
    </form>
  );
}
