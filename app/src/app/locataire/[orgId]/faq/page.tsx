import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { lireIdentiteContact } from "../identite-contact";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";
import { CONDITION_PREAVIS_REDUIT, DELAI_RESTITUTION_DEPOT } from "@/lib/rappels-droit-locataire";
import { ModesNotificationConge } from "@/components/modes-notification-conge";
import { MotifsPreavisReduit } from "@/components/motifs-preavis-reduit";

export const metadata = { title: "Questions fréquentes" };

// Les rubriques citées dans les réponses se cliquent (24/09) : le locataire
// devait retrouver l'entrée dans le menu. Lien souligné, à la taille du
// texte — .lien-discret (12 px, cible tactile en bloc) est fait pour un lien
// seul sur sa ligne, pas au milieu d'une phrase. Plus de guillemets autour
// des noms de rubrique : le lien suffit à les distinguer.
const LIEN_DANS_LE_TEXTE =
  "whitespace-nowrap font-medium text-[var(--bleu)] underline underline-offset-2";

// FAQ locataire (maquette v10) : les réponses aux questions qui reviennent,
// dans les mots du locataire — chacune vérifiée contre ce que fait vraiment
// l'application. Lot 47 : `qui` nomme l'interlocuteur du locataire, « votre gestionnaire » dans un espace d'agence,
// « votre bailleur » chez un propriétaire.
function questions(orgId: string, qui: InterlocuteurLocataire): { question: string; reponse: ReactNode }[] {
  const rubrique = (chemin: string, nom: string) => (
    <Link href={`/locataire/${orgId}/${chemin}`} className={LIEN_DANS_LE_TEXTE}>
      {nom}
    </Link>
  );
  return [
    {
      question: "Quand vais-je recevoir ma quittance ?",
      reponse: (
        <>
          Dès que votre virement est encaissé par votre {qui} : la quittance
          est établie automatiquement et disponible dans {rubrique("loyers", "Mes paiements")} et{" "}
          {rubrique("documents", "Mes documents")}. En principe, rien à demander. Si le document reste marqué
          « en préparation », votre {qui} doit encore compléter des informations obligatoires : vous pouvez le lui
          demander depuis {rubrique("contact", `Mon ${qui}`)}. Un paiement partiel
          donne un simple reçu, transformé en quittance quand le mois est soldé.
        </>
      ),
    },
    {
      // E132 (relevé du 26/11) : « jamais de surprise sur la facture » promettait ce que l'application ne tient pas.
      // Ce qu'elle garantit est écrit juste avant : la décision sur qui paie précède l'artisan (aucune affectation sans
      // imputation, actions/incidents.ts). Rien n'y borne le montant de la facture.
      question: "Qui paie les réparations ?",
      reponse: (
        <>
          Avant toute intervention, votre {qui} examine votre demande et vous
          dit qui paie : le propriétaire, ou vous-même s&apos;il s&apos;agit d&apos;une
          petite réparation ou de l&apos;entretien courant du logement (par exemple un
          joint, une ampoule, un siphon à déboucher). Vous suivez chaque étape dans{" "}
          {rubrique("demandes", "Mes demandes")}.
        </>
      ),
    },
    {
      question: "Comment récupérer mon dépôt de garantie ?",
      // Audit « droit visible » du 01/12/2026 (défaut 3) : « sous 1 mois après un état des lieux de sortie conforme »
      // faisait partir le délai de l'état des lieux ; il court à compter de la remise des clés (art. 22), l'état des
      // lieux n'en fixe que la durée. Formulation commune : lib/rappels-droit-locataire.
      reponse: `Il vous est restitué ${DELAI_RESTITUTION_DEPOT}. Toute retenue doit être justifiée, pièces à l'appui. L'usure normale du logement ne peut pas vous être facturée.`,
    },
    {
      question: "Comment donner mon congé ?",
      reponse: (
        <>
          {/* Audit Codex du 02/12/2026 (LA-01) : « Par lettre recommandée … c'est elle qui fait courir le préavis »
              présentait la lettre recommandée comme le seul moyen. L'article 15 I (et 25-8 en meublé) en prévoit trois,
              chacun avec son point de départ : lib/rappels-droit-locataire, formulation commune avec la carte du congé.
              L'annonce faite dans l'espace n'est qu'une information. */}
          Votre congé se donne à votre {qui} de l&apos;une de ces trois façons :
          <ModesNotificationConge className="my-1.5" />
          L&apos;annonce de votre départ depuis {rubrique("logement", "Mon logement")} prévient votre {qui}, mais elle
          ne remplace pas le congé : à sa réception, votre {qui} confirme votre date de fin de bail.
          {/* Audit « droit visible » du 01/12/2026 (défaut 4) : la liste d'avant était partielle (ni premier emploi,
              ni nouvel emploi après une perte d'emploi, ni logement social). Les six cas de l'article 15 I et sa
              condition, communs à « Mon logement » et à la carte du congé. */}
          {" "}Préavis : 1 mois pour un logement meublé. Pour un logement loué vide, 3 mois, ramené à 1 mois dans les
          cas suivants :
          <MotifsPreavisReduit className="my-1.5" />
          {CONDITION_PREAVIS_REDUIT}
        </>
      ),
    },
    {
      question: "Mon assurance habitation est-elle obligatoire ?",
      reponse: (
        <>
          Oui, pendant toute la durée du bail. Déposez votre attestation chaque
          année dans {rubrique("documents#assurance", "Mes documents")} — une photo
          lisible suffit. Votre espace vous signale quand elle approche de
          l&apos;expiration.
        </>
      ),
    },
    {
      question: "Ma provision de charges, ça couvre quoi ?",
      reponse: (
        <>
          Les charges récupérables : eau, entretien des parties communes, une partie
          des taxes… Une fois par an, elle est comparée aux dépenses réelles : trop
          versé, on vous rembourse ; pas assez, un complément vous est demandé — le
          décompte détaillé arrive dans {rubrique("documents", "Mes documents")}.
          {/* Audit Codex du 02/12/2026 (LA-02) : « Au forfait (meublé), rien ne bouge : le forfait est définitif »
              effaçait la révision annuelle. Loi du 6 juillet 1989, art. 25-10 (meublé) et 8-1 V (colocation), lus sur
              Légifrance le 03/12/2026 : pas de « complément ou […] régularisation ultérieure », mais révision possible
              « chaque année aux mêmes conditions que le loyer principal » ; contrat type (recueil v6, note 10) : si les
              parties en sont convenues. La base n'ouvre le forfait qu'au meublé et à la colocation. */}{" "}
          Au forfait (possible en meublé ou en colocation), il n&apos;y a pas de régularisation sur les dépenses
          réelles : ni remboursement, ni complément. Son montant peut toutefois être révisé chaque année, aux mêmes
          conditions que le loyer, si votre bail le prévoit.
        </>
      ),
    },
  ];
}

