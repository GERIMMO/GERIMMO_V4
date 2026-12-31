import { InfoContextuelle } from "@/components/info-contextuelle";
import { ResumeAbonnementClient } from "../../presentation-abonnement";
import { FacturesAbonnement, ProcedureFacturation } from "./factures-abonnement";
import { REGIME_TVA } from "@/lib/editeur";
import { ConsoleSection } from "@/components/console-section";
import { LectureIndisponible } from "../../lecture-indisponible";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { etiquetteTaxes, euros, formuleParCode, parPeriode, type Periodicite } from "@/lib/tarifs";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { libelleRole, libelleStatutAdhesion, LIBELLES_STATUT_ORGANISATION } from "@/lib/libelles";
import { formaterDate } from "@/lib/ged";
import { familleOrganisation, initiales } from "@/lib/clients-supervision";
import { GesteControle } from "@/components/geste-controle";
import { controlerOrganisation, reprendreConfirmationClient, renvoyerInvitation } from "@/app/actions/controle-supervision";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";
import { LANCEMENT_GRATUIT, STATUT_LANCEMENT } from "@/lib/lancement";

export const metadata = { title: "Client" };

/**
 * LA FICHE D'UN CLIENT — agence ou propriétaire bailleur.
 *
 * Demande du porteur du projet, 19/09 : « lorsque je clique sur un des clients,
 * je veux voir sa fiche complétée avec un bouton pour entrer dans sa session ».
 *
 * L'écran d'avant portait deux cartes (adhésions, personnes) et rien d'autre :
 * ni l'adresse, ni le contact, ni le SIRET, ni où en est l'abonnement, ni le
 * parc — et aucun moyen d'entrer dans l'espace autrement qu'en repassant par
 * « Mes espaces ». Tout est ici, et l'entrée est un bouton.
 *
 * La traversée reste journalisée (RM-A1.11, `log_sa_access`) : consulter cette
 * fiche est déjà une traversée.
 */

type Adhesion = {
  id: string;
  role: string;
  status: string;
  account_id: string;
  account: { email: string } | null;
};

function Info({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="libelle-champ">{libelle}</dt>
      <dd className="text-sm text-[var(--corps)]">{children}</dd>
    </div>
  );
}

