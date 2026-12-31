import { lireIdentiteContact } from "./identite-contact";
import { LienContenu } from "@/components/lien-contenu";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { verifierAccesEspaceLocataire } from "@/lib/espace";
import { MarqueEnTeteLocataire } from "./marque-en-tete";
import { styleMarque } from "@/lib/marque-organisation";
import { SidebarLocataire } from "@/components/nav-locataire";
import { MenuCompte } from "@/components/menu-compte";
import { PastilleCompte } from "@/components/pastille-compte";
import { nomComplet } from "@/lib/roles-personnes";
import { etatAssuranceLocataire } from "@/lib/assurance-locataire";
import { aEchoue, LectureImpossible } from "./panne-lecture";
import { DemandesPieces, type DemandePiece } from "./documents/depot-piece";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import { BOUTON_URGENCE } from "./pastille-locataire";
import { signalementOuvert, situationLocataire } from "./types";
import { FournisseurEtatIA } from "@/components/etat-ia";
import { etatIA } from "@/lib/etat-ia";
import { iaUtilisateursPermise } from "@/lib/services-payants-serveur";
import { lireEchangesNonLus } from "@/lib/echanges-intervention";

// L'apparence de l'organisation, lue une fois par requête : la marque de la
// barre latérale ET le titre de l'onglet en ont besoin.
const lireApparence = cache(async function lireApparence(orgId: string) {
  const { supabase } = await verifierAccesEspaceLocataire(orgId);
  const { data } = await supabase
    .from("organisations_portail")
    .select("logo_url, couleur_primaire, couleur_secondaire, nom_portail")
    .eq("id", orgId)
    .maybeSingle();
  return data;
});

// L'onglet parle au nom de l'agence (24/09) : tous les titres finissaient par
// « — Gerimmo » dans un espace à son nom, son logo et ses couleurs. Chaque
// page ne donne plus que son nom court ; l'accueil, qui partage le segment du
// layout (le modèle ne s'y applique pas), prend le titre par défaut.
export async function generateMetadata({
  params,
}: Pick<LayoutProps<"/locataire/[orgId]">, "params">): Promise<Metadata> {
  const { orgId } = await params;
  const identite = await lireIdentiteContact(orgId);
  const apparence = await lireApparence(orgId);
  const nom = identite.agence ? apparence?.nom_portail?.trim() || identite.nom || "Mon espace locataire" : identite.nom || "Mon espace locataire";
  return { title: { template: `%s — ${nom}`, default: `Mon espace — ${nom}` } };
}