export default async function PageFaqLocataire(props: PageProps<"/locataire/[orgId]/faq">) {
  const { orgId } = await props.params;
  const qui = interlocuteurDeLIdentite(await lireIdentiteContact(orgId));
  const liste = questions(orgId, qui);
  return (
    <div className="space-y-4">
      <div className="entete-page">
        <TitreEcran rubrique="aide">Questions fréquentes</TitreEcran>
        {/* Plus de « 6 réponses » en capitales (25/09, D26) : le chiffre
            n'apprenait rien, la liste est sous les yeux. */}
      </div>
      {/* Deux colonnes au-delà de 1024 px (24/09) : en une seule, bridée à
          68 caractères, la carte laissait ses deux cinquièmes droits vides
          sur toute sa hauteur. La colonne borne déjà la ligne. */}
      <div className="loc-carte">
        <ul className="grid gap-x-10 lg:grid-cols-2">
          {liste.map(({ question, reponse }) => (
            <li
              key={question}
              className="border-b border-border py-3.5 first:pt-0 lg:[&:nth-child(2)]:pt-0"
            >
              <details>
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-[var(--encre)]">{question}</summary>
                {/* Une division, plus un paragraphe : la réponse sur le congé contient une liste (01/12/2026). */}
                <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{reponse}</div>
              </details>
            </li>
          ))}
        </ul>
        {/* La seule action de la page, dans la carte et à la taille du texte
            (24/09) : c'était une note grise de 12 px sous le pied de carte. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4">
          <p className="text-sm text-muted-foreground">Une question sans réponse ici ?</p>
          <Link
            href={`/locataire/${orgId}/contact`}
            className={`pointer-coarse:min-h-11 ${buttonVariants({ variant: "outline", size: "sm" })}`}
          >
            Écrire à mon {qui}
          </Link>
        </div>
      </div>
    </div>
  );
}
