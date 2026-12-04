"use client";

import { useContext, useState, useTransition } from "react";
import { genererDocument, type EtatGeneration } from "@/app/actions/documents-generes";
import type { CodeModele } from "@/lib/documents/modeles";
import { afficherToast } from "@/components/ui/toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { actualiserControleGeneration } from "@/lib/documents/controle-generation";
import { CompletudeBail } from "@/lib/suivi-enregistrement";
import { ETAPE_RECAPITULATIF_BAIL } from "@/lib/retour-bail-personne";
import { cibleChampBail } from "@/lib/documents/champs-bail-parcours";
import { lienPourManquant } from "@/lib/documents/ou-renseigner";
import { DOCUMENTS_ZOHO, type ModeleSignature } from "@/lib/politique-signature";
import { OuvrirSignatureDocument } from "@/components/ouvrir-signature-document";
import { PhraseVoiesSignature } from "@/components/voies-signature";
import { useRacineEspace } from "@/components/racine-espace-contexte";

// Bouton commun du sprint « Documents-0 » : génère le PDF, toast à la
// résolution (convention 23/08), puis propose d'ouvrir le document et dit
// quels champs sont restés en libellé — la même liste part en recette.
export function BoutonGenererDocument({
  orgId,
  code,
  cibleId,
  cheminRetour,
  libelle,
  variant = "outline",
  size = "sm",
  // Les choix du geste (motif d'un congé, garant d'un cautionnement…)
  options,
  completionSurPlace = false,
  proposerSignature = true,
  voiePapier = "imprimez le PDF et faites-le signer par les parties.",
}: {
  orgId: string;
  code: CodeModele;
  cibleId: string;
  cheminRetour: string;
  libelle: string;
  variant?: "outline" | "ghost" | "default";
  size?: "sm" | "default";
  options?: Record<string, string>;
  completionSurPlace?: boolean;
  proposerSignature?: boolean;
  /** Comment signer ce document sur papier, à cet endroit (fin de la phrase qui présente les deux voies). */
  voiePapier?: string;
}) {
  const LienCompletion = completionSurPlace ? "a" : Link;
  // Décision D27 : les liens de cet espace vivent sous /espace/<id> chez le propriétaire direct.
  const racine = useRacineEspace();
  const base = `${racine}/${orgId}`;
  const [enCours, demarrer] = useTransition();
  const [resultat, setResultat] = useState<EtatGeneration | null>(null);

  const controle = useContext(CompletudeBail);
  const affichage = completionSurPlace ? actualiserControleGeneration(resultat, controle) : resultat;
  const [montrerTous, setMontrerTous] = useState(false);

  // Le modèle de ce document, s'il peut partir en signature électronique.
  const modeleSignature = proposerSignature && Object.hasOwn(DOCUMENTS_ZOHO, code) ? (code as ModeleSignature) : null;

  function generer() {
    setMontrerTous(false);
    setResultat(null);
    demarrer(async () => {
      try {
        const res = await genererDocument(orgId, code, cibleId, cheminRetour, options);
        setResultat(res);
        if (res.succes) afficherToast(res.succes);
      } catch {
        setResultat({ erreur: "La connexion a été interrompue. Vérifiez les documents du dossier avant de relancer la génération." });
      }
    });
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {/* Décision du 24/11/2026 (Q11) : voie électronique ouverte, elle est proposée en premier ; le PDF à imprimer et
          à faire signer sur papier reste là, juste après. Relecture (B1, B2) : service fermé ou agence, le PDF d'abord
          (un seul des deux boutons s'affiche, selon l'état de la voie). */}
      {modeleSignature && <OuvrirSignatureDocument place="avant" orgId={orgId} selection={{code:modeleSignature,cibleId,options}}/>}
      <Button type="button" size={size} variant={variant} disabled={enCours} onClick={generer}>
        {enCours ? <><Spinner /> Génération…</> : libelle}
      </Button>
      {modeleSignature && <OuvrirSignatureDocument place="apres" orgId={orgId} selection={{code:modeleSignature,cibleId,options}}/>}
      {modeleSignature && <PhraseVoiesSignature code={modeleSignature} papier={voiePapier} className="w-full text-xs text-muted-foreground" />}
      {affichage?.documentId && (
        <a
          href={`${base}/documents/${affichage.documentId}/fichier`}
          target="_blank"
          rel="noreferrer"
          className="lien-discret text-xs"
        >
          Ouvrir le PDF
        </a>
      )}
      {affichage?.erreur && <span className="text-xs text-destructive">{affichage.erreur}</span>}
      {affichage && (affichage.manquants?.length ?? 0) > 0 && (
        <span className="block w-full text-xs text-warning-soft-foreground">
          À renseigner avant de générer le PDF :{" "}
          {affichage.manquants!.slice(0, montrerTous ? undefined : 5).map((m, i) => {
            const cible = code === "edl" && /état de |neuf, bon|compteur|index/i.test(m)
              ? { href: `${cheminRetour}#${/compteur|index/i.test(m) ? "edl-compteurs" : "edl-pieces"}`, ecran: /compteur|index/i.test(m) ? "compteurs de l’état des lieux" : "pièces de l’état des lieux" }
              : lienPourManquant(m, orgId, affichage.liens ?? [], code, racine, affichage.emetteur, affichage.seulementEnTete, affichage.videsBailleur);
            return (
              <span key={m}>
                {i > 0 && " · "}
                {m}
                {(cible || completionSurPlace) && (
                  <>
                    {" "}
                    <LienCompletion href={completionSurPlace ? cibleChampBail(m, orgId, racine, { bailId: cibleId, etape: ETAPE_RECAPITULATIF_BAIL }).href : cible!.href} className="lien-discret">
                      {completionSurPlace ? "Compléter ici" : `renseigner (${cible!.ecran})`} →
                    </LienCompletion>
                  </>
                )}
              </span>
            );
          })}
          {affichage.manquants!.length > 5 && (
            <button type="button" className="ml-2 lien-discret" aria-expanded={montrerTous} onClick={() => setMontrerTous(!montrerTous)}>
              {montrerTous ? "Réduire la liste" : `Voir les ${affichage.manquants!.length} informations à compléter`}
            </button>
          )}
        </span>
      )}
    </span>
  );
}
