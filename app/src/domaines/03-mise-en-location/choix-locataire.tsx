"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Confirmation, ReferenceChoix, VueChoix } from "./choix";

type Props = {
  vue: VueChoix;
  consulterAction: (reference: ReferenceChoix) => Promise<boolean>;
  confirmerAction: (demande: Confirmation) => Promise<boolean>;
};
type Ligne = NonNullable<VueChoix>["lignes"][number];

function euros(valeur: number) {
  const entier = (BigInt(valeur) / BigInt(100)).toLocaleString("fr-FR");
  const fraction = valeur % 100;
  return entier + (fraction ? "," + String(fraction).padStart(2, "0") : "") + " €";
}

function Calculs({ ligne }: { ligne: Ligne }) {
  const { couverture, completude } = ligne;
  return (
    <dl className="space-y-3">
      <div>
        <dt className="font-medium">Ressources par rapport au loyer</dt>
        <dd>{couverture
          ? <>{euros(couverture.numerateur)} ÷ {euros(couverture.denominateur)} {couverture.numerateur % couverture.denominateur ? "≈" : "="} {
              (couverture.numerateur / couverture.denominateur).toLocaleString("fr-FR", { maximumFractionDigits: 3 })
            } fois le loyer</>
          : "Montant à compléter"}</dd>
      </div>
      <div>
        <dt className="font-medium">Rubriques du dossier</dt>
        <dd>{completude
          ? <>{completude.numerateur} sur {completude.denominateur} ({
              (completude.numerateur / completude.denominateur).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 })
            })</>
          : "Rubriques à compléter"}</dd>
      </div>
    </dl>
  );
}

export function ChoixLocataire({ vue, consulterAction, confirmerAction }: Props) {
  const [recapitulatif, preparer] = useState<ReferenceChoix | null>(null);
  const [message, informer] = useState("");
  const [attente, patienter] = useState(false);
  const [ferme, fermer] = useState(false);
  const enCours = useRef(false);

  if (!vue) return <p role="status">La comparaison est indisponible.</p>;
  const cible = recapitulatif && vue.lignes.find(({ reference }) =>
    reference.candidatureId === recapitulatif.candidatureId && reference.revision === recapitulatif.revision
    && reference.offreId === recapitulatif.offreId && reference.revisionOffre === recapitulatif.revisionOffre);

  async function agir(action: "voir" | "confirmer", ligne: Ligne) {
    if (enCours.current || ferme || (action === "confirmer" && cible !== ligne)) return;
    enCours.current = true;
    patienter(true);
    informer("Vérification en cours…");
    try {
      if (action === "voir") {
        const ouvert = await consulterAction(ligne.reference);
        informer(ouvert ? "Dossier ouvert." : "Le partage n’est plus disponible. Actualisez la liste.");
      } else {
        const confirme = await confirmerAction({ ...ligne.reference, confirmation: true });
        fermer(true);
        informer(confirme ? "Votre choix est confirmé. Dossier n° " + ligne.numero + "." : "La candidature ou l’offre a changé. Actualisez la liste.");
      }
    } catch {
      informer("Opération interrompue. Réessayez.");
    } finally {
      patienter(false);
      enCours.current = false;
    }
  }

  return (
    <section className="mx-auto max-w-4xl space-y-4 px-4 py-5 sm:px-0">
      <h2 className="font-heading text-2xl">{cible ? "Confirmer le locataire" : "Comparer les candidatures"}</h2>
      <p className="font-medium">{vue.logement}</p>
      <p role="status" className="empty:hidden">{message}</p>
      {!ferme && (cible ? (
        <Card>
          <CardContent className="space-y-4">
            <h3 className="font-heading text-xl">Dossier n° {cible.numero}</h3>
            <Calculs ligne={cible} />
            <p>En confirmant, vous retenez ce candidat pour ce logement. Les nouvelles visites et candidatures seront fermées.</p>
            <div className="flex flex-wrap gap-3">
              <Button className="min-h-11" variant="outline" disabled={attente} onClick={() => { preparer(null); informer(""); }}>Retour</Button>
              <Button className="min-h-11" disabled={attente} onClick={() => agir("confirmer", cible)}>Confirmer mon choix</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {recapitulatif && <p>La candidature a changé. Vérifiez la liste avant de choisir.</p>}
          {vue.lignes.length === 0 ? <p>Aucune candidature pour ce logement.</p> : <>
            <p>On divise les ressources mensuelles justifiées par le loyer charges comprises.
              À égalité, on compare la part des rubriques demandées qui sont remplies.
              Vous gardez le choix, même sans rang.</p>
            <div className="grid gap-4 md:grid-cols-2">
              {vue.lignes.map(ligne => (
                <Card key={ligne.reference.candidatureId} role="group" aria-label={"Dossier n° " + ligne.numero}>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading text-xl">Dossier n° {ligne.numero}</h3>
                      <span className="rounded-full bg-muted px-3 py-1 text-sm">
                        {ligne.rang === null ? "À compléter" : "Rang " + ligne.rang}
                      </span>
                    </div>
                    <Calculs ligne={ligne} />
                    <div className="flex flex-wrap gap-3">
                      {ligne.consultable && <Button className="min-h-11" variant="outline" disabled={attente}
                        onClick={() => agir("voir", ligne)}>Voir le dossier</Button>}
                      <Button className="min-h-11" disabled={attente} onClick={() => {
                        preparer(ligne.reference);
                        informer("");
                      }}>Retenir ce candidat</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>}
        </>
      ))}
    </section>
  );
}
