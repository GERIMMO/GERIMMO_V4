"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { VueSortie } from "@/socle/sortie-logement";

type Props = {
  initiale: VueSortie;
  signerAction: (empreinte: string) => Promise<VueSortie>;
  telechargerAction: () => Promise<string>;
};

function date(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}

export function ConstatSortie({ initiale, signerAction, telechargerAction }: Props) {
  const [vue, afficher] = useState(initiale);
  const [accord, accepter] = useState(false);
  const [attente, patienter] = useState(false);
  const [erreur, signaler] = useState("");

  async function agir() {
    if (attente) return;
    patienter(true);
    signaler("");
    try {
      if (vue.remisLe) {
        const contenu = await telechargerAction();
        const lien = document.createElement("a");
        lien.href = URL.createObjectURL(new Blob([contenu], { type: "text/html;charset=utf-8" }));
        lien.download = "etat-des-lieux-sortie.html";
        lien.click();
        setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
      } else if (accord && !vue.signe) {
        afficher(await signerAction(vue.empreinte));
      }
    } catch { signaler("Action non confirmée. Vérifiez vos droits et réessayez."); }
    finally { patienter(false); }
  }

  return <section className="mx-auto max-w-2xl space-y-4 p-4 [overflow-wrap:anywhere]">
    <h1 className="text-xl font-semibold">État des lieux de sortie</h1>
    <p>{vue.adresse} · Établi sur place à la restitution le {date(vue.etablieLe)}</p>
    <p>Domicile du bailleur · {vue.domicile}</p>
    {vue.parties.map((p, i) => <div key={i}>
      <p>{p.nom} ({p.role}) · {p.signeLe ? "Signature du " + date(p.signeLe) : "À signer"}</p>
      {p.nouvelleAdresse && <p>Nouvelle adresse · {p.nouvelleAdresse}</p>}
    </div>)}
    <h2 className="font-semibold">{vue.entree ? "Comparaison avec l’entrée du " + date(vue.entree.date)
      : "Sans état des lieux d’entrée"}</h2>
    <p>La signature ne valide aucune retenue sur le dépôt de garantie.</p>
    {vue.comparaison.map(ligne => <section key={ligne.id} className="space-y-2 rounded-xl border p-3">
      <h3 className="font-semibold">{ligne.rubrique}</h3>
      <div className="grid grid-cols-2 gap-3">
        {(["entree", "sortie"] as const).map(cote => {
          const repere = ligne[cote];
          const titre = cote === "entree" ? "Entrée" : "Sortie";
          return <div key={cote} className="min-w-0">
            <h4>{titre}</h4>
            <p className="whitespace-pre-wrap">{repere?.detail ?? "Non renseigné"}</p>
            {repere?.photo && <picture><img src={repere.photo} alt={titre + " · " + ligne.rubrique}
              width={280} className="max-w-full" /></picture>}
          </div>;
        })}
      </div>
      <p>{ligne.evolution}</p>
    </section>)}
    {vue.remisLe ? <>
      <p role="status">Exemplaire remis le {date(vue.remisLe)}</p>
      <Button className="min-h-11" disabled={attente} onClick={agir}>Télécharger mon exemplaire</Button>
    </> : vue.signe ? <p role="status">En attente des autres signatures.</p> : <>
      <label className="block"><input type="checkbox" checked={accord} disabled={attente}
        onChange={e => accepter(e.target.checked)} /> Je confirme ce constat établi ensemble sur place.</label>
      <Button className="min-h-11" disabled={!accord || attente} onClick={agir}>Signer</Button>
    </>}
    {erreur && <p role="alert">{erreur}</p>}
  </section>;
}
