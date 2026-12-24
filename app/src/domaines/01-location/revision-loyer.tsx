"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { eur } from "@/lib/ged";
import { premierTermeSuivant } from "./calendrier";
import type { Indice } from "./irl";
import type { ChoixRevision, VueRevision } from "./validation-irl";

type Props = {
  vue: VueRevision | null;
  deciderAction: (empreinte: string, choix: ChoixRevision) => Promise<VueRevision>;
};

const date = (iso: string) => iso.split("-").reverse().join("/");
const euros = (centimes: number) => eur(centimes / 100);
const valeur = (i: Indice) => (i.centiemes / 100).toFixed(2).replace(".", ",");

function Observation({ indice }: { indice: Indice }) {
  return <li>T{indice.trimestre} {indice.annee} · {valeur(indice)} · publié le {date(indice.publieLe)}</li>;
}

export function RevisionLoyer({ vue, deciderAction }: Props) {
  if (!vue) return <p role="status">Aucune révision à examiner.</p>;
  if (vue.etat !== "proposition") return <p role="status">{vue.motif} Loyer hors charges · {euros(vue.loyerHcCentimes)}</p>;
  return <Calcul key={vue.empreinte + vue.choix + vue.demandeLe} initial={vue} deciderAction={deciderAction} />;
}

function Calcul({ initial, deciderAction }: {
  initial: Extract<VueRevision, { etat: "proposition" }>;
  deciderAction: Props["deciderAction"];
}) {
  const [vue, setVue] = useState(initial);
  const [attente, setAttente] = useState(false);
  const [erreur, setErreur] = useState(false);

  async function choisir(choix: ChoixRevision) {
    if (attente || vue.choix) return;
    setAttente(true);
    setErreur(false);
    try {
      const suite = await deciderAction(vue.empreinte, choix);
      if (suite.etat !== "proposition" || suite.empreinte !== vue.empreinte || suite.choix !== choix) {
        throw new Error();
      }
      setVue(suite);
    } catch {
      setErreur(true);
    } finally { setAttente(false); }
  }

  return (
    <section aria-label="Révision du loyer" className="mx-auto max-w-xl space-y-4 rounded-xl border p-5">
      <h2 className="text-xl font-semibold">Révision du loyer</h2>
      <p>Échéance du {date(vue.echeance)} · demande au plus tard le {date(vue.dateLimite)}</p>
      <div className="space-y-2 rounded-lg bg-muted p-4">
        <p>Calcul du loyer mensuel hors charges</p>
        <p className="text-lg font-semibold tabular-nums">
          {euros(vue.loyerHcCentimes)} × {valeur(vue.nouveau)} ÷ {valeur(vue.precedent)} = {euros(vue.propositionCentimes)}
        </p>
        <p className="text-sm">Arrondi au centime le plus proche.</p>
      </div>
      <ul className="space-y-2 text-sm">
        <Observation indice={vue.precedent} />
        <Observation indice={vue.nouveau} />
      </ul>
      <a className="underline" href={vue.source} target="_blank" rel="noopener noreferrer">
        Consulter la série Insee {vue.nouveau.serie}
      </a>
      {vue.demandeLe ? <p role="status">Demande transmise le {date(vue.demandeLe)}.
        Le loyer reste à {euros(vue.loyerHcCentimes)} pour tout ce mois.
        Il passe à {euros(vue.propositionCentimes)} le {date(premierTermeSuivant(vue.demandeLe))}, sans prorata.</p>
        : vue.choix === "ecarter" ? <p role="status">Proposition écartée. Loyer maintenu à {euros(vue.loyerHcCentimes)}.</p>
        : vue.choix === "valider" ? <p role="status">Révision validée. En attente de la preuve de transmission.
          Loyer inchangé à {euros(vue.loyerHcCentimes)}.</p>
        : <>
          <p>La validation ne transmet aucune demande au locataire.
            Le nouveau loyer s’appliquera le premier jour du mois suivant la demande, sans prorata.</p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={attente} onClick={() => choisir("valider")}>Valider la révision</Button>
            <Button variant="outline" disabled={attente} onClick={() => choisir("ecarter")}>Écarter</Button>
          </div>
        </>}
      {erreur && <p role="alert">Décision non confirmée. Actualisez le calcul avant de réessayer.</p>}
    </section>
  );
}