// Espace locataire — montée en gamme (maquette v10 du 05/09) : navigation
// latérale encre (le locataire est chez lui), fil de pages sur fond crème,
// cartes adoucies. Les badges du menu disent ce qui l'attend : une assurance
// à déposer ou expirée, des signalements en cours.
export default async function LayoutLocataire({
  children,
  params,
}: LayoutProps<"/locataire/[orgId]">) {
  const { orgId } = await params;
  const { supabase, user, personne, adhesionActive } = await verifierAccesEspaceLocataire(orgId);
  // Interrupteur IA (22/11/2026) : lu une fois ici, offert aux composants de l'espace.
  // Mission Thira, phase 2 : les aides par IA des espaces sont un service payant, fermé tant que le superviseur ne l'ouvre pas.
  const etatDeLIA = await etatIA(supabase, process.env, { iaUtilisateurs: await iaUtilisateursPermise(supabase) });
  const apparence = await lireApparence(orgId);
  const identite = await lireIdentiteContact(orgId);

  const [
    { data: pieces, error: ePieces },
    { data: incidents, error: eIncidents },
    { data: nonLus, error: eNonLus },
    { data: demandes, error: eDemandes },
    { data: baux, error: eBaux },
    { data: depart, error: eDepart },
    echangesNonLus,
  ] =
    await Promise.all([
      supabase.rpc("mes_pieces_locataire", { p_org: orgId }),
      supabase.rpc("mes_incidents_locataire", { p_org: orgId }),
      supabase.rpc("messages_non_lus_locataire", { p_org: orgId }),
      supabase.rpc("mes_pieces_demandees", { p_org: orgId }),
      supabase.rpc("mon_bail_locataire", { p_org: orgId }),
      supabase.rpc("mon_depart_individuel_locataire", { p_org: orgId }),
      // Audit palier 1 (P1-05) : les discussions d'intervention qui portent un message qu'il n'a pas lu.
      lireEchangesNonLus(supabase, orgId),
    ]);
  const attestations = ((pieces ?? []) as {
    type: string;
    depose_le: string;
    expire_le: string | null;
    verifie_le: string | null;
  }[])
    .filter((p) => p.type === "attestation_assurance")
    .sort((a, b) => b.depose_le.localeCompare(a.depose_le));
  const derniere = attestations[0];
  // L'assurance n'est réclamée qu'à un locataire en place : sans bail actif,
  // le badge ne réclame rien (audit 06/09 — badge figé à 1 pour un sortant).
  const bailActif = ((baux ?? []) as unknown[]).length > 0;
  const situation = situationLocataire({ adhesionActive, baux, erreurBaux: eBaux, depart, erreurDepart: eDepart });
  const attenteSansHistorique = situation.enAttente && !situation.historique;
  // Une réinvitation rouvre le dossier de préparation sans masquer le bail précédent.
  const archive = attenteSansHistorique
    ? await supabase.rpc("mon_bail_historique_consultable", { p_org: orgId })
    : null;
  const attenteActivation = attenteSansHistorique && archive?.data !== true;
  const qui = interlocuteurDeLIdentite(identite);
  // Le badge se déclenche à J-30, pas à l'expiration : c'est le seuil que
  // RM-0b.5.1 rend dû AU LOCATAIRE, et celui que l'accueil et la page
  // Documents affichent désormais (revue 11/09 — le menu restait muet
  // pendant que « Ce qui vous attend » réclamait le renouvellement).
  const etatAssurance = etatAssuranceLocataire(derniere);
  const assuranceOk = !bailActif || (etatAssurance.nonExpiree && !etatAssurance.aRenouveler);
  const gestesOuverts = adhesionActive && !eDepart && depart !== true;
  const demandesEnCours = ((incidents ?? []) as { etat: string }[]).filter(
    (i) => i.etat !== "clos"
  ).length;
  // Une lecture tombée éteint silencieusement un badge : le locataire ne voit
  // plus la pièce qu'on lui réclame et croit être en règle. On ne peut pas
  // corriger le compte, on peut dire qu'il n'est pas fiable (relevé 11/09).
  const comptesIncertains = aEchoue(
    ePieces,
    eIncidents,
    eNonLus,
    eDemandes,
    eBaux,
    eDepart,
    // (aEchoue attend une erreur ou rien : « false » y passerait pour une panne.)
    echangesNonLus.erreur ? true : null
  );

  // Lot 61 (E137) : nom puis prénom, comme le nom affiché à côté (« Dupont Alice » → « DA », pas « AD »).
  const initiales = personne
    ? `${(personne.nom?.[0] ?? "").toUpperCase()}${(personne.prenom?.[0] ?? "").toUpperCase()}`
    : "◇";

  return (
    <div className="loc-app theme-thira experience-unifiee" style={styleMarque(apparence)}>
      <LienContenu />
      <aside className="loc-late">
        <div className="loc-logo min-w-0">
          <Link href={`/locataire/${orgId}`} className="block min-w-0 max-w-full overflow-hidden">
            {/* Règle du 01/12/2026 : logo de l'agence s'il s'affiche, sinon logo Gerimmo ; jamais un nom en texte ici. */}
            <MarqueEnTeteLocataire agence={identite.agence} logoUrl={apparence?.logo_url} nomAgence={apparence?.nom_portail?.trim() || identite.nom} /><span className="sr-only"> — Accueil de mon espace</span>
          </Link>
          <span className="loc-logo-texte eyebrow">
            Espace locataire
          </span>
        </div>
        {!attenteActivation && <SidebarLocataire
          orgId={orgId}
          libelleContact={identite.titre}
          badgeDocuments={
            gestesOuverts ? (assuranceOk ? 0 : 1) + ((demandes ?? []) as unknown[]).length : 0
          }
          // Audit palier 1 (P1-05) : une discussion d'intervention à lire s'ajoute aux demandes en cours.
          badgeDemandes={demandesEnCours + echangesNonLus.lignes.length}
          badgeMessages={Number(nonLus ?? 0)}
        />}
        <div className="coquille-pied loc-pied"><PastilleCompte initiales={initiales} href="/compte" /></div>
      </aside>
      <div className="min-w-0">
        <header className="loc-haut">
          {/* Audit du 10/12 (ESP-17) : même règle que « Signaler un problème » (situationLocataire) — pas de bouton
              rouge avant l'entrée dans les lieux. Une lecture du bail en échec le laisse affiché : une urgence ne doit
              pas dépendre d'une lecture ratée. */}
          {adhesionActive && depart !== true && (Boolean(eBaux) || signalementOuvert(baux as { etat: string }[] | null)) && <Link href={`/locataire/${orgId}/incident#consignes-urgence`} className={BOUTON_URGENCE}>Urgence</Link>}
          <MenuCompte
            initiales={initiales}
            // Plus de « Locataire » sous le nom (25/09, D39) : la barre
            // latérale dit déjà « Espace locataire ».
            titre={personne ? nomComplet(personne) : "Mon compte"}
            liens={[
              { href: "/compte", libelle: "Sécurité du compte" },
              // Audit du 27/09 : les droits RGPD étaient introuvables depuis
              // l'espace ; la carte du compte dit à qui les demander.
              { href: "/compte#donnees-personnelles", libelle: "Mes données personnelles" },
              { href: "/espaces", libelle: "Mes espaces" },
            ]}
            compteId={user.id}
          />
        </header>
        {!attenteActivation && comptesIncertains && (
          <p
            role="alert"
            className="border-b border-border bg-[var(--destructive-soft)] px-4 py-1.5 text-center text-xs text-destructive-soft-foreground"
          >
            Connexion instable : les compteurs du menu peuvent être incomplets.
            Rechargez la page dans un instant.
          </p>
        )}
        {!adhesionActive && (
          <p className="border-b border-border bg-[var(--or-clair)]/30 px-4 py-1.5 text-center text-xs text-muted-foreground">
            Votre bail est terminé — cet espace reste consultable : quittances,
            documents et suivi de votre dépôt de garantie.
          </p>
        )}
        {/* Plus de marge basse réservée au rond flottant (25/09, D40) : l'aide
            vit dans la barre latérale, le rond n'existe plus chez le locataire. */}
        <main id="contenu-espace" tabIndex={-1} className="loc-corps mx-auto">
          {attenteActivation ? (
            <div className="space-y-4">
              <section className="loc-carte texte-lisible">
                <h1>Votre bail n’est pas encore actif</h1>
                <p className="mt-2 text-muted-foreground">Votre dossier est en préparation avec votre {qui}.</p>
                <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm">
                  <li><b>Vérification du dossier.</b> Déposez ci-dessous les pièces qui vous sont demandées.</li>
                  <li><b>Signature du bail.</b> Suivez les instructions de votre {qui} pour le signer.</li>
                  <li><b>Activation de votre espace.</b> Vos documents, paiements et demandes seront accessibles ici.</li>
                </ol>
              </section>
              {eDemandes ? <LectureImpossible quoi="les pièces demandées" /> : <DemandesPieces orgId={orgId} demandes={(demandes ?? []) as DemandePiece[]} interlocuteur={qui} />}
            </div>
          ) : <FournisseurEtatIA etat={etatDeLIA}>{children}</FournisseurEtatIA>}
        </main>
      </div>
    </div>
  );
}
