import Link from "next/link";
import { TitreEcran, type RubriqueEcran } from "@/components/titre-ecran";
import { EchecLecture } from "./documents/echec-lecture";

/**
 * L'écran d'un agent dont le portefeuille n'a pas pu être lu.
 *
 * Audit des pages et rôles du 02/12/2026 (PA-ERREUR-04). Quand `lots_de_mon_portefeuille` échoue, `lotsDuPortefeuille`
 * rend un `PortefeuilleIndisponible` : un ensemble VIDE, pour que le refus reste fermé (l'inverse montrerait à l'agent les
 * lots de ses collègues). Parc, Loyers, Statistiques et Comptabilité le prenaient pour un portefeuille réellement vide :
 * « aucun lot confié », 0 € appelé, 0 incident, montants à zéro. Une page de l'agent qui reçoit cette panne s'arrête donc
 * AVANT toute lecture et tout agrégat, et rend cet écran : le titre de la page, ce qui n'a pas pu être lu, et une reprise.
 * Aucun chiffre n'y figure — un zéro calculé sur un périmètre inconnu serait une fausse information.
 */
export function EcranPortefeuilleIndisponible({
  rubrique,
  titre,
  reessayer,
}: {
  rubrique: RubriqueEcran;
  titre: string;
  /** L'adresse de la page elle-même : la relire, c'est relire le portefeuille. */
  reessayer: string;
}) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 p-4 sm:p-7">
      <div className="entete-page">
        <TitreEcran rubrique={rubrique}>{titre}</TitreEcran>
      </div>
      <EchecLecture quoi={["votre portefeuille"]} />
      <p className="text-sm">
        Les lots qui vous sont confiés n’ont pas pu être chargés : aucun lot, montant ni compteur n’est affiché tant
        qu’ils ne le sont pas.{" "}
        <Link href={reessayer} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Réessayer
        </Link>
      </p>
    </main>
  );
}
