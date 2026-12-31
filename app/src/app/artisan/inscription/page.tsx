import { redirect } from "next/navigation";
import { chargerFicheArtisan } from "../acces";
import { Carte, EnteteSousPage, TitreSection } from "../ui";
import styles from "../portail-artisan.module.css";
import { adresseDuBanc } from "@/socle/interventions/banc";
import { FormulaireInscription } from "./formulaire-inscription";
import { FormulaireCompteArtisan } from "./formulaire-compte";
import { estUuid } from "@/lib/identifiants";
import { cheminInvitationArtisan } from "@/lib/invitations-artisan";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: "Inscrire mon entreprise" };

/**
 * La porte d'entrée de l'artisan qui n'a pas encore de fiche.
 *
 * Elle appelle `chargerFicheArtisan` et NON `verifierAccesArtisan` : cette
 * dernière redirige justement ici quand la fiche manque, et la garde
 * s'appellerait elle-même en boucle.
 *
 * Deux chemins mènent ici, et le même écran les sert :
 *  · l'artisan qui s'inscrit de lui-même (pivot du 2026-09-04) ;
 *  · celui qu'une agence a créé puis invité : en saisissant son SIRET, il
 *    RÉCLAME la fiche existante au lieu d'en créer une seconde — à condition
 *    d'être connecté avec l'adresse que l'agence a enregistrée (audit du
 *    27/09 : le SIRET seul, public, ne prouve rien).
 *
 * SANS COMPTE (audit du 27/09) : la page était derrière la session, et le
 * lien « Inscrire mon entreprise » de /connexion ramenait sur /connexion.
 * Elle est désormais publique (proxy) et commence par créer le compte ;
 * la fiche se remplit ensuite, ici même.
 */
export default async function PageInscriptionArtisan(props: PageProps<"/artisan/inscription">) {
  // Décision du 15/10/2026 : venu d'une invitation (?invitation=…), l'artisan y revient une fois son entreprise
  // inscrite, pour l'accepter. Seul un identifiant bien formé est suivi.
  const { invitation: brut } = (await props.searchParams) as { invitation?: string | string[] };
  const invitationId = estUuid(brut) ? brut : undefined;
  const { user, fiche } = await chargerFicheArtisan();
  if (!user) return <PremiereMarche invitationId={invitationId} />;
  if (fiche) redirect(invitationId ? cheminInvitationArtisan(invitationId) : "/artisan");
  const essaiReseau = Boolean(adresseDuBanc());

  return (
    <div className="space-y-6">
      {/* Même en-tête que les écrans de l'espace : plus d'aplat bleu nuit pour un titre (Design System « Maison »). */}
      <div>
        <p className={styles.surtitre}>Espace artisan</p>
        <EnteteSousPage
          rubrique="entreprise"
          titre="Inscrire mon entreprise"
          mention="Une seule inscription vous ouvre les demandes qui vous sont confiées sur la plateforme, selon votre métier et votre zone."
        />
      </div>

      <Carte>
        <TitreSection>Ce qui vient ensuite</TitreSection>
        <ol className="space-y-2 text-[length:var(--pas-corps)] text-[var(--corps)]">
          <li>
            <b className="font-medium">1.</b> Déposez votre extrait Kbis, votre attestation
            de vigilance URSSAF et vos assurances décennale et responsabilité civile professionnelle.
          </li>
          <li>
            <b className="font-medium">2.</b> {MARQUE.nom} vérifie votre SIRET et
            valide votre inscription. Personne ne peut vous solliciter
            avant.
          </li>
          <li>
            <b className="font-medium">3.</b>{" "}
            {essaiReseau ? "Dans cet essai, vous seul pouvez accepter de figurer dans le réseau."
              : <>Vous décidez seul de votre visibilité : privée par défaut, publique si vous le voulez. Public,
                vous êtes proposé par le réseau {MARQUE.nom} aux propriétaires dont le
                bien est dans votre zone, pour vos métiers.</>}
          </li>
        </ol>
      </Carte>

      <FormulaireInscription invitationId={invitationId} essaiReseau={essaiReseau} />

      <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
        Sans document déposé dans les six mois, votre inscription est supprimée.
      </p>
    </div>
  );
}

function PremiereMarche({ invitationId }: { invitationId?: string }) {
  return (
    <div className="space-y-6">
      <div>
        <p className={styles.surtitre}>Espace artisan</p>
        <EnteteSousPage
          rubrique="entreprise"
          titre="Inscrire mon entreprise"
          mention="Une seule inscription vous ouvre les demandes qui vous sont confiées sur la plateforme, selon votre métier et votre zone. Commencez par votre compte ; votre entreprise vient juste après."
        />
      </div>

      <Carte>
        <TitreSection>1. Votre compte</TitreSection>
        <FormulaireCompteArtisan invitationId={invitationId} />
      </Carte>

      <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
        Ensuite : votre SIRET, vos métiers et votre mobile, puis vos
        attestations. {MARQUE.nom} valide votre inscription avant que l’on
        puisse vous solliciter.
      </p>
    </div>
  );
}
