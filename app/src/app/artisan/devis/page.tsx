import { chargerInterventions } from "@/socle/interventions/espace";
import { chargerFicheArtisan, chargerSollicitations, verifierAccesArtisan } from "../acces";
import { CarteSollicitation } from "../carte-sollicitation";
import { demandeAChiffrer } from "../libelles";
import { EnteteSousPage, Erreur, Succes, TitreSection, Vide } from "../ui";

// Un seul nom pour cet écran : « Demandes de devis », comme son titre (24/09).
export const metadata = { title: "Demandes de devis" };

// Une demande close n'est pas forcément une demande à laquelle il a répondu :
// une expirée ou une annulée ne rejoint pas ses devis (tour du 24/09).
// D18 (livraison 1) : un devis refusé par le client est un devis envoyé, avec sa réponse.
const STATUTS_DEVIS_ENVOYE = ["devis_depose", "retenue", "non_retenue", "refusee"];
const STATUTS_SANS_SUITE = ["declinee", "expiree", "annulee"];

/**
 * La boîte de réception des demandes de devis (9.2), TOUTES AGENCES CONFONDUES.
 *
 * Comme l'agenda, elle ne prend aucune organisation en paramètre : une agence
 * ne peut pas demander « les sollicitations que j'ai envoyées à cet artisan »
 * par cette porte, et l'artisan ne peut pas demander celles d'un confrère.
 *
 * Il ne voit jamais le devis de l'autre artisan sollicité sur le même incident
 * — la mise en concurrence est réelle (deux au maximum en parallèle, RM-9.1.1),
 * et elle ne serait plus une concurrence s'il pouvait lire le prix d'en face.
 */
export default async function PageDevisArtisan(props: PageProps<"/artisan/devis">) {
  await verifierAccesArtisan();
  const { envoye } = await props.searchParams;
  const [{ fiche }, sollicitations] = await Promise.all([
    chargerFicheArtisan(),
    chargerSollicitations(),
  ]);

  // D18 (livraison 2) : une demande en révision attend de nouveau un devis — elle revient en tête, avec son échéance.
  const aChiffrer = sollicitations.lignes.filter((l) => demandeAChiffrer(l.statut));
  const envoyes = sollicitations.lignes.filter((l) => STATUTS_DEVIS_ENVOYE.includes(l.statut));
  const sansSuite = sollicitations.lignes.filter((l) => STATUTS_SANS_SUITE.includes(l.statut));

  return (
    <div className="space-y-6">
      <EnteteSousPage rubrique="devis" titre="Demandes de devis" mention="Tous vos clients" />
      {await chargerInterventions({ role: "artisan" })}

      {envoye && <Succes>Devis envoyé. Votre interlocuteur l’examine et vous répond.</Succes>}

      {/* Lecture en échec : le bandeau d'erreur reste seul. Un « À chiffrer (0) »
          dessous contredisait ce qu'il demande de ne pas conclure (24/09). */}
      {sollicitations.erreur ? (
        <Erreur>
          Vos demandes n’ont pas pu être lues à l’instant. Rechargez dans un
          instant plutôt que de conclure qu’il n’y en a pas.
        </Erreur>
      ) : (
        <>
          <section>
            <TitreSection>À chiffrer ({aChiffrer.length})</TitreSection>
            {aChiffrer.length === 0 ? (
              <Vide>
                Aucune demande en attente.
                {fiche?.statut_plateforme === "en_attente"
                  ? " Votre inscription est encore en cours de validation : vous ne pouvez pas encore recevoir de nouvelle demande."
                  : ""}
              </Vide>
            ) : (
              <div className="artisan-liste">
                {aChiffrer.map((l) => (
                  <CarteSollicitation key={l.sollicitation_id} ligne={l} />
                ))}
              </div>
            )}
          </section>

          {envoyes.length > 0 && (
            <section>
              <TitreSection>Devis envoyés ({envoyes.length})</TitreSection>
              <div className="artisan-liste">
                {envoyes.map((l) => (
                  <CarteSollicitation key={l.sollicitation_id} ligne={l} />
                ))}
              </div>
            </section>
          )}

          {sansSuite.length > 0 && (
            <section>
              <TitreSection>Sans suite ({sansSuite.length})</TitreSection>
              <div className="artisan-liste">
                {sansSuite.map((l) => (
                  <CarteSollicitation key={l.sollicitation_id} ligne={l} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
