import { AideInvitation } from "@/components/aide-invitation";
import Link from "next/link";
import { seDeconnecter } from "@/app/actions/auth";
import { estUuid } from "@/lib/identifiants";
import { VISIBLE_APRES_ACCEPTATION, nomInvitant, valableJusquAu, type InvitationRecue } from "@/lib/invitations-artisan";
import { chargerFicheArtisan } from "../../acces";
import { FormulaireCompteArtisan } from "../../inscription/formulaire-compte";
import { CLASSE_BOUTON_PRINCIPAL, CLASSE_BOUTON_SECONDAIRE, Carte, EnteteSousPage, Erreur, TitreSection } from "../../ui";
import styles from "../../portail-artisan.module.css";
import { ReponseInvitationArtisan } from "./reponse";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: "Invitation d’un propriétaire" };

/**
 * La page du lien reçu par e-mail : l'invitation d'un propriétaire direct (décision du dirigeant du 15/10/2026).
 *
 *  · SANS SESSION : l'artisan crée son compte (adresse pré-remplie par l'ancre du lien, dans son navigateur seulement)
 *    ou se connecte ; le lien de confirmation et la connexion le ramènent ici. La page ne lit RIEN en base et ne dit
 *    rien de l'invitation (ni qui invite, ni quelle adresse).
 *  · AVEC UNE SESSION dont l'adresse confirmée n'est pas celle de l'invitation : refus clair, sans rien révéler.
 *  · AVEC LA BONNE SESSION : sans fiche d'entreprise, il passe d'abord par l'inscription existante, qui le ramène ici ;
 *    avec une fiche (même validée), il ACCEPTE explicitement, ou refuse. Rien n'est jamais rattaché sans ce geste.
 */
