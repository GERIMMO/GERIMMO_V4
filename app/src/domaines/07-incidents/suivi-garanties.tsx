"use client";

import { useId, useState } from "react";
import { ChampFichier } from "@/components/champ-fichier";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { intitules, suggererEcheance, type DepotGarantie, type Famille, type SuiviGaranties } from "./garanties";

const familles = Object.keys(intitules) as Famille[];

function Piece({ famille, lire }: { famille: Famille; lire: (f: Famille) => Promise<string> }) {
  const [image, montrer] = useState("");
  const [erreur, alerter] = useState(false);
  return <>
    <button type="button" className="min-h-11 underline" onClick={async () => {
      alerter(false);
      try { montrer(image ? "" : await lire(famille)); }
      catch { alerter(true); }
    }}>{image ? "Masquer" : "Voir"} le justificatif</button>
    {erreur && <p role="alert">Pièce indisponible.</p>}
    {image && <picture>
      <img src={image} alt={"Justificatif · "+intitules[famille]} width={400} className="h-auto max-w-full" />
    </picture>}
  </>;
}

export function Garanties({ suivi, enregistrerAction, lireAction }: {
  suivi: SuiviGaranties;
  enregistrerAction: (depot: DepotGarantie) => Promise<void>;
  lireAction: (famille: Famille) => Promise<string>;
}) {
  const { dossier, precedent } = suivi;
  const champ = useId();
  const [famille, choisir] = useState<Famille | "aucune" | "">("");
  const [jour, dater] = useState("");
  const [fin, corriger] = useState("");
  const [erreur, alerter] = useState(false);
  const [enCours, patienter] = useState(false);
  const reception = dossier?.lignes[0]?.reception ?? jour;
  const options = familles.filter(f => !dossier?.lignes.some(g => g.famille === f));
  if (!precedent && !dossier) return null;
  return <section aria-label="Garanties des travaux" className="mx-auto grid min-w-0 max-w-lg gap-3 p-4">
    <h3 className="font-semibold">Garanties des travaux</h3>
    <p className="text-sm">Repères d’essai à vérifier sur pièces. Ces dates ne déterminent pas la couverture.</p>
    {precedent && <div className="rounded-lg border p-3">
      <h4>À la date de cette nouvelle panne</h4>
      {precedent.aucune ? <p>Aucune garantie retenue sur le dossier précédent.</p> :
        precedent.lignes.length ? <ul>{precedent.lignes.map(l => <li key={l}>{l}</li>)}</ul> :
        <p>Dossier précédent à examiner.</p>}
    </div>}
    {dossier?.aucune && <p>Aucune garantie retenue pour ces travaux.</p>}
    {dossier?.lignes.map(g => <div key={g.famille} className="rounded-lg border p-3">
      <h4>{intitules[g.famille]}</h4>
      <p>Réception du {g.reception} · repère au {g.echeance}</p>
      <Piece famille={g.famille} lire={lireAction} />
    </div>)}
    {dossier && !dossier.aucune && options.length > 0 && <details>
      <summary className="min-h-11 cursor-pointer py-3 underline">Renseigner les garanties</summary>
      <form method="post" className="grid gap-3" data-saisie-confirmee onSubmit={async e => {
        e.preventDefault();
        if (!famille || enCours) return;
        const donnees = new FormData(e.currentTarget);
        preparerSoumission(e.currentTarget,donnees);
        patienter(true);
        alerter(false);
        try {
          await enregistrerAction(famille === "aucune" ? { famille } :
            { famille, reception, echeance: fin, fichier: donnees.get("piece") as File });
          confirmerSoumission(donnees);
          choisir("");
          corriger("");
        } catch { alerter(true); }
        finally { patienter(false); }
      }}>
        <label>Garantie à suivre
          <select className="block min-h-11 w-full rounded-md border p-2" name="famille" required disabled={enCours}
            value={famille} onChange={e => {
              const f = e.target.value as Famille | "aucune";
              choisir(f);
              corriger(f === "aucune" ? "" : suggererEcheance(f,reception));
            }}>
            <option disabled value="">Choisir après vérification</option>
            {options.map(f => <option key={f} value={f}>{intitules[f]}</option>)}
            {!dossier.lignes.length && <option value="aucune">Aucune garantie applicable</option>}
          </select>
        </label>
        {famille && famille !== "aucune" && <>
          <label>Date de réception sur le justificatif
            <input type="date" name="reception" className="block min-h-11 w-full rounded-md border p-2"
              required readOnly={!!dossier.lignes.length} value={reception} disabled={enCours} onChange={e => {
                dater(e.target.value);
                corriger(suggererEcheance(famille,e.target.value));
              }} />
          </label>
          <label>Échéance à vérifier et corriger
            <input type="date" name="fin" required disabled={enCours} className="block min-h-11 w-full rounded-md border p-2"
              value={fin} onChange={e => corriger(e.target.value)} />
          </label>
          <label htmlFor={champ}>Justificatif privé (photo JPEG ou PNG, 4 Mo maximum)</label>
          <ChampFichier id={champ} key={famille} name="piece" accept="image/png,image/jpeg"
            required disabled={enCours} aria-label="Justificatif privé" />
        </>}
        {erreur && <p role="alert">Vérifiez les dates et le justificatif. Actualisez en cas de doute.</p>}
        <BoutonEnvoi enCours={enCours} className="min-h-11">Enregistrer le suivi</BoutonEnvoi>
      </form>
    </details>}
  </section>;
}
