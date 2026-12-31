"use client";

import { useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { donnerMonConge, type EtatConge } from "@/app/actions/conge-locataire";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formaterDate } from "@/lib/ged";
import { interlocuteurMajuscule, type InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
import { DELAI_RESTITUTION_DEPOT } from "@/lib/rappels-droit-locataire";
import { ModesNotificationConge } from "@/components/modes-notification-conge";
import { MotifsPreavisReduit } from "@/components/motifs-preavis-reduit";

// « Vous quittez le logement ? » — le congé se donne hors de Gerimmo (RM-A3 : l'espace ne notifie pas) ; l'espace sert à
// prévenir le gestionnaire tout de suite (intention de congé) et à suivre la suite. Audit Codex du 02/12/2026 (LA-01) :
// la carte ne dit plus que la lettre recommandée « seule » fait courir le préavis ; l'article 15 I (25-8 en meublé)
// prévoit trois modes, chacun avec son point de départ (lib/rappels-droit-locataire).
function ModeleLettreConge() {
  return (
    <a className="btn-secondaire inline-flex min-h-11 items-center" href="https://www.service-public.gouv.fr/simulateur/calcul/CongeLogement" target="_blank" rel="noreferrer">
      Préparer ma lettre de congé
    </a>
  );
}

export function CarteConge({
  orgId,
  enPreavis,
  dateFin,
  preavisMois,
  zoneTendue = false,
  intentionDu,
  interlocuteur,
}: {
  orgId: string;
  // Le bail est déjà en préavis : le congé est enregistré, on montre la suite
  enPreavis: boolean;
  dateFin: string | null;
  // 1 (meublé) ou 3 — indicatif, calculé par la page depuis le bail
  preavisMois: number;
  /** Lot T1 : logement nu en zone tendue — un mois seulement si la lettre de congé le précise et le justifie. */
  zoneTendue?: boolean;
  // Une intention déjà transmise, pas encore confirmée par le gestionnaire
  intentionDu: string | null;
  /** Lot 47 : « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire. */
  interlocuteur: InterlocuteurLocataire;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [etat, action] = useActionState<EtatConge, FormData>(
    donnerMonConge.bind(null, orgId),
    {}
  );

  if (enPreavis) {
    return (
      <div className="loc-carte">
        <h2 className="titre-carte text-base font-medium">Votre congé est enregistré</h2>
        <div className="mt-2.5">
          <div className="loc-etape f">
            <span className="pt" />
            <span>
              Congé confirmé par votre {interlocuteur}
              {dateFin ? ` — fin de bail le ${formaterDate(dateFin)}` : ""}
            </span>
          </div>
          <div className="loc-etape">
            <span className="pt" />
            <span>
              État des lieux de sortie le jour de la remise des clés — votre{" "}
              {interlocuteur} convient de la date avec vous
            </span>
          </div>
          <div className="loc-etape">
            <span className="pt" />
            <span>
              {/* Lot T3 (R11-A3) : le critère de l'article 22 est la conformité de l'état des lieux de sortie à celui
                  d'entrée, pas l'existence de retenues (« 2 mois si des retenues sont justifiées »). Audit « droit
                  visible » du 01/12/2026 (défaut 3) : le délai court à compter de la remise des clés, pas de l'état des
                  lieux ; formulation commune : lib/rappels-droit-locataire. */}
              Dépôt de garantie restitué {DELAI_RESTITUTION_DEPOT}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (intentionDu || etat.succes) {
    return (
      <div className="loc-carte">
        <h2 className="titre-carte text-base font-medium">Votre départ est annoncé</h2>
        <div className="mt-2.5">
          <div className="loc-etape f">
            <span className="pt" />
            <span>
              {interlocuteurMajuscule(interlocuteur)} prévenu
              {intentionDu ? ` le ${formaterDate(intentionDu)}` : ""}
            </span>
          </div>
          <div className="loc-etape">
            <span className="pt" />
            <div className="min-w-0">
              <b className="font-semibold">Donnez maintenant votre congé à votre {interlocuteur}</b> : cette annonce
              ne le remplace pas. Le congé se donne :
              <ModesNotificationConge className="mt-1" />
              <div className="mt-3"><ModeleLettreConge /></div>
            </div>
          </div>
          <div className="loc-etape">
            <span className="pt" />
            <span>
              À réception de votre congé, votre {interlocuteur} confirme la date de fin de bail —
              vous la verrez ici
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="loc-carte">
      {!ouvert ? (
        <>
          <h2 className="titre-carte text-base font-medium">Vous quittez le logement ?</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Préparez votre lettre et prévenez votre {interlocuteur} de votre départ.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ModeleLettreConge />
            <Button type="button" variant="outline" size="sm" onClick={() => setOuvert(true)}>
              Annoncer mon départ
            </Button>
          </div>
          <details className="mt-2 text-sm text-muted-foreground">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
            <ModesNotificationConge />
          </details>
        </>
      ) : (
        <form data-saisie-confirmee action={action}>
          <h2 className="titre-carte text-base font-medium">Annoncer votre départ</h2>
          <div className="mt-1.5 text-sm text-muted-foreground">
            <p>
              Votre préavis sera d’environ <b className="font-semibold">{preavisMois} mois</b>
              {preavisMois === 1 ? " (logement meublé)" : ""}. Son point de départ dépend de la façon dont vous donnez
              votre congé :
            </p>
            <ModesNotificationConge className="mt-1" />
            <div className="mt-3"><ModeleLettreConge /></div>
            <p className="mt-1">
              L’annonce faite ici prévient votre {interlocuteur}, elle ne remplace pas le congé.
            </p>
          </div>
          {/* Les motifs qui réduisent le préavis (audit du 27/09) : le champ
              suggérait « Mutation… » sans dire que la mutation ramène le
              préavis à un mois — à condition de le justifier ([[Bail]],
              RM-1.10.5 : justificatif obligatoire). */}
          {/* Audit « droit visible » du 01/12/2026 (défaut 4) : la liste partielle d'avant (« mutation, perte d'emploi,
              RSA ou AAH, état de santé, violences conjugales… ») devient celle de l'article 15 I, la même que dans
              « Mon logement » et la FAQ. */}
          {preavisMois > 1 && (
            <div className="mt-2 text-sm text-muted-foreground">
              <p>
                Le préavis est ramené à <b className="font-semibold">1 mois</b> dans les cas suivants :
              </p>
              <MotifsPreavisReduit className="mt-1" noteZoneTendue={zoneTendue ? "c’est le cas du vôtre" : null} />
              <p className="mt-1">
                Indiquez le motif dans votre lettre et joignez-y le justificatif — sans cela, le préavis reste de 3 mois.
              </p>
            </div>
          )}
          <Label htmlFor="conge-motif" className="mt-3">
            Un mot pour votre {interlocuteur} (facultatif)
          </Label>
          {/* En erreur, la saisie est reposée via etat.valeurs (audit 09/09) */}
          <input
            id="conge-motif"
            name="motif"
            defaultValue={etat.valeurs?.motif}
            placeholder="Mutation, achat, déménagement…"
            className="mt-1 h-11 w-full rounded-[var(--rayon-champ)] border border-input bg-transparent px-3 text-sm"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <BoutonEnvoi enCoursTexte="Envoi…" size="sm">
              Prévenir mon {interlocuteur}
            </BoutonEnvoi>
            <Button type="button" variant="outline" size="sm" onClick={() => setOuvert(false)}>
              Annuler
            </Button>
          </div>
          {etat.erreur && (
            <p className="err mt-2 !mb-0" role="alert">
              {etat.erreur}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
