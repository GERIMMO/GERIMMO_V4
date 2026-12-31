import Link from "next/link";
import { aujourdhuiParis } from "@/lib/ged";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normaliserCode } from "@/lib/parrainage";
import { FormulaireDeconnexion } from "@/components/formulaire-deconnexion";
import { PurgerCopiesAutresComptes } from "@/components/purger-copies-autres-comptes";
import { SyntheseAlertes } from "@/components/synthese-alertes";
import { MarqueGerimmo } from "@/components/marque-gerimmo";
import { chargerSyntheseAlertes } from "@/lib/alertes";
import { sansJargon } from "@/lib/erreurs";
import { baseEspace } from "@/lib/racine-espace";
import { normaliserQualiteBailleur } from "@/lib/qualite-bailleur";
import { ChoixEspace } from "./choix-espace";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Mes espaces — ${MARQUE.nom}` };

const LIBELLES: Record<string, string> = {
  super_admin: "Console d’administration",
  admin_agence: "Espace agence (administrateur)",
  agent: "Espace agence",
  proprietaire_direct: "Espace propriétaire",
  locataire: "Espace locataire",
  artisan: "Espace artisan",
};

const UTILITES: Record<string, string> = {
  super_admin: "Superviser les organisations et traiter les décisions de la plateforme.",
  admin_agence: "Piloter le parc, les loyers, les mandats et l’équipe.",
  agent: "Traiter les actions de votre portefeuille et suivre les échanges avec vos locataires.",
  proprietaire_direct: "Suivre vos lots, vos loyers, vos dépenses et vos locataires.",
  // Lot 47 : cette liste ne lit pas le type de chaque espace ; « votre gestionnaire » était faux chez un propriétaire qui
  // gère lui-même. Même tournure que l'écran de choix des espaces.
  locataire: "Consulter votre logement, vos paiements et vos documents ; contacter votre bailleur ou son gestionnaire.",
};

type Adhesion = {
  id: string;
  role: string;
  organization: { id: string; name: string } | null;
};

function cheminEspace(a: Adhesion): string | null {
  if (a.role === "super_admin") return "/admin/brief";
  // Le propriétaire direct partage les écrans de l'espace agence dès le S2
  // (parcours communs du plan) ; ses écrans propres arrivent au S9
  if (["admin_agence", "agent", "proprietaire_direct"].includes(a.role))
    // Décision D27 : le propriétaire direct entre sous /espace, l'agence et ses agents sous /agence.
    return a.organization ? baseEspace(a.organization.id, a.role === "proprietaire_direct") : null;
  if (a.role === "locataire")
    return a.organization ? `/locataire/${a.organization.id}` : null;
  // L'artisan est le seul rôle SANS organisation dans son adresse : il
  // travaille pour plusieurs agences et son portail les réunit (RM-19.3.3 —
  // « agenda toutes agences confondues »). Une adhésion d'artisan ne sert
  // qu'à faire apparaître l'agence ici ; elle n'ouvre aucune donnée.
  if (a.role === "artisan") return "/artisan";
  return null; // espaces des sprints suivants

}

export default async function PageEspaces() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const { data: invitations, error: erreurInvitations } = await supabase.rpc("mes_invitations_locataire");
  const invitationsEnAttente = (invitations ?? []).filter((i: { etat: string }) => i.etat === "en_attente");
  const doitMontrerInvitations = Boolean(erreurInvitations) || invitationsEnAttente.length > 0;

  // La fiche artisan se lit EN PARALLÈLE des adhésions, pas après : l'artisan
  // qui s'est inscrit lui-même (pivot du 2026-09-04) n'a AUCUNE adhésion tant
  // qu'aucune agence ne l'a sollicité — son adhésion de navigation naît avec la
  // première demande de devis. Sans cette lecture, il arrivait sur « Aucun
  // accès actif » alors que sa fiche existe et attend d'être validée.
  const [{ data, error: erreurAdhesions }, { data: artisan, error: erreurArtisan }] = await Promise.all([
    supabase.rpc("mes_adhesions_navigation"),
    supabase.rpc("mon_artisan"),
  ]);

  const adhesions = (data ?? []) as unknown as Adhesion[];
  // Une seule carte pour l'artisan, quel que soit le nombre d'agences : son
  // portail ne se décline pas par organisation, il les réunit. Autant de
  // cartes que d'agences mènerait trois fois à la même page.
  const adhesionsArtisan = adhesions.filter((a) => a.role === "artisan");
  const autresAdhesions = adhesions.filter((a) => a.role !== "artisan");
  const estArtisan =
    adhesionsArtisan.length > 0 || ((artisan ?? []) as unknown[]).length > 0;

  const estSuperAdmin = adhesions.some((a) => a.role === "super_admin");

  // LA SUPERVISION VA DROIT À SA CONSOLE (demande du porteur du projet, 19/09 :
  // « j'aimerai tout le temps accéder à la console administrateur »).
  //
  // Elle atterrissait ici sur un sélecteur portant sa console ET une carte par
  // organisation de la plateforme — un choix à refaire à chaque connexion, et
  // une liste qui grandit avec le nombre de clients. Les espaces clients
  // restent atteignables, mais par la porte qui a du sens : la fiche du client,
  // dans « Clients », avec son bouton « Entrer dans son espace » et la
  // journalisation de la traversée (RM-A1.11).
  //
  // Le sélecteur n'est pas perdu pour autant : il reste l'écran des comptes
  // multirôles ordinaires, et la console y ramène.
  if (estSuperAdmin) redirect("/admin/brief");
  const { data: estRelais } = await supabase.rpc("has_supervision_power", { p_pouvoir: "lecture" });


  // Locataire sorti (chantier D2) : l'adhésion désactivée garde un accès en
  // LECTURE à son espace — quittances, décompte de restitution, justificatifs.
  // La RLS ne livre pas le nom de l'organisation à une adhésion inactive :
  // il vient de la RPC de contexte.
  const { data: inactifsBruts, error: erreurAnciens } = await supabase
    .from("memberships")
    .select("id, organization_id")
    .eq("account_id", user.id)
    .eq("status", "inactive")
    .eq("role", "locataire");
  let erreurContexteAncien = false;
  const anciens: { id: string; orgId: string; nom: string }[] = [];
  for (const m of (inactifsBruts ?? []) as { id: string; organization_id: string }[]) {
    const { data: ctx, error: erreurContexte } = await supabase.rpc("mon_espace_locataire", {
      p_org: m.organization_id,
    });
    erreurContexteAncien ||= Boolean(erreurContexte);
    const nom = ((ctx ?? []) as { organisation_nom: string }[])[0]?.organisation_nom;
    if (nom) anciens.push({ id: m.id, orgId: m.organization_id, nom });
  }

  const accesIncomplets = Boolean(erreurAdhesions || erreurArtisan || erreurAnciens || erreurContexteAncien);

  // Un compte ouvert par « Inscrire mon entreprise » (audit du 27/09) n'a ni
  // adhésion ni fiche tant que l'entreprise n'est pas saisie : il revient à
  // l'inscription artisan — jamais à un espace propriétaire.
  if (
    !doitMontrerInvitations &&
    !accesIncomplets &&
    adhesions.length === 0 &&
    !estArtisan &&
    user.user_metadata?.espace === "artisan"
  ) {
    redirect("/artisan/inscription");
  }

  // S9a — un propriétaire qui vient de s'inscrire (immédiatement, ou via le
  // lien de confirmation reçu par email) n'a pas encore d'espace : on l'ouvre
  // ici, une fois pour toutes (fonction idempotente), puis on y entre.
  const meta = user.user_metadata ?? {};
  const adresseInitiale = {
    adresse: typeof meta.adresse === "string" ? meta.adresse : undefined,
    code_postal: typeof meta.code_postal === "string" ? meta.code_postal : undefined,
    ville: typeof meta.ville === "string" ? meta.ville : undefined,
  };
  let erreurOuverture: string | null = null;
  if (
    !doitMontrerInvitations &&
    !accesIncomplets &&
    adhesions.length === 0 &&
    !estArtisan &&
    user.user_metadata?.espace === "proprietaire_direct"
  ) {
    const { data: orgId, error } = await supabase.rpc("initialiser_espace_proprietaire");
    if (orgId) {
      // Le code de parrainage a voyagé dans les métadonnées du compte depuis
      // l'inscription ; il se consomme ici, à la naissance de l'organisation.
      // Un code refusé (inconnu, organisation archivée) n'empêche pas
      // l'ouverture : le profil dira « aucun parrain ».
      const code = normaliserCode(user.user_metadata?.code_parrainage);
      if (code) await supabase.rpc("enregistrer_parrainage", { p_filleul: orgId, p_code: code });
      redirect(baseEspace(orgId, true));
    }
    // Refus métier (ex. : adresse d'un mandant — exclusivité PD/PM) : dit tel quel
    erreurOuverture = error ? sansJargon(error.message) : null;
  }

  // L'artisan n'a qu'UNE destination, même avec trois adhésions : elles mènent
  // toutes à son portail, qui réunit les agences. Une page à une seule carte
  // n'apporterait rien — on y entre directement.
  if (!doitMontrerInvitations && !estRelais && !accesIncomplets && estArtisan && autresAdhesions.length === 0 && anciens.length === 0) {
    redirect("/artisan");
  }

  // Une seule adhésion (et pas d'ancien espace) : entrée directe. Le super
  // admin est déjà parti vers sa console plus haut.
  // `!estArtisan` : un gérant qui est aussi artisan a deux destinations, même
  // si l'une d'elles ne tient pas encore à une adhésion.
  if (!doitMontrerInvitations && !estRelais && !accesIncomplets && adhesions.length === 1 && !estArtisan && anciens.length === 0) {
    const chemin = cheminEspace(adhesions[0]);
    if (chemin) redirect(chemin);
  }

  // Pop-up de synthèse à la connexion : mes alertes, toutes agences confondues
  const alertes = await chargerSyntheseAlertes(supabase);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* Charte v3 : bandeau blanc, comme la vitrine et les autres portails */}
      <header className="bandeau-appli">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-3 sm:px-7">
          <MarqueGerimmo tuile />
          <div className="flex items-center gap-2">
            <SyntheseAlertes alertes={alertes} rappel aujourdhui={aujourdhuiParis()} />
            <PurgerCopiesAutresComptes compteId={user.id} />
            <FormulaireDeconnexion className="lien-bandeau">
              Se déconnecter
            </FormulaireDeconnexion>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 p-4 sm:p-7">
        <p className="eyebrow mb-1.5">Un seul compte, tous vos espaces</p>
        <h1 className="mb-6">
          {invitationsEnAttente.length > 0 ? "Mes invitations" : adhesions.length === 0 && anciens.length === 0 && !estArtisan && !estRelais && !accesIncomplets
            ? "Que voulez-vous faire ?"
            : "Mes espaces"}
        </h1>

        {erreurInvitations && <p role="alert" className="err mb-4">Vos invitations n’ont pas pu être chargées. Rechargez la page.</p>}
        {invitationsEnAttente.length > 0 && <section aria-label="Invitations locataires" className="mb-6 space-y-3">
          <h2>Vos invitations</h2>
          {invitationsEnAttente.map((i: { id: string; organisation: string; expire_le: string }) => <Link key={i.id} href={`/invitations/${i.id}`} className="carte-espace">
            <span><strong className="block">{i.organisation}</strong><span className="block text-sm text-muted-foreground">Invitation locataire à accepter ou refuser · jusqu’au {new Date(i.expire_le).toLocaleDateString("fr-FR",{timeZone:"Europe/Paris"})}</span></span>
          </Link>)}
        </section>}
        {accesIncomplets && <p role="alert" className="err mb-4">Certains accès n’ont pas pu être chargés. Rechargez la page pour retrouver la liste complète de vos espaces ; les accès affichés restent disponibles.</p>}
        {/* Un compte sans espace n'est pas une impasse (24/09) : il choisit ce
            qu'il vient faire — ouvrir son espace propriétaire ici même,
            inscrire son entreprise d'artisan, ou attendre l'invitation de
            son agence. */}
        {!doitMontrerInvitations && !estRelais && !accesIncomplets && adhesions.length === 0 && anciens.length === 0 && !estArtisan && (
          <>
            {erreurOuverture && (
              <p role="alert" className="err mb-4">
                Votre espace propriétaire n’a pas pu être ouvert : {erreurOuverture}
              </p>
            )}
            <ChoixEspace adresseInitiale={adresseInitiale}
              reprendre={Boolean(erreurOuverture)}
              qualiteInitiale={normaliserQualiteBailleur(typeof meta.qualite === "string" ? meta.qualite : null) ?? undefined}
              raisonSocialeInitiale={typeof meta.raison_sociale === "string" ? meta.raison_sociale : undefined}
              nomInitial={typeof user.user_metadata?.nom === "string" ? user.user_metadata.nom : undefined}
              prenomInitial={typeof user.user_metadata?.prenom === "string" ? user.user_metadata.prenom : undefined}
            />
          </>
        )}

        <div className="grid gap-2.5">
          {estRelais && <Link href="/relais" className="carte-espace"><span><strong className="block">Relais de supervision</strong><span className="block text-sm text-muted-foreground">Suivre les priorités pendant votre délégation temporaire</span></span></Link>}
          {/* L'artisan, en une carte : son portail est inter-agences, et les
              adhésions qu'il porte (une par agence qui l'a sollicité) mènent
              toutes au même endroit. Le nom d'une agence n'aurait pas de sens
              sur cette carte — elles y sont toutes. */}
          {estArtisan && (
            <Link href="/artisan">
              <span className="carte-espace">
                <span className="pastille-marque flex size-9.5 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)]">
                  AR
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{LIBELLES.artisan}</span>
                  <span className="block text-xs text-muted-foreground">
                    {adhesionsArtisan.length > 0
                      ? `Mes missions et mes devis — ${adhesionsArtisan.length} agence${
                          adhesionsArtisan.length > 1 ? "s" : ""
                        }`
                      : "Mes missions et mes devis, toutes agences confondues"}
                  </span>
                </span>
              </span>
            </Link>
          )}
          {autresAdhesions.map((a) => {
            const chemin = cheminEspace(a);
            const initiales = (a.organization?.name ?? `${MARQUE.nom}`)
              .split(/\s+/)
              .map((m: string) => m[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();
            const carte = (
              <span
                className={`carte-espace ${chemin ? "" : "indisponible"}`}
              >
                <span className="pastille-marque flex size-9.5 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-mention)]">
                  {initiales}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {LIBELLES[a.role] ?? "Accès utilisateur"}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {a.organization?.name ?? "Toute la plateforme"}
                    {!chemin && " — bientôt disponible"}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--texte-secondaire)]">{UTILITES[a.role]}</span>
                </span>
              </span>
            );
            return chemin ? (
              <Link key={a.id} href={chemin}>
                {carte}
              </Link>
            ) : (
              <span key={a.id}>{carte}</span>
            );
          })}
          {/* Les cartes « espace supervisé » vivaient ici : une par
              organisation de la plateforme, que le super admin devait trier à
              chaque connexion. Elles ont laissé la place à la console, où la
              fiche de chaque client porte son bouton d'entrée (19/09). */}
          {anciens.map((m) => (
            <Link key={m.id} href={`/locataire/${m.orgId}`}>
              <span className="flex w-full items-center gap-3.5 border border-border bg-card px-4.5 py-4 text-left opacity-80 transition-all hover:translate-x-[3px] hover:border-[var(--encre)]">
                <span className="flex size-9.5 shrink-0 items-center justify-center rounded-full bg-muted text-[length:var(--pas-mention)] text-[var(--encre)]">
                  {m.nom
                    .split(/\s+/)
                    .map((x) => x[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">Ancien espace locataire</span>
                  <span className="block text-xs text-muted-foreground">
                    {m.nom} — bail terminé, consultation seule (quittances, décompte)
                  </span>
                </span>
              </span>
            </Link>
          ))}
        </div>

        <p className="mt-4.5 text-xs text-muted-foreground">
          Le même compte peut porter plusieurs rôles : ce que vous voyez change
          avec l’espace, pas avec l’identifiant.
        </p>
      </main>
    </div>
  );
}
