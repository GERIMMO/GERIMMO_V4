import { CoquilleAuth } from "@/components/coquille-auth";
import { codeDeLaRecherche } from "@/lib/parrainage";
import { FormulaireInscription } from "./formulaire-inscription";
import { metadonneesPubliques } from "@/lib/metadonnees-publiques";
import { MENTION_LANCEMENT } from "@/lib/lancement";
import { EncadreLancement } from "@/components/encadre-lancement";
import { MARQUE } from "@/lib/marque";
import { CAMPAGNE_PROMOTION, lireAttributionPromotion } from "@/lib/promotions/contenu";

export const revalidate = 3600;

export function generateMetadata() {
  return metadonneesPubliques({
    titre: `Ouvrir mon espace propriétaire — ${MARQUE.nom}`,
    description: `Créez votre compte ${MARQUE.nom} et gérez vos locations en direct : baux, quittances, incidents, états des lieux. ${MENTION_LANCEMENT}.`,
    chemin: "/inscription",
  });
}

// Auto-inscription du propriétaire bailleur en gestion directe (S9a) : la
// seule porte d'entrée publique — une agence, elle, est créée par le super
// admin après contrat. Même coquille que les trois autres portes.
//
// Depuis le 19/09, la porte accepte un code de parrainage : tapé, ou porté par
// le lien `/inscription?parrain=…` que le parrain a partagé (wiki : Parrainage).
//
// Mission Thira, phase 5 (07/12/2026) : le texte du dirigeant sur la période de lancement gratuite, mot pour mot, sous
// le titre et avant le formulaire — visible sans défiler, sur téléphone comme sur ordinateur. Ni prix, ni durée
// d'essai, ni date de fin sur cette page (lib/lancement.ts).
export default async function PageInscription(props: PageProps<"/inscription">) {
  const recherche = await props.searchParams;
  const codeParrain = codeDeLaRecherche(recherche);
  const attribution = recherche.utm_source === "facebook" && recherche.utm_medium === "organic_social" &&
    recherche.utm_campaign === CAMPAGNE_PROMOTION ? lireAttributionPromotion(recherche.utm_content) : null;
  return (
    <CoquilleAuth
      promesse="Vos locations, simplement."
      sousPromesse="L’essentiel de votre gestion locative, au même endroit."
      mention={MENTION_LANCEMENT}
      titre="Ouvrir mon espace propriétaire"
      largeur="420px"
    >
      <EncadreLancement />
      <FormulaireInscription codeParrain={codeParrain} promotion={attribution ? `${attribution.audience}_${attribution.id}` : undefined} />
    </CoquilleAuth>
  );
}
