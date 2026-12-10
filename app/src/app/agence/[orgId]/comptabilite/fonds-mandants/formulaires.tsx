"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import { useRef, useState } from "react";
import { noterMouvementFonds, ouvrirCompteFonds, type EtatFonds } from "@/app/actions/fonds-mandants";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { identiteMandant, TITULAIRES_FONDS, TYPES_FONDS, type MandatFonds } from "@/lib/fonds-mandants";
import { useActionFormulaire } from "@/lib/use-action-formulaire";

const champ = "min-h-11 w-full rounded-lg border border-input bg-background px-3";

function RetourFonds({ etat }: { etat: EtatFonds }) {
  return etat.erreur ? <p className="err" role="alert">{etat.erreur}</p>
    : etat.succes ? <p role="status">{etat.succes}</p> : null;
}

export function FormulaireCompte({ orgId, mois }: { orgId: string; mois: string }) {
  const { etat, enCours, soumettre } = useActionFormulaire<EtatFonds>(ouvrirCompteFonds.bind(null, orgId));
  return (
    <details className="loc-carte">
      <summary className="cursor-pointer font-semibold">Ajouter un compte bancaire de fonds mandants</summary>
      <form className="mt-3 space-y-3" onSubmit={soumettre} data-saisie-confirmee>
        <p className="text-sm text-muted-foreground">Indiquez le mois à partir duquel vous disposez d’un relevé et du détail des sommes reprises par mandat.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Nom du compte<input className={champ} name="compte" minLength={2} maxLength={80} required /></label>
          <label className="grid gap-1 text-sm">Premier jour du suivi<input className={champ} name="debut" type="date" defaultValue={mois} required /></label>
        </div>
        <BoutonEnvoi className="btn-secondaire min-h-11" enCours={enCours}>Ajouter le compte</BoutonEnvoi>
        <RetourFonds etat={etat} />
      </form>
    </details>
  );
}

export function FormulaireMouvement({ orgId, compte, mandats, debut, jour, annule = null }: {
  orgId: string;
  compte: string;
  mandats: MandatFonds[];
  debut: string;
  jour: string;
  annule?: string | null;
}) {
  const cle = useRef("");
  const [type, changerType] = useState<keyof typeof TYPES_FONDS>("encaissement_loyer");
  const titulaireLibre = type === "solde_ouverture" || type === "transfert_entrant" || type === "transfert_sortant";
  const { etat, soumettre, enCours, version } = useActionFormulaire<EtatFonds>(async (_, f) => {
    if (!cle.current) cle.current = nouvelleCleEnvoi();
    f.set("cle_envoi", cle.current);
    const resultat = await noterMouvementFonds(orgId, compte, annule, f);
    if (resultat.succes) cle.current = "";
    return resultat;
  }, true);
  return (
    <details className={annule ? "text-sm" : "loc-carte"}>
      <summary className="cursor-pointer font-semibold">{annule ? "Corriger ce mouvement" : "Enregistrer un mouvement"}</summary>
      <form key={version} className="mt-3 space-y-3" onSubmit={soumettre} data-saisie-confirmee>
        {annule
          ? <p className="text-sm text-muted-foreground">La correction conserve le mouvement initial et inscrit une contre-écriture datée du même jour.</p>
          : <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Mandat
              <select className={champ} name="mandat" defaultValue="" required>
                <option value="" disabled>Choisir un mandat signé</option>
                {mandats.map(m => <option key={m.id} value={m.id}>{identiteMandant(m)}{m.date_debut ? ` · ${m.date_debut}` : ""} · {m.id.slice(0, 8)}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Type de mouvement
              <select className={champ} name="type" value={type} onChange={e => changerType(e.target.value as keyof typeof TYPES_FONDS)}>
                {Object.entries(TYPES_FONDS).map(([v, libelle]) => <option key={v} value={v}>{libelle}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Date du mouvement
              <input className={champ} name="jour" type="date" defaultValue={type === "solde_ouverture" ? debut : jour} key={type === "solde_ouverture" ? "ouverture" : "courant"} min={debut} required />
            </label>
            {titulaireLibre && <label className="grid gap-1 text-sm">À qui appartiennent les fonds ?
              <select className={champ} name="titulaire" defaultValue="proprietaire">
                {Object.entries(TITULAIRES_FONDS).map(([v, libelle]) => <option key={v} value={v}>{libelle}</option>)}
              </select>
            </label>}
            <label className="grid gap-1 text-sm">Montant en euros<input className={champ} name="montant" inputMode="decimal" required /></label>
            {type === "honoraires" && <label className="grid gap-1 text-sm">Dont TVA en euros<input className={champ} name="tva" inputMode="decimal" defaultValue="0" required /></label>}
          </div>}
        <label className="grid gap-1 text-sm">{annule ? "Motif de la correction" : "Référence de la pièce"}
          <input className={champ} name="piece" maxLength={180} required />
        </label>
        <BoutonEnvoi className="btn-secondaire min-h-11" enCours={enCours}>{annule ? "Enregistrer la contre-écriture" : "Ajouter le mouvement"}</BoutonEnvoi>
        <RetourFonds etat={etat} />
      </form>
    </details>
  );
}