export default async function PageInvitationArtisan(props: PageProps<"/artisan/invitation/[invitationId]">) {
  const { invitationId } = await props.params;
  const { supabase, user, fiche } = await chargerFicheArtisan();
  if (!estUuid(invitationId)) return <div className="space-y-6"><div><p className={styles.surtitre}>Espace artisan</p><EnteteSousPage rubrique="personnes" titre="Ce lien n’est pas valable" /></div><Carte><p className="text-base text-[var(--corps)]">Ouvrez le lien complet reçu par e-mail.</p><AideInvitation connecte={!!user}/></Carte></div>;
  if (!user) return <SansSession invitationId={invitationId} />;

  const { data, error } = await supabase.rpc("mon_invitation_artisan", { p_id: invitationId });
  const invitation = ((data ?? []) as InvitationRecue[])[0];
  // Le nom de l'organisation est un texte libre de l'invitant : jamais affiché brut (relecture du 15/10).
  const invitant = invitation ? nomInvitant(invitation.organisation) : null;
  const adresseDuCompte = user.email ?? "";

  return (
    <div className="space-y-6">
      <div>
        <p className={styles.surtitre}>Espace artisan</p>
        <EnteteSousPage
          rubrique="personnes"
          titre="Invitation à rejoindre un carnet d’artisans"
          mention={invitation ? <>Proposée par {invitant ?? `un propriétaire qui utilise ${MARQUE.nom}`}</> : undefined}
        />
      </div>

      {error ? (
        <Erreur>L’invitation n’a pas pu être chargée. Rechargez la page dans un instant.</Erreur>
      ) : !invitation ? (
        // Seconde relecture du 15/10 : un artisan dont l'entreprise est déjà inscrite sous l'adresse de ce compte ne
        // peut pas en ouvrir un second avec l'adresse invitée (son SIRET est déjà pris) ; la seule issue est une
        // invitation à la bonne adresse. Rien n'est dit de l'invitation (ni qui invite, ni quelle adresse).
        <Carte>
          <TitreSection>Cette invitation n’est pas accessible avec ce compte</TitreSection>
          <p className="break-words text-base text-[var(--corps)]">Vous êtes connecté avec {adresseDuCompte}.</p>
          {fiche ? (
            <>
              <p className="break-words text-base text-[var(--corps)]">Votre entreprise est déjà inscrite sur {MARQUE.nom} avec cette adresse.</p>
              <p className="break-words text-base text-[var(--corps)]">
                Pour la rattacher à ce carnet, demandez à la personne qui vous a invité de vous réinviter à l’adresse {adresseDuCompte}.
              </p>
            </>
          ) : (
            <>
              <p className="text-base text-[var(--corps)]">
                Une invitation ne s’ouvre qu’avec l’adresse e-mail qui l’a reçue, une fois cette adresse confirmée.
                Si c’est bien la vôtre, déconnectez-vous, puis ouvrez de nouveau le lien reçu par e-mail.
              </p>
              <p className="break-words text-base text-[var(--corps)]">
                Vous préférez utiliser ce compte ? Demandez à la personne qui vous a invité de vous réinviter à
                l’adresse {adresseDuCompte}.
              </p>
              <form data-saisie-libre action={seDeconnecter}>
                <button type="submit" className={CLASSE_BOUTON_SECONDAIRE}>Se déconnecter</button>
              </form>
            </>
          )}
          <AideInvitation connecte={!!user}/>
        </Carte>
      ) : invitation.etat === "en_attente" ? (
        <EnAttente invitation={invitation} invitant={invitant} />
      ) : invitation.etat === "acceptee" ? (
        <Carte ton="vert">
          <TitreSection>{invitant ? `Vous êtes dans le carnet d’artisans de ${invitant}` : "Vous êtes dans son carnet d’artisans"}</TitreSection>
          {fiche?.statut_plateforme === "valide" ? (
            <p className="text-base text-[var(--corps)]">
              Votre inscription est validée par {MARQUE.nom} : vous pouvez recevoir ses demandes pour les biens situés dans
              votre zone d’intervention. Vérifiez que vos codes postaux sont à jour.
            </p>
          ) : (
            <p className="text-base text-[var(--corps)]">
              Prochaine étape : déposez vos attestations de responsabilité civile professionnelle et de garantie
              décennale. {MARQUE.nom} vérifie ensuite votre inscription ; personne ne peut vous solliciter avant.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {fiche?.statut_plateforme === "valide" ? (
              <Link href="/artisan/entreprise" className={CLASSE_BOUTON_PRINCIPAL}>Vérifier ma zone d’intervention</Link>
            ) : (
              <Link href="/artisan/attestations" className={CLASSE_BOUTON_PRINCIPAL}>Déposer mes attestations</Link>
            )}
            <Link href="/artisan" className={CLASSE_BOUTON_SECONDAIRE}>Aller à mon espace</Link>
          </div>
        </Carte>
      ) : (
        <Carte>
          <TitreSection>
            {invitation.etat === "refusee"
              ? "Vous avez refusé cette invitation"
              : invitation.etat === "expiree"
                ? "Cette invitation a expiré"
                : "Cette invitation a été annulée"}
          </TitreSection>
          <p className="text-base text-[var(--corps)]">
            {invitation.etat === "refusee"
              ? "Rien n’a été partagé avec la personne qui vous a invité."
              : invitation.etat === "expiree"
                ? "Elle n’est plus valable. Si vous le souhaitez, demandez-en une nouvelle à la personne qui vous a invité."
                : "La personne qui l’avait envoyée l’a annulée. Elle n’est plus valable."}
          </p>
          <AideInvitation connecte={!!user}/>
          <Link href="/artisan" className={CLASSE_BOUTON_SECONDAIRE}>Aller à mon espace</Link>
        </Carte>
      )}
    </div>
  );
}

function EnAttente({ invitation, invitant }: { invitation: InvitationRecue; invitant: string | null }) {
  if (!invitation.a_une_fiche) {
    return (
      <>
        <Carte>
          <TitreSection>1. Inscrire votre entreprise</TitreSection>
          <p className="text-base text-[var(--corps)]">
            Avant d’accepter, inscrivez votre entreprise : SIRET, métiers, mobile et zone d’intervention. Vous
            reviendrez ensuite ici.
          </p>
          <Link href={`/artisan/inscription?invitation=${invitation.id}`} className={CLASSE_BOUTON_PRINCIPAL}>
            Inscrire mon entreprise
          </Link>
        </Carte>
        <Carte>
          <TitreSection>2. Accepter l’invitation</TitreSection>
          <p className="text-base text-[var(--corps)]">
            Valable jusqu’au {valableJusquAu(invitation.expire_le)} inclus. Vous pouvez aussi la refuser dès maintenant : rien
            ne sera partagé.
          </p>
          <ReponseInvitationArtisan invitationId={invitation.id} accepter={false} />
        </Carte>
      </>
    );
  }
  return (
    <Carte>
      <TitreSection>Votre réponse</TitreSection>
      <p className="text-base text-[var(--corps)]">
        En acceptant, vous entrez dans le carnet d’artisans de {invitant ?? "ce propriétaire"}. Il verra
        {" "}{VISIBLE_APRES_ACCEPTATION}.
      </p>
      <p className="text-base text-[var(--corps)]">
        Après validation de votre inscription par {MARQUE.nom}, il pourra demander des devis pour ses biens dans votre zone.
        Refuser garde ces informations privées.
      </p>
      <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">Valable jusqu’au {valableJusquAu(invitation.expire_le)} inclus.</p>
      <ReponseInvitationArtisan invitationId={invitation.id} accepter />
    </Carte>
  );
}

function SansSession({ invitationId }: { invitationId: string }) {
  return (
    <div className="space-y-6">
      <div>
        <p className={styles.surtitre}>Espace artisan</p>
        <EnteteSousPage
          rubrique="personnes"
          titre="Vérifier votre invitation artisan"
          mention="Connectez-vous avec l’adresse qui a reçu le message. Vous verrez alors qui vous invite et si le lien est encore valable."
        />
      </div>

      <Carte>
        <TitreSection>Ouvrir mon invitation</TitreSection>
        <Link href={`/connexion?suite=${encodeURIComponent(`/artisan/invitation/${invitationId}`)}`} className={CLASSE_BOUTON_PRINCIPAL}>Me connecter pour vérifier le lien</Link>
        <details className="rounded-[var(--rayon-champ)] border border-[var(--filet)] p-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-[var(--encre)]">Première visite ? Créer mon compte artisan</summary>
          <p className="my-3 text-sm">Utilisez l’adresse invitée. La confirmation de votre e-mail permettra de vérifier cette invitation ; aucun accès n’est accordé par la création du compte.</p>
          <FormulaireCompteArtisan invitationId={invitationId} />
        </details>
      </Carte>

      <p className="text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">
        Ensuite : votre entreprise (SIRET, métiers, zone d’intervention), puis votre réponse à l’invitation. {MARQUE.nom}{" "}
        valide votre inscription avant toute intervention.
      </p>
    </div>
  );
}
