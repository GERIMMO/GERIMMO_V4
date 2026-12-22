import { chargerInterventions } from "@/socle/interventions/espace";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { noteSignalementFerme, situationLocataire } from "../types";
import { lireIdentiteContact } from "../identite-contact";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import { verifierAccesEspaceLocataire } from "@/lib/espace";
import { ReflexesUrgence } from "../reflexes-urgence";
import { FormulaireIncidentLocataire } from "./formulaire-incident-locataire";

// Un seul nom pour la page (24/09) : le bouton qui y mène dit « Signaler un
// problème », le titre et l'onglet disaient « Nouveau signalement ».
export const metadata = { title: "Signaler un problème" };

// Déclaration d'incident par le locataire (module 7 + module 19) : deux
// colonnes façon maquette pLocDeclarer — le formulaire à gauche, l'encart
// adaptatif « Qui paiera la réparation » à droite (les deux cartes vivent dans
// FormulaireIncidentLocataire, l'encart suivant la catégorie choisie).
export default async function PageSignalerIncident(
  props: PageProps<"/locataire/[orgId]/incident">
) {
  const { orgId } = await props.params;
  const { supabase, adhesionActive, user } = await verifierAccesEspaceLocataire(orgId);
  // Lot 47 : « votre gestionnaire » seulement dans un espace d'agence ; chez un propriétaire, « votre bailleur ».
  const qui = interlocuteurDeLIdentite(await lireIdentiteContact(orgId));

  const [{ data: baux, error: erreurBail }, { data: depart, error: erreurDepart }] = await Promise.all([
    supabase.rpc("mon_bail_locataire", { p_org: orgId }),
    supabase.rpc("mon_depart_individuel_locataire", { p_org: orgId }),
  ]);
  // Audit du 01/12/2026 : même lecture que l'accueil et « Mes demandes » ; une personne partie lisait « Contactez votre
  // gestionnaire pour vérifier votre dossier », comme si son bail restait à activer.
  const situation = situationLocataire({
    adhesionActive, baux: baux as { etat: string }[] | null, erreurBaux: erreurBail, depart, erreurDepart,
  });
  const bailActif = !erreurBail && situation.peutSignaler;
  const assistant = bailActif ? await chargerInterventions({ role: "locataire", organisationId: orgId }) : null;
  const logementQuitte = !bailActif && situation.historique;
  // Bail en préparation (recette 03/10) : dire ce qui manque, pas seulement
  // « contactez votre gestionnaire ».
  const bailEnPreparation = !bailActif && ((baux ?? []) as { etat: string }[]).some((b) => b.etat === "brouillon");
  // Depuis la revue du 11/09 l'entrée de menu « Signaler un problème » mène
  // ici et non plus à la liste : le suivi doit rester à un clic, avec son
  // compte — sinon le raccourci ferait perdre l'accès à ce qu'on a déclaré.
  const { data: incidentsBruts } = await supabase.rpc("mes_incidents_locataire", {
    p_org: orgId,
  });
  const enCours = ((incidentsBruts ?? []) as { etat: string }[]).filter(
    (i) => i.etat !== "clos"
  ).length;

  return (
    <div className="space-y-4">
      {/* L'en-tête standard de l'espace (24/09) : titre, et le suivi à
          droite. Plus de fil d'Ariane — aucune autre page n'en a, le menu
          dit où l'on est. « Prévenu immédiatement » n'est plus dit qu'une
          fois, dans la carte d'urgence. */}
      <div className="entete-page">
        <TitreEcran rubrique="incidents">Signaler un problème</TitreEcran>
        <div className="flex flex-wrap gap-x-4">
          {/* Audit visuel de Codex du 15/12/2026 : à 320 px, les consignes d'urgence remplissaient le premier écran ; le
              locataire qui les connaît va droit au formulaire, au doigt comme au clavier (sans passer par les numéros). */}
          {bailActif && <a href="#votre-signalement" className="lien-discret inline-flex min-h-11 items-center">
            Commencer le signalement{"\u00a0"}↓
          </a>}
          <Link href={`/locataire/${orgId}/demandes`} className="lien-discret inline-flex min-h-11 items-center">
            Suivre mes demandes{enCours > 0 ? ` (${enCours} en cours)` : ""}{"\u00a0"}→
          </Link>
        </div>
      </div>

      <ReflexesUrgence surFormulaire={bailActif} interlocuteur={qui} />
      {bailActif ? (
        assistant ? <div id="votre-signalement">{assistant}</div> :
          <FormulaireIncidentLocataire compteId={user.id} orgId={orgId} interlocuteur={qui} />
      ) : (
        <div className="loc-carte">
          <p className="text-sm text-muted-foreground">
            {logementQuitte
              ? `${situation.departIndividuel ? "Vous avez quitté ce logement" : "Votre bail est terminé"} : vous ne pouvez plus y signaler de problème. Pour toute question sur ce logement, contactez votre ${qui}.`
              : erreurBail
              ? `Votre bail ne peut pas être vérifié pour le moment. Réessayez ou contactez votre ${qui}.`
              : bailEnPreparation
                ? `La déclaration nécessite un bail actif. ${noteSignalementFerme(qui)}`
                : `La déclaration nécessite un bail actif. Contactez votre ${qui} pour vérifier votre dossier.`}{" "}
            Vos anciens signalements restent consultables dans{" "}
            <Link href={`/locataire/${orgId}/demandes`} className="lien-discret">
              Mes demandes
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}
