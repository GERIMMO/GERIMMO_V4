"use client";

import { InfoContextuelle } from "@/components/info-contextuelle";
import { useId, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import Link from "next/link";
import { FileUp } from "lucide-react";
import styles from "./attestations.module.css";
import { jourAttestation } from "@/lib/dates-attestation";
import { useFormStatus } from "react-dom";
import { deposerMaPiece, type EtatArtisanAction } from "@/app/actions/artisan";
import { ChampFichier } from "@/components/champ-fichier";
import { compresserChampFichiers } from "@/lib/compresser-image";
import { LISTE_PIECES, PIECES_ARTISAN, PORTEE_PIECES } from "../libelles";
import {
  Carte,
  CLASSE_AIDE,
  CLASSE_BOUTON_PRINCIPAL,
  CLASSE_CHAMP,
  CLASSE_LIBELLE,
  Erreur,
  Succes,
} from "../ui";

/**
 * Le dépôt d'une attestation — RM-8.2.1 : c'est l'ARTISAN qui dépose, pas
 * l'agence, et ses pièces valent pour TOUTES les agences (RM-8.2.8). Elles ne
 * vivent donc pas dans la GED d'une agence mais dans son propre dossier.
 *
 * La date de fin de validité est le champ qui compte : c'est elle qui fait foi
 * pour le filtre décennale, et la base la refuse absente (sauf certification).
 * Elle est donc exigée ici AVANT que le fichier ne parte — un fichier monté
 * qu'une RPC refuse ensuite reste au Storage, seul le super admin pouvant l'en
 * retirer.
 *
 * Une nouvelle attestation RETIRE la précédente du même type : on le dit, pour
 * qu'on ne cherche pas l'ancienne ensuite.
 */
function Envoyer() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={CLASSE_BOUTON_PRINCIPAL} disabled={pending}>
      {pending ? "Envoi…" : "Déposer l'attestation"}
    </button>
  );
}

export function FormulairePiece({ typeSuggere }: { typeSuggere?: string }) {
  const [etat, action] = useActionState<EtatArtisanAction, FormData>(
    deposerMaPiece,
    {}
  );
  const [type, setType] = useState(typeSuggere ?? "decennale");
  const idType = useId();
  const idEmise = useId();
  const idExpire = useId();
  const idFichier = useId();

  const dateExigee = type !== "certification";
  // Une attestation ne s'émet pas dans le futur (retour recette du 02/10) ;
  // le serveur refuse aussi, ceci n'est que la butée du calendrier.
  const aujourdhui = jourAttestation();

  return (
    // `deposer` : l'ancre visée par l'état vide et par « Encore attendues ».
    <Carte id="deposer" className={styles.depot}>
      <div className={styles.enteteDepot}><span className={styles.icone}><FileUp size={21} aria-hidden/></span><div><h2>Déposer une attestation</h2><p>Choisissez votre document et renseignez sa validité.</p></div><Link href="/artisan/attestations">Annuler</Link></div>
      <form data-saisie-confirmee action={action} className="space-y-4">
        <div data-type-piece className="space-y-1.5">
          <label htmlFor={idType} className={CLASSE_LIBELLE}>
            Quelle attestation
          </label>
          <select
            id={idType}
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className={CLASSE_CHAMP}
          >
            {LISTE_PIECES.map((p) => (
              <option key={p} value={p}>
                {PIECES_ARTISAN[p]}
              </option>
            ))}
          </select>
          <p className="text-[0.9375rem] text-[var(--texte-secondaire)]">
            {PORTEE_PIECES[type]}
          </p>
        </div>

        <div data-dates-piece className="flex flex-wrap gap-3">
          <div className="min-w-[9rem] flex-1 space-y-1.5">
            <label htmlFor={idEmise} className={`${CLASSE_LIBELLE} ${dateExigee ? "inline-flex min-h-11 items-center gap-1" : ""}`}>
              Émise le{" "}
              <span className="font-normal text-[var(--texte-secondaire)]">(facultatif)</span>
            </label>
            <input
              id={idEmise}
              name="emise_le"
              type="date"
              max={aujourdhui}
              defaultValue={etat.valeurs?.emise_le}
              className={CLASSE_CHAMP}
            />
          </div>
          <div className="min-w-[9rem] flex-1 space-y-1.5">
            <div className="flex items-center gap-1">
              <label htmlFor={idExpire} className={CLASSE_LIBELLE}>
                Valable jusqu&apos;au{dateExigee ? "" : " (facultatif)"}
              </label>
              {dateExigee && (
                <InfoContextuelle libelle="Comment la date de validité est-elle utilisée ?">
                  Cette date sert à vérifier votre attestation au moment où une personne cherche un artisan.
                </InfoContextuelle>
              )}
            </div>
            <input
              id={idExpire}
              name="expire_le"
              type="date"
              min={aujourdhui}
              required={dateExigee}
              defaultValue={etat.valeurs?.expire_le}
              className={CLASSE_CHAMP}
            />
          </div>
        </div>

        <div data-fichier-piece className="space-y-1.5">
          <label htmlFor={idFichier} className={CLASSE_LIBELLE}>
            L&apos;attestation
          </label>
          {/* 25/09 (A6) : le champ maison, en français quel que soit le
              navigateur — un champ natif affichait « Choose File ». */}
          <ChampFichier
            depotDirect
            id={idFichier}
            name="fichier"
            accept="application/pdf,image/jpeg,image/png"
            required
            onChange={(e) => {
              // Une attestation photographiée passe de 8 Mo à quelques centaines
              // de ko : sur le réseau d'un chantier, c'est la différence entre
              // un envoi qui aboutit et un envoi qu'on abandonne.
              void compresserChampFichiers(e.currentTarget);
            }}
            className={`${CLASSE_CHAMP} min-h-13 py-2`}
          />
          <p className={CLASSE_AIDE}>
            PDF ou photo du document. Elle remplacera la précédente du même type.
          </p>
        </div>

        {etat.succes && <Succes>{etat.succes}</Succes>}
        {etat.erreur && <Erreur>{etat.erreur}</Erreur>}

        <div data-actions-piece><Envoyer /></div>
      </form>
    </Carte>
  );
}
