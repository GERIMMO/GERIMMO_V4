"use client";

import { useState, useTransition } from "react";
import { activerBailPapierExistant, corrigerBail, envoyerBailSigne } from "@/app/actions/baux";
import { Button, buttonVariants } from "@/components/ui/button";
import { Modale } from "@/components/ui/modale";
import { Spinner } from "@/components/ui/spinner";
import { afficherToast } from "@/components/ui/toast";
import { formaterDateHeure } from "@/lib/ged";
import { useBaseEspace } from "@/components/racine-espace-contexte";

// Bail signé déposé (sprint « Alertes & documents ») : prévisualisation dans
// la modale unique, puis « Envoyer » au locataire renseigné ou « Corriger »
// (retour au brouillon tant qu'aucun loyer n'a été appelé). Le toast se
// déclenche à la résolution de l'action, jamais dans un effet.
export function CarteBailSigne({
  orgId,
  bailId,
  documentId,
  envoyeLe,
  locataireEmail,
  corrigeable,
  etat,
  activationDisponible,
}: {
  orgId: string;
  bailId: string;
  documentId: string;
  envoyeLe: string | null;
  locataireEmail: string | null;
  corrigeable: boolean;
  // Un vieux brouillon peut porter un PDF sans être actif (données d'avant le
  // 30/08) : le texte ne doit pas mentir sur l'état du bail.
  etat: string;
  activationDisponible: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [ouverte, setOuverte] = useState(false);
  const [confirmerCorrection, setConfirmerCorrection] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const fichier = `${base}/documents/${documentId}/fichier`;

  function envoyer() {
    setErreur(null);
    demarrer(async () => {
      const res = await envoyerBailSigne(orgId, bailId);
      if (res.erreur) setErreur(res.erreur);
      else {
        afficherToast(res.succes ?? "Bail envoyé.");
        setOuverte(false);
      }
    });
  }

  function corriger() {
    setErreur(null);
    demarrer(async () => {
      const res = await corrigerBail(orgId, bailId);
      if (res.erreur) setErreur(res.erreur);
      else {
        afficherToast(res.succes ?? "Bail remis en brouillon.");
        setOuverte(false);
      }
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-success-soft-foreground">
        {etat === "actif" ? "Bail signé déposé — le bail est actif." : etat === "preavis" ? "Le bail signé est conservé pendant le préavis." : etat === "termine" ? "Le contrat signé de cette location terminée reste consultable." : "Le PDF signé est enregistré."}
        {envoyeLe && (
          <span className="text-muted-foreground"> Envoyé au locataire le {formaterDateHeure(envoyeLe)}.</span>
        )}
      </p>
      {etat === "brouillon" && activationDisponible && <Button type="button" disabled={enCours} onClick={() => demarrer(async () => {
        setErreur(null);
        const res = await activerBailPapierExistant(orgId, bailId);
        if (res.erreur) setErreur(res.erreur);
        else afficherToast("Le bail est actif.");
      })}>Activer la location</Button>}
      {!ouverte && erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setOuverte(true)}>
          Prévisualiser
        </Button>
        <a href={fichier} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Ouvrir dans un onglet
        </a>
      </div>

      {ouverte && (
        <Modale
          titre="Bail signé"
          surtitre={locataireEmail ? `Locataire : ${locataireEmail}` : "Locataire sans e-mail"}
          large
          haut
          fermer={() => setOuverte(false)}
          pied={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {erreur && <p className="w-full text-sm text-destructive">{erreur}</p>}
              {corrigeable &&
                (confirmerCorrection ? (
                  <>
                    <span className="text-xs text-muted-foreground">
                      Le bail revient en brouillon, le lot redevient disponible, le PDF est détaché.
                    </span>
                    <Button type="button" size="sm" variant="destructive" disabled={enCours} onClick={corriger}>
                      {enCours && <Spinner />}
                      Confirmer la correction
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={enCours}
                    onClick={() => setConfirmerCorrection(true)}
                  >
                    Corriger
                  </Button>
                ))}
              <Button type="button" size="sm" disabled={enCours || !locataireEmail} onClick={envoyer}>
                {enCours ? <><Spinner /> …</> : envoyeLe ? "Renvoyer" : "Envoyer au locataire"}
              </Button>
            </div>
          }
        >
          {/* Le PDF déposé, tel que le locataire le verra dans « Mes documents ».
              Sur mobile, un PDF en iframe ne défile pas (iOS) : lien plein écran. */}
          <a
            href={fichier}
            target="_blank"
            rel="noreferrer"
            className={`${buttonVariants({ variant: "outline", size: "sm" })} w-full min-h-10 sm:hidden`}
          >
            Ouvrir le PDF
          </a>
          <iframe
            src={fichier}
            title="Aperçu du bail signé"
            className="hidden h-[60vh] w-full border border-border bg-muted sm:block"
          />
        </Modale>
      )}
    </div>
  );
}
