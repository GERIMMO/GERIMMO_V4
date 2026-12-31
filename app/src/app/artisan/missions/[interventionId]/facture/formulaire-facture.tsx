"use client";

import { InfoContextuelle } from "@/components/info-contextuelle";
import { useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { useFormStatus } from "react-dom";
import { deposerMaFacture, type EtatArtisanAction } from "@/app/actions/artisan";
import { LignesDevis } from "../../../lignes-devis";
import { euros } from "../../../libelles";
import { ChampFichier } from "@/components/champ-fichier";
import { compresserChampFichiers } from "@/lib/compresser-image";
import { montantEnCentimes, type LigneDevis } from "@/lib/devis-structure";
import {
  CLASSE_AIDE,
  CLASSE_BOUTON_PRINCIPAL,
  CLASSE_CHAMP,
  CLASSE_LIBELLE,
  CLASSE_ZONE_TEXTE,
  Erreur,
} from "../../../ui";
import { MARQUE } from "@/lib/marque";

/**
 * Le dépôt de la facture (module 9.7, version simple — wiki : concepts/Devis).
 *
 * Le montant est PRÉ-REMPLI avec le plafond engagé (devis retenu, ou avenant
 * accepté). S'il change, le champ d'explication apparaît et devient
 * obligatoire : « écart alerté sans blocage, justifié par l'artisan, tranché
 * par l'agent ». La base revérifie tout (migration 20260927123000).
 */
function Envoyer({ creation }: { creation: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={CLASSE_BOUTON_PRINCIPAL} disabled={pending}>
      {pending ? "Envoi…" : creation ? "Créer et transmettre ma facture" : "Déposer ma facture"}
    </button>
  );
}

function enSaisie(cents: number | null): string {
  if (cents === null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function FormulaireFacture({
  interventionId,
  plafondCents, avecAvenant, lignesDevis, referenceDossier, adresseEntreprise, mentionsEntreprise, lieuTravaux,
}: {
  interventionId: string;
  plafondCents: number | null;
  avecAvenant: boolean;
  lignesDevis: LigneDevis[];
  referenceDossier: string;
  adresseEntreprise?: string;
  mentionsEntreprise?: string;
  lieuTravaux?: string;
}) {
  const [etat, action] = useActionState<EtatArtisanAction, FormData>(
    deposerMaFacture.bind(null, interventionId),
    {}
  );
  const [montant, setMontant] = useState(etat.valeurs?.montant ?? enSaisie(plafondCents));
  const saisi = montantEnCentimes(montant);
  const ecart = plafondCents !== null && saisi !== null ? saisi - plafondCents : 0;
  const libelleReference = avecAvenant ? "l’avenant accepté" : "le devis retenu";

  const [mode, setMode] = useState<"depot" | "particulier" | "sci">("depot");
  const creation = mode !== "depot";
  const suggestions: Record<string, string | undefined> = { adresse_entreprise: adresseEntreprise, lieu_travaux: lieuTravaux };
  const idNumero = useId();
  const idMontant = useId();
  const idJustification = useId();
  const idAdresseClient = useId();
  const idFichier = useId();

  return (
    <form data-saisie-confirmee action={action} className="space-y-5">
      <fieldset>
        <legend className={CLASSE_LIBELLE}>Comment souhaitez-vous facturer ?</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="mode_facture" value="depot" checked={!creation} onChange={() => setMode("depot")} />Déposer une facture existante</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="mode_facture" value="particulier" checked={mode === "particulier"} onChange={() => setMode("particulier")} />Créer une facture de travaux pour un particulier</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="mode_facture" value="sci" checked={mode === "sci"} onChange={() => setMode("sci")}/>Créer une facture pour une SCI</label>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={idNumero} className={CLASSE_LIBELLE}>
          Numéro de la facture
        </label>
        <input
          id={idNumero}
          name="numero"
          type="text"
          required
          maxLength={60}
          defaultValue={etat.valeurs?.numero}
          className={CLASSE_CHAMP}
        />
        {/* Audit palier 1 (P0-11, 23/11/2026) : Gerimmo ne numérote pas et ne contrôle pas les mentions ; il le dit. */}
        {creation && (
          <p className={CLASSE_AIDE} data-aide-numero-facture>
            {MARQUE.nom} ne numérote pas à votre place : il vérifie seulement que ce numéro n’est pas déjà utilisé ici.
            Reprenez le numéro suivant de votre propre série de factures, et relisez les mentions de la facture avant
            de l’envoyer : vous en restez responsable.
          </p>
        )}
      </div>

      {!creation && <div className="space-y-1.5">
        <label htmlFor={idMontant} className={CLASSE_LIBELLE}>
          Montant TTC (€)
        </label>
        <input
          id={idMontant}
          name="montant"
          type="text"
          inputMode="decimal"
          required
          value={montant}
          onChange={(e) => setMontant(e.target.value)}
          className={CLASSE_CHAMP}
        />
        {/* Sans devis retenu, il n'y a ni montant repris ni écart à expliquer. */}
        {plafondCents !== null && <p className={CLASSE_AIDE}>
          Pré-rempli avec le montant engagé. Un autre montant reste possible :
          expliquez alors l’écart, votre interlocuteur le tranchera.
        </p>}
      </div>}

      {!creation && ecart !== 0 && (
        <div className="space-y-1.5">
          <p>Écart avec {libelleReference} : {ecart > 0 ? "+" : ""}{euros(ecart)} TTC</p>
          <label htmlFor={idJustification} className={CLASSE_LIBELLE}>
            Pourquoi le montant diffère-t-il du montant engagé ?
          </label>
          <textarea
            id={idJustification}
            name="justification"
            rows={3}
            required
            maxLength={4000}
            defaultValue={etat.valeurs?.justification}
            className={CLASSE_ZONE_TEXTE}
          />
        </div>
      )}

      {creation ? <fieldset className="space-y-4">
        <legend className={CLASSE_LIBELLE}>{mode === "sci" ? "Facture à la SCI propriétaire" : "Facture au propriétaire particulier"}</legend>
        <p className={CLASSE_AIDE}>Utilisez le prochain numéro de votre série. Vérifiez les mentions et les conditions convenues avec votre client.</p>
        {mode === "sci" && <>
          <label className="block">SIREN de la SCI cliente<input className={`${CLASSE_CHAMP} mt-1.5`} name="siren_client" required inputMode="numeric" pattern="[0-9]{9}" maxLength={9}/></label>
          <div>
            <div className="flex items-center gap-2">
              <label htmlFor={idAdresseClient}>Adresse de facturation si différente du siège</label>
              <InfoContextuelle libelle="D’où viennent les coordonnées de la SCI ?">
                Le nom et le siège social proviennent du dossier du logement à la date de commande.
              </InfoContextuelle>
            </div>
            <input id={idAdresseClient} className={`${CLASSE_CHAMP} mt-1.5`} name="adresse_client" maxLength={500}/>
          </div>
          <label className="block">Numéro du bon de commande, si établi<input className={`${CLASSE_CHAMP} mt-1.5`} name="commande" maxLength={80}/></label>
          <label className="block">Conditions d’escompte pour paiement anticipé<input className={`${CLASSE_CHAMP} mt-1.5`} name="escompte" required maxLength={500}/></label>
          <label className="block">Pénalités de retard et indemnité de recouvrement applicables<textarea className={`${CLASSE_ZONE_TEXTE} mt-1.5`} name="retard" required maxLength={1000}/></label>
        </>}
        {([
          ["adresse_entreprise", "Adresse de votre entreprise", "text", 500],
          ["client_facture", "Nom du propriétaire à facturer", "text", 250],
          ["adresse_client", "Adresse de facturation du propriétaire", "text", 500],
          ["lieu_travaux", "Adresse des travaux", "text", 500],
          ["date_travaux", "Date de réalisation des travaux", "date", 10],
          ["date_echeance", "Date limite de règlement", "date", 10],
          ["conditions_facture", "Conditions de règlement", "text", 1000],
        ] as const).filter(([nom]) => mode !== "sci" || (nom !== "client_facture" && nom !== "adresse_client")).map(([nom, libelle, type, max]) => <label key={nom} className="block space-y-1"><span className={CLASSE_LIBELLE}>{libelle}</span><input name={nom} type={type} required maxLength={max} defaultValue={etat.valeurs?.[nom] ?? suggestions[nom]} className={CLASSE_CHAMP}/></label>)}
        <label className="block space-y-1"><span className={CLASSE_LIBELLE}>Mentions de votre entreprise et de TVA</span><textarea required maxLength={3000} className={CLASSE_ZONE_TEXTE} name="mentions_facture" defaultValue={etat.valeurs?.mentions_facture ?? mentionsEntreprise}/><span className={CLASSE_AIDE}>Indiquez vos mentions professionnelles, votre numéro de TVA ou le motif d’exonération applicable et, si nécessaire, votre assurance.</span></label>
        <p>Référence du dossier : <strong>{referenceDossier}</strong></p>
        <LignesDevis titre="Prestations facturées" initiales={lignesDevis} referenceDevisCents={plafondCents} libelleReference={libelleReference} afficherHtIncomplet />
        {plafondCents !== null && <label className="block space-y-1"><span className={CLASSE_LIBELLE}>Justification si le total diffère du montant engagé</span><textarea name="justification" maxLength={4000} className={CLASSE_ZONE_TEXTE} defaultValue={etat.valeurs?.justification}/></label>}
        <label className="flex items-start gap-2"><input type="checkbox" required name="confirmation_facture" value="oui"/>Je confirme le destinataire, le numéro de ma série, les mentions et le total à facturer.</label>
      </fieldset> : <div className="space-y-1.5">
        <label htmlFor={idFichier} className={CLASSE_LIBELLE}>
          Votre facture
        </label>
        <ChampFichier
            depotDirect
          id={idFichier}
          name="fichier"
          accept="application/pdf,image/jpeg,image/png"
          required
          onChange={(e) => {
            void compresserChampFichiers(e.currentTarget);
          }}
          className={`${CLASSE_CHAMP} min-h-13 py-2`}
        />
        <p className={CLASSE_AIDE}>PDF ou photo. Elle rejoint le dossier de l’intervention.</p>
      </div>}

      {etat.erreur && <Erreur>{etat.erreur}</Erreur>}

      <Envoyer creation={creation} />
    </form>
  );
}