export default async function PageAdminOrganisation(
  props: PageProps<"/admin/organisations/[orgId]">
) {
  const { orgId } = await props.params;
  // Après « Ouvrir une organisation » (audit console 27/09, majeur 7) : la
  // redirection porte le résultat de l'invitation ; la fiche le dit.
  const recherche = await props.searchParams;
  const ouverte = recherche.ouverte === "1";
  const echecMail = typeof recherche.mail === "string" && recherche.mail ? recherche.mail.slice(0, 300) : null;
  const supabase = await createClient();

  const { data: estSuperAdmin } = await supabase.rpc("is_super_admin");
  if (!estSuperAdmin) redirect("/espaces");

  // RM-A1.11 : la traversée super admin est journalisée (audit_log, 3 ans)
  const { error: erreurTrace } = await supabase.rpc("log_sa_access", {
    org: orgId,
    sa_action: "consultation_organisation",
  });
  if (erreurTrace) return <main className="p-4 sm:p-7"><LectureIndisponible sujet="Journal des consultations" retour={`/admin/organisations/${orgId}`} /></main>;

  const { data: organisation, error: erreurOrganisation } = await supabase
    .from("organizations")
    .select(
      "id, name, status, type, essai_fin, created_at, address_line1, postal_code, city, telephone, email_contact, siret, carte_pro, garantie_financiere, tva_intracom, tva_franchise, code_parrainage"
    )
    .eq("id", orgId)
    .maybeSingle();
  if (erreurOrganisation) return <main className="p-4 sm:p-7"><LectureIndisponible sujet="Fiche de l’organisation" retour={`/admin/organisations/${orgId}`} /></main>;
  if (!organisation) notFound();

  const [personnes, adhesionsLues, lots, baux, parrainages, supervisionAbonnement] = await Promise.all([
    supabase
      .from("persons")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId),
    supabase
      .from("memberships")
      .select("id, role, status, account_id, account:accounts(email)")
      .eq("organization_id", orgId),
    supabase
      .from("lots")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .neq("etat", "archive"),
    supabase
      .from("baux")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId),
    supabase
      .from("parrainages")
      .select(
        "parrain_organization_id, filleul_organization_id, parrain:organizations!parrainages_parrain_organization_id_fkey(name)"
      ).or(`parrain_organization_id.eq.${orgId},filleul_organization_id.eq.${orgId}`),
    supabase.rpc("supervision_abonnement", { p_org: orgId }),
  ]);
  const abo = ((supervisionAbonnement.data ?? []) as {
    grille: string;
    public_tarif: "agence" | "proprietaire_direct";
    stripe_statut: string | null;
    periodicite: Periodicite | null;
    formule: string | null;
    unites_a_couvrir: number;
    unites_souscrites: number | null;
    montant_periode_cents: number | null;
    periode_fin: string | null;
    annulation_demandee: boolean;
    periodicite_suivante: Periodicite | null;
    paiement_en_defaut_depuis: string | null;
    avantages_en_attente: number;
  }[])[0];

  const mentionTaxe = etiquetteTaxes(abo?.public_tarif === "agence" ? "ht" : "ttc", REGIME_TVA);
  const adhesions = (adhesionsLues.data ?? []) as unknown as Adhesion[];
  const lignesParrainage = (parrainages.data ?? []) as unknown as {
    parrain_organization_id: string;
    filleul_organization_id: string;
    parrain: { name: string } | null;
  }[];
  const filleuls = lignesParrainage.filter((p) => p.parrain_organization_id === orgId).length;
  const monParrain =
    lignesParrainage.find((p) => p.filleul_organization_id === orgId)?.parrain?.name ?? null;

  const famille = familleOrganisation(organisation.type);
  // Décision D27 : l'espace d'un propriétaire direct vit sous /espace/<id>.
  const base = baseEspace(orgId, organisation.type === "proprietaire_direct");
  const responsables = adhesions.filter((m) => (m.role === "admin_agence" || m.role === "proprietaire_direct") && m.account?.email);
  // Sept « Non renseignée » ne disent qu'une chose (audit 25/09, C12) : l'identité
  // n'est pas remplie. Une ligne le dit, avec le geste ; les champs remplis s'affichent.
  const champs: [string, string | null | undefined][] = [
    ["Adresse", [organisation.address_line1, [organisation.postal_code, organisation.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null],
    ["E-mail de contact", organisation.email_contact],
    ["Téléphone", organisation.telephone],
    ...((famille === "agence" || organisation.siret) ? [["SIRET", organisation.siret]] as [string, string | null][] : []),
    ...(famille === "agence" ? ([["Carte professionnelle", organisation.carte_pro], ["Garantie financière", organisation.garantie_financiere]] as [string, string | null][]) : []),
    ...((famille === "agence" || organisation.tva_franchise || organisation.tva_intracom) ? [["TVA", organisation.tva_franchise ? "Franchise en base" : organisation.tva_intracom]] as [string, string | null][] : []),
  ];
  const renseignes = champs.filter(([, v]) => v);
  const manquants = champs.filter(([, v]) => !v).map(([l]) => l.toLowerCase());

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-7">
      <Link href="/admin/clients" className="lien-retour">← Utilisateurs</Link>

      <div className="entete-page">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="pastille-marque flex size-11 shrink-0 items-center justify-center rounded-full text-[length:var(--pas-corps)]"
          >
            {initiales(organisation.name)}
          </span>
          {/* Le nom passe à la ligne au lieu d'être coupé (24/09). */}
          <div className="min-w-0">
            <TitreEcran rubrique="entreprise">{organisation.name}</TitreEcran>
            <p className="mono-discret sans-majuscules">
              {famille === "agence" ? "Agence de gestion" : "Propriétaire bailleur"} · cliente
              depuis le {formaterDate(organisation.created_at)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`puce ${
              organisation.status === "active"
                ? "puce-loue"
                : organisation.status === "essai"
                  ? "puce-prep"
                  : organisation.status === "suspendue"
                    ? "puce-rouge"
                    : "puce-grise"
            }`}
          >
            {LIBELLES_STATUT_ORGANISATION[organisation.status] ?? organisation.status}
          </span>
          {/* LE GESTE DEMANDÉ : entrer dans l'espace du client, depuis sa
              fiche. Il existait, mais seulement en repassant par « Mes
              espaces » et en retrouvant la bonne carte dans la liste. */}
          <Link href={`${base}`} className="btn-or" aria-describedby="trace-consultation-organisation">
            Entrer dans son espace
          </Link>
          <InfoContextuelle libelle="Retrouver les consultations dans l’historique">Dans « Historique et sauvegardes », filtrez par organisation et ouvrez « Actions sur les comptes et dossiers ».</InfoContextuelle>
        </div>
        <p id="trace-consultation-organisation" className="basis-full text-sm text-[var(--texte-secondaire)]">
          Entrer dans un espace client donne accès à ses données réelles.
          {" "}L’ouverture de cette fiche et chaque entrée dans l’espace du client sont inscrites au journal d’audit.
          {" "}Les traces sont conservées trois ans.
        </p>
      </div>

      <ResumeAbonnementClient situation={{ status: organisation.status, essai_fin: organisation.essai_fin ?? null,
        stripe_statut: abo?.stripe_statut ?? null, formule: abo?.formule ?? null, periodicite: abo?.periodicite ?? null,
        montant_periode_cents: abo?.montant_periode_cents ?? null, periode_fin: abo?.periode_fin ?? null,
        annulation_demandee: abo?.annulation_demandee ?? false, paiement_en_defaut_depuis: abo?.paiement_en_defaut_depuis ?? null }}
        erreur={Boolean(supervisionAbonnement.error) || !abo} taxe={mentionTaxe}
        facturesHref={abo?.stripe_statut ? `/admin/organisations/${orgId}?factures=1#historique-factures` : undefined} />

      {ouverte && (
        echecMail ? (
          <div role="alert" className="mb-6 rounded-[var(--rayon-bouton)] border border-[var(--warning)] bg-[var(--warning-soft)] p-3.5 text-sm text-[var(--warning-soft-foreground)]">
            <b>Organisation ouverte, mais l’invitation n’est pas partie</b> : {echecMail}. Le
            responsable ne peut pas encore se connecter.{" "}
            <a href="#invitation" className="btn-or mt-2">Vérifier et renvoyer l’invitation</a>
          </div>
        ) : (
          <p role="status" className="mb-6 rounded-[var(--rayon-bouton)] border border-[var(--filet)] bg-[var(--filet-leger)] p-3.5 text-sm">
            Organisation ouverte. L’invitation est partie : le responsable définit son mot de passe par le lien reçu.
          </p>
        )
      )}

      <ConsoleSection titre="Identité de l’organisation" description="Coordonnées et informations principales." icone="personnes">
        <div className="entete-carte">

          <Link href={`${base}/profil`} className="lien-discret text-[length:var(--pas-mention)]">
            Ouvrir son profil →
          </Link>
        </div>
        {manquants.length > 0 && (
          <p className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--filet)] bg-[var(--filet-leger)] p-3 text-sm">
            <span>{renseignes.length === 0 ? "Identité non renseignée" : `À compléter : ${manquants.join(", ")}`}</span>
            <Link href={`${base}/profil`} className="btn-secondaire">Compléter</Link>
          </p>
        )}
        {supervisionAbonnement.error && <LectureIndisponible sujet="Abonnement et facturation" retour={`/admin/organisations/${orgId}`} />}
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {renseignes.map(([libelle, valeur]) => <Info key={libelle} libelle={libelle}>{valeur}</Info>)}

        </dl>
      </ConsoleSection>

      <ConsoleSection titre="Détails de l’abonnement" description="Contrat, données techniques et vérification des courriers." icone="reglages">
        <dl className="grid gap-4 sm:grid-cols-2">
          {organisation.status === "essai" && organisation.essai_fin && (
            <Info libelle="Abonnement">
              {/* Lancement gratuit (audit du 10/12, CON-15) : la date reste utile pour l'après-lancement, mais elle ne
                  ferme rien aujourd'hui (table lancement_gratuit). */}
              {LANCEMENT_GRATUIT
                ? `${STATUT_LANCEMENT} : la fin d’essai du ${formaterDate(organisation.essai_fin)} ne ferme rien pendant le lancement`
                : `Essai jusqu’au ${formaterDate(organisation.essai_fin)}`}
            </Info>
          )}
          {abo && (
            <>
              <Info libelle="Grille tarifaire">
                {abo.grille === "historique" ? "Ancienne grille (1ᵉʳ bien offert, barème du 12/09) : à faire passer sur la nouvelle grille" : "Grille du 28/09/2026"}
              </Info>
              <Info libelle={abo.public_tarif === "agence" ? "Lots sous mandat" : "Biens en gestion"}>
                {abo.unites_a_couvrir}
                {abo.unites_souscrites !== null ? ` — ${abo.unites_souscrites} facturé${abo.unites_souscrites > 1 ? "s" : ""}` : ""}
              </Info>
              {abo.stripe_statut && (
                <Info libelle="Offre souscrite">
                  {abo.formule ? `Formule ${formuleParCode(abo.formule)?.nom ?? abo.formule}, ` : ""}
                  {abo.periodicite === "annuel" ? "annuelle" : "mensuelle"} —{" "}
                  {abo.montant_periode_cents !== null
                    ? `${euros(abo.montant_periode_cents)}${mentionTaxe ? ` ${mentionTaxe}` : ""} ${parPeriode(abo.periodicite ?? "mensuel")}`
                    : "montant non reçu de Stripe"}{" "}
                  {/* L'identifiant d'état de Stripe reste lisible pour l'exploitant, en retrait de la phrase. */}
                  <code>{abo.stripe_statut}</code>
                </Info>
              )}
              {abo.periode_fin && (
                <Info libelle={abo.annulation_demandee ? "Fin (résiliée)" : "Prochaine échéance"}>
                  {formaterDate(abo.periode_fin)}
                  {abo.periodicite_suivante && abo.periodicite_suivante !== abo.periodicite
                    ? ` — passage ${abo.periodicite_suivante === "annuel" ? "à l’annuel" : "au mensuel"} programmé`
                    : ""}
                </Info>
              )}
              {abo.paiement_en_defaut_depuis && (
                <Info libelle="Paiement">En défaut depuis le {formaterDate(abo.paiement_en_defaut_depuis)}</Info>
              )}
              {abo.avantages_en_attente > 0 && (
                <Info libelle="Parrainage">
                  {abo.avantages_en_attente} avantage{abo.avantages_en_attente > 1 ? "s" : ""} en attente d’arbitrage
                </Info>
              )}
            </>
          )}
        </dl>
        {abo && <GesteControle action={reprendreConfirmationClient.bind(null, orgId)}
          titre="Vérifier la confirmation de souscription" bouton="Vérifier et reprendre"
          confirmation="Je demande la vérification du contrat et la reprise du courrier si son envoi est autorisé." />}
      </ConsoleSection>

      {abo?.stripe_statut && <div id="historique-factures"><ConsoleSection titre="Historique de facturation" description="Factures rattachées au contrat de cette organisation." icone="documents" ton="bleu" ouverte={recherche.factures === "1"}>
        {recherche.factures === "1" ? <FacturesAbonnement organisation={orgId} /> :
          <Link href={`/admin/organisations/${orgId}?factures=1#historique-factures`} prefetch={false} className="btn-secondaire">Consulter les dernières factures</Link>}
        <ProcedureFacturation organisation={orgId} />
      </ConsoleSection></div>}

      {(lots.error || baux.error || personnes.error || parrainages.error) && <LectureIndisponible sujet="Parc ou parrainage" retour={`/admin/organisations/${orgId}`} />}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ConsoleSection titre="Parc immobilier" description="Biens et lots de cette organisation." icone="documents" ton="vert" ouverte>
          <dl className="grid gap-3">
            <Info libelle="Lots gérés (base de facturation)">
              {lots.error ? "Indisponible" : (lots.count ?? 0)}
            </Info>
            <Info libelle="Baux">{baux.error ? "Indisponible" : (baux.count ?? 0)}</Info>
            <Info libelle="Fiches personnes">
              {personnes.error ? "Indisponible" : (personnes.count ?? 0)}
            </Info>
          </dl>
        </ConsoleSection>

        <ConsoleSection titre="Parrainage" description="Recommandations et avantages associés." icone="personnes" ton="violet">
          <dl className="grid gap-3">
            <Info libelle="Son code">
              <span className="montant tracking-wider">
                {organisation.code_parrainage ?? "—"}
              </span>
            </Info>
            {/* Une valeur absente ne se lit pas comme un nom (24/09). */}
            <Info libelle="Amenée par">
              {parrainages.error ? "Indisponible" : monParrain ?? <span className="text-[var(--texte-secondaire)]">Aucun parrain</span>}
            </Info>
            <Info libelle="Filleuls">
              {parrainages.error ? "Indisponible" : filleuls}
            </Info>
          </dl>
        </ConsoleSection>
      </div>

      <ConsoleSection titre="Comptes rattachés" description="Membres et rôles dans cette organisation." icone="personnes" ouverte>
        <div className="entete-carte">
          {/* Lot C du visuel (17/12) : le nombre porte son nom ; seul, « 5 » ne disait pas ce qu’il comptait. */}
          <span className="mono-discret">
            {adhesionsLues.error ? "Comptes indisponibles" : `${adhesions.length} compte${adhesions.length > 1 ? "s" : ""}`}
          </span>
        </div>
        {adhesionsLues.error ? (
          <p role="alert" className="text-sm text-[var(--destructive)]">
            Les adhésions sont indisponibles. Rechargez la page.
          </p>
        ) : adhesions.length === 0 ? (
          <p className="text-sm text-[var(--texte-secondaire)]">
            Aucun compte rattaché : personne ne peut encore se connecter à cet
            espace.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--filet-leger)]">
            {adhesions.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium break-all">
                    {m.account?.email ?? "Adresse inconnue"}
                  </span>{" "}
                  <span className="text-[var(--texte-secondaire)]">
                    — {libelleRole(m.role)} (adhésion {libelleStatutAdhesion(m.status)})
                  </span>
                </span>
                {/* La fiche de débogage du compte (25/09) : état de connexion, rôles, journaux. */}
                <Link href={`/admin/comptes/${m.account_id}`} className="lien-discret whitespace-nowrap">
                  Fiche du compte →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </ConsoleSection>

      {/* L'invitation du responsable (audit console 27/09, majeur 7) : le geste
          que le commentaire d'ouverture promettait. */}
      <ConsoleSection id="invitation" ouverte={ouverte && Boolean(echecMail)} titre="Inviter le responsable" description="Suivi de l’invitation et nouvel envoi." icone="personnes">
        {adhesionsLues.error ? <LectureIndisponible sujet="Responsables et invitations" retour={`/admin/organisations/${orgId}`} /> : responsables.length === 0 ? (
          <p className="text-sm text-[var(--texte-secondaire)]">Aucun responsable rattaché : rien à renvoyer.</p>
        ) : (
          <div className="grid gap-2">
            {responsables.map((m) => (
              <GesteControle
                key={m.id}
                action={renvoyerInvitation.bind(null, orgId)}
                titre={`Renvoyer l’invitation à ${m.account!.email}`}
                bouton="Renvoyer l’invitation"
                champs={{ email: m.account!.email }}
                confirmation={`J’envoie à ${m.account!.email} le lien qui lui permet de définir son mot de passe. Aucun accès n’est ouvert à mon nom dans son compte.`}
              />
            ))}
          </div>
        )}
      </ConsoleSection>

      {/* Les gestes de contrôle (audit console 27/09, majeur 8), conformes au
          « Cycle de vie de l'abonnement » et à « Archivage plutôt que
          suppression » : aucune suppression, chaque geste confirmé et journalisé. */}
      <ConsoleSection titre="Accès à l’espace client" description="Suspendre, réactiver ou archiver l’accès, avec confirmation." icone="securite" ton="ambre">
        <p className="mesure-lecture mb-3 text-sm text-[var(--texte-secondaire)]">
          Chaque geste est fait à votre nom et inscrit au journal d’audit de cette organisation. Une
          organisation suspendue ou archivée garde ses données ; elle se réactive d’ici. Ces actions modifient les accès {MARQUE.nom}. Elles ne résilient pas l’abonnement Stripe et n’arrêtent pas ses prélèvements.
        </p>
        <div className="grid gap-2">
          {organisation.status === "essai" && organisation.type === "proprietaire_direct" && (
            <GesteControle action={controlerOrganisation.bind(null, orgId)} geste="fondateur" titre="Propriétaire fondateur" bouton="Accorder six mois"
              confirmation="J’attribue à ce propriétaire une des dix places. Aucun prélèvement pendant six mois ; il choisira ensuite s’il souhaite souscrire." />
          )}
          {(organisation.status === "essai" || organisation.status === "active") && (
            <GesteControle action={controlerOrganisation.bind(null, orgId)} geste="suspendre" titre="Suspendre l’organisation" bouton="Suspendre" motif destructif
              confirmation="Je suspends cette organisation : l’écriture est fermée pour ses utilisateurs jusqu’à sa réactivation. Son abonnement Stripe et ses prélèvements restent inchangés." />
          )}
          {(organisation.status === "essai" || organisation.status === "suspendue") && (
            <GesteControle action={controlerOrganisation.bind(null, orgId)} geste="prolonger_essai" titre="Prolonger l’essai" bouton="Prolonger l’essai" jours
              confirmation="Je prolonge l’essai à partir de sa date de fin (ou d’aujourd’hui si elle est passée). Cette action ne modifie pas la facturation Stripe." />
          )}
          {(organisation.status === "suspendue" || organisation.status === "archivee") && (
            <GesteControle action={controlerOrganisation.bind(null, orgId)} geste="reactiver" titre="Réactiver l’organisation" bouton="Réactiver"
              confirmation="Je réactive cette organisation dans l’état qu’elle avait avant sa suspension ou son archivage. Cette action ne modifie pas la facturation Stripe." />
          )}
          {organisation.status !== "archivee" && (
            <GesteControle action={controlerOrganisation.bind(null, orgId)} geste="archiver" titre="Archiver l’organisation" bouton="Archiver" motif destructif
              confirmation="J’archive cette organisation : elle n’est pas supprimée, ses données sont conservées selon la durée légale et elle peut être réactivée. Son abonnement Stripe et ses prélèvements restent inchangés." />
          )}
        </div>
      </ConsoleSection>
    </main>
  );
}
