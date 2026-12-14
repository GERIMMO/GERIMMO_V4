"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import Link from "next/link";
import { useState } from "react";
import { ouvrirExercice } from "@/app/actions/comptabilite-generale";
import { useActionStateProtegee } from "@/lib/use-action-state-protegee";

const CHAMP = "min-h-11 w-full rounded-lg border border-input bg-background px-3";

export function OuvrirUnExercice({ orgId, estProprietaire, personnes, aujourdhui, lienFiscal }: {
  orgId: string;
  estProprietaire: boolean;
  personnes: { id: string; nom: string; siren: string | null }[];
  aujourdhui: string;
  lienFiscal: string;
}) {
  const [etat, action, attente] = useActionStateProtegee(ouvrirExercice.bind(null, orgId), {});
  const [personne, choisir] = useState("");
  const [siren, noterSiren] = useState("");
  return (
    <details className="loc-carte">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Ouvrir un exercice</summary>
      <form data-saisie-confirmee className="space-y-3" action={action}>
        {estProprietaire ? <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm">Entité qui déclare
              <select name="personne" className={CHAMP} required value={personne} onChange={event => {
                choisir(event.target.value);
                noterSiren(personnes.find(p => p.id === event.target.value)?.siren ?? "");
              }}>
                <option value="">Choisir l’entité</option>
                {personnes.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-sm">Régime d’imposition
              <select name="regime" className={CHAMP}>
                <option value="bic_reel">Location meublée au réel</option>
                <option value="is">Impôt sur les sociétés</option>
              </select>
            </label>
          </div>
          <Link className="lien-discret inline-flex min-h-11 items-center" href={lienFiscal}>Vérifier le profil fiscal de l’année de clôture</Link>
        </> : <input type="hidden" name="regime" value="agence" />}
        <label className="grid gap-1 text-sm">SIREN de l’entité
          <input required name="siren" inputMode="numeric" pattern="[0-9 ]{9,14}" maxLength={14} className={CHAMP}
            value={siren} onChange={event => noterSiren(event.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Date d’ouverture<input required type="date" name="debut" className={CHAMP} max={aujourdhui} /></label>
          <label className="grid gap-1 text-sm">Date de clôture<input required type="date" name="fin" className={CHAMP} /></label>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" name="reprise" value="oui" />
          <span>L’activité existait déjà. Je reprends les soldes de la comptabilité précédente.</span></label>
        <BoutonEnvoi className="btn-or min-h-11" enCours={attente} enCoursTexte="Ouverture…">Ouvrir l’exercice</BoutonEnvoi>
        {etat.erreur && <p role="alert" className="err">{etat.erreur}</p>}
      </form>
    </details>
  );
}
