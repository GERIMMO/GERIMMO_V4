"use client";
import { useContext } from "react";
import { ArrowRight, Check, Circle, CircleHelp, ListChecks } from "lucide-react";
import { CompletudeBail } from "@/lib/suivi-enregistrement";
import { joindreRetourBail } from "@/lib/retour-bail-personne";
import { useBaseEspace } from "@/components/racine-espace-contexte";
import { annoncerDossierBail, type ActivationAnnonceBail, type StatutAnnonce } from "@/lib/annonce-dossier-bail";
import type { RecapitulatifPiecesBail } from "@/lib/recapitulatif-pieces-bail";
import styles from "./annonce-dossier-bail.module.css";

const ICONES: Record<StatutAnnonce, typeof Check> = { connu: Check, a_fournir: Circle, a_verifier: CircleHelp };
const LIBELLES: Record<StatutAnnonce, string> = { connu: "Déjà connu", a_fournir: "À fournir", a_verifier: "À vérifier" };

/** Première étape du bail : ce que la production du PDF et l'activation demanderont, ce qui est déjà connu.
 * Le contrôle du contrat (CompletudeBail) est celui de l'assistant : l'annonce suit chaque enregistrement. */
export function AnnonceDossierBail({ orgId, bailId, pieces, activation, locataireDesigne, meuble }: {
  orgId: string; bailId: string; pieces?: RecapitulatifPiecesBail; activation: ActivationAnnonceBail; locataireDesigne: boolean; meuble: boolean;
}) {
  const controle = useContext(CompletudeBail);
  const base = useBaseEspace(orgId);
  const groupes = annoncerDossierBail({ controle, pieces, activation, locataireDesigne, meuble, profilHref: joindreRetourBail(`${base}/profil`, bailId, 1) });
  const lignes = groupes.flatMap(g => g.lignes);
  const connues = lignes.filter(l => l.statut === "connu").length;
  return <details open className={styles.annonce} data-annonce-bail>
    <summary>
      <span className={styles.icone}><ListChecks size={19} aria-hidden="true" /></span>
      <span><strong>Ce que ce bail va vous demander</strong><small>{connues} élément{connues > 1 ? "s" : ""} déjà connu{connues > 1 ? "s" : ""} sur {lignes.length}</small></span>
    </summary>
    <p className={styles.introduction}>Le PDF du bail n’est produit que lorsque toutes les mentions du contrat type sont renseignées ; le bail s’active ensuite au dépôt du contrat signé. Ce qui est déjà enregistré est repris, sans nouvelle saisie.</p>
    <div className={styles.groupes}>{groupes.map(g => <section key={g.id} aria-labelledby={`annonce-${g.id}`}>
      <h4 id={`annonce-${g.id}`}>{g.titre}</h4>
      <ul>{g.lignes.map(l => {
        const Icone = ICONES[l.statut];
        return <li key={l.id} data-statut={l.statut}>
          <Icone size={16} className={styles.statut} aria-hidden="true" />
          <div>
            <strong>{l.libelle}</strong>
            <p>{l.detail}</p>
            {l.href && l.statut !== "connu"
              ? <a href={l.href} className={styles.etat}><span className="sr-only">{LIBELLES[l.statut]} : </span>{l.etat}<ArrowRight size={13} aria-hidden="true" /></a>
              : <span className={styles.etat}><span className="sr-only">{LIBELLES[l.statut]} : </span>{l.etat}</span>}
          </div>
        </li>;
      })}</ul>
    </section>)}</div>
    <p className={styles.note}>Avant la remise des clés, sans bloquer ni le PDF ni l’activation : l’état des lieux d’entrée et l’attestation d’assurance du locataire.</p>
  </details>;
}
