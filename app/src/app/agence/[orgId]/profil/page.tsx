import { Suspense } from "react";
import Link from "next/link";
import { verifierAccesEspace } from "@/lib/espace";
import { ROLES_GERANTS, ROLES_RESPONSABLES } from "@/lib/ged";
import { FormulaireProfilOrganisation } from "./formulaire-profil";
import { lireEnvoisProposes } from "@/lib/envois-suspendus";
import { FormulaireSignature } from "./formulaire-signature";
import styles from "./compte-proprietaire.module.css";
import { CeQueThiraSignale, EncartLancement, SecuriteEtDonnees, VosStructures } from "./reperes-compte";
import { EncadreLectureImpossible, EnteteReglages } from "./famille-reglages";
import { BoutonsLienParrainage } from "./bouton-copier-lien";
import { signatureOrganisation } from "@/lib/documents/modeles/communs";
import {
  lienDeParrainage,
  libelleAvantage,
  PARRAINAGE_PROGRAMME,
  PROMESSE_PARRAIN,
  type AvantageParrainage,
} from "@/lib/parrainage";
import { LANCEMENT_GRATUIT, PARRAINAGE_LANCEMENT, PROMESSE_PARRAIN_LANCEMENT } from "@/lib/lancement";
import { eur } from "@/lib/ged";
import { adresseDuSite } from "@/lib/site";
import { baseEspace, racineEspace } from "@/lib/racine-espace";
import { lienRetourBailApresPersonne, lireBailBrouillonDeRetour } from "@/lib/retour-bail-personne";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Profil — ${MARQUE.nom}` };

// Profil de l'organisation (sprint « Documents-0 ») : l'identité imprimée en
// en-tête et en pied de chaque document généré, et la commune du « Fait à ».
//
// Relevé 11/09 : la page se terminait par `if (!organisation) return null` —
// lecture en échec ou ligne masquée, l'écran ne rendait RIEN : ni titre, ni
// message, ni moyen de réessayer. Elle rend désormais son en-tête dans tous
// les cas, et distingue les deux causes.
export default async function PageProfil(props: PageProps<"/agence/[orgId]/profil">) {
  const { orgId } = await props.params;
  const recherche = await props.searchParams;
  const { retour } = recherche;
  const { supabase, role, estProprietaire, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  const responsable = !traverseeLectureSeule && ROLES_RESPONSABLES.includes(role);
  const titre = estProprietaire ? (traverseeLectureSeule ? "Profil du propriétaire" : "Mon compte") : "Profil de l’agence";
  // 24/09 : côté agence, la barre latérale et la barre haute nomment déjà
  // l'organisation — la mention à droite du titre ne sert qu'au propriétaire.
  const mention = undefined;

  const { data: profil, error: erreurProfil } = await supabase
    .from("organizations")
    .select(
      "name, address_line1, postal_code, city, telephone, email_contact, siret, carte_pro, garantie_financiere, iban, tva_intracom, tva_franchise, quittances_envoi_auto, appels_envoi_auto, relances_envoi_auto, relance_1_jours, relance_2_jours, relance_seuil_montant, code_parrainage, logo_url, couleur_primaire, couleur_secondaire, domaine_personnalise, domaine_personnalise_verifie_le, email_expediteur, email_expediteur_verifie_le, nom_portail"
    )
    .eq("id", orgId)
    .maybeSingle();

  if (erreurProfil || !profil) {
    return (
      <main className={`mx-auto w-full space-y-4 p-4 sm:p-7 ${estProprietaire ? "max-w-5xl" : "max-w-3xl"}`}>
        <EnteteReglages titre={titre} mention={mention} />
        <EncadreLectureImpossible
          titre={erreurProfil ? "Lecture impossible" : "Fiche introuvable"}
        >
          {erreurProfil
            ? "Votre fiche n’a pas pu être lue — elle n’est pas vide pour autant, et rien n’a été perdu. Rechargez la page dans un instant."
            : "Aucune fiche n’est accessible pour cette organisation depuis votre compte. Si vous venez de changer d’espace, revenez par « Mes espaces » ; sinon, signalez-le à votre administrateur."}
        </EncadreLectureImpossible>
      </main>
    );
  }
  const bailRetour = await lireBailBrouillonDeRetour(supabase, orgId, recherche);
  const retourAuBail = bailRetour ? lienRetourBailApresPersonne(orgId, bailRetour.bailId, bailRetour.etape, null, racineEspace(estProprietaire)) : null;

  // Audit palier 1 (P1-08) : l'accord pour l'avis d'échéance et la relance automatique n'est demandé que si le
  // superviseur a ouvert l'envoi. Illisible ou fermé : « envoi suspendu », comme avant.
  const envoisOuverts = await lireEnvoisProposes(supabase);

  // La signature préenregistrée, prête à prévisualiser (chantier documentaire)
  const { data: roleMetier } = await supabase.rpc("has_org_role", { org: orgId, roles: ROLES_GERANTS });
  const apercuSignature = roleMetier ? await signatureOrganisation(supabase, orgId) : null;

  // Parrainage (19/09) : le code, le lien à partager, qui a été amené — et par
  // qui. La RLS ne rend que les rattachements où cette organisation est
  // parrain ou filleule ; on trie ici de quel côté elle est.
  const { data: parrainages, error: erreurParrainages } = await supabase
    .from("parrainages")
    .select(
      "parrain_organization_id, filleul_organization_id, parrain:organizations!parrainages_parrain_organization_id_fkey(name)"
    );
  const lignesParrainage = (parrainages ?? []) as unknown as {
    parrain_organization_id: string;
    filleul_organization_id: string;
    parrain: { name: string } | null;
  }[];
  const filleuls = lignesParrainage.filter((p) => p.parrain_organization_id === orgId).length;
  const monParrain =
    lignesParrainage.find((p) => p.filleul_organization_id === orgId)?.parrain?.name ?? null;
  const codeParrainage = (profil as { code_parrainage?: string | null }).code_parrainage ?? null;
  const site = adresseDuSite();
  const lienParrainage =
    site && codeParrainage ? lienDeParrainage(site, codeParrainage) : null;

  // Ce que le parrainage a rapporté À CETTE organisation (19/09).
  // PA-PROFIL-03 (audit Codex du 02/12/2026) : la RLS rend les avantages de TOUS les espaces où le compte est gérant
  // (un propriétaire peut aussi être agent d'une agence), et tous à la supervision : sans filtre, le profil de B
  // affichait et comptait l'avoir de l'agence A. On ne lit que ceux de cet espace ; une lecture en échec se dit, elle
  // ne vaut pas « aucun avantage ».
  const { data: avantagesLus, error: erreurAvantages } = await supabase
    .from("avantages_parrainage")
    .select("nature, jours, montant_cents, etat")
    .eq("beneficiaire_organization_id", orgId)
    .order("created_at", { ascending: false });
  const suiviIllisible = Boolean(erreurParrainages || erreurAvantages);
  const mesAvantages = (avantagesLus ?? []) as unknown as AvantageParrainage[];
  // Côté parrain (30/09) : un mois par filleul converti. « Obtenus » = déjà
  // appliqués (essai prolongé, avoir porté au solde) ; « en cours » = avoir
  // acquis qui attend la prochaine facture ; « en attente » = filleuls pas
  // encore convertis (aucune ligne côté parrain pour eux).
  const cotesParrain = mesAvantages.filter((a) => a.nature !== "essai_filleul");
  const recompensesObtenues = cotesParrain.filter((a) => a.etat === "applique").length;
  const recompensesEnCours = cotesParrain.filter((a) => a.etat === "a_appliquer").length;
  const filleulsAConvertir = Math.max(0, filleuls - cotesParrain.length);

  const manquants = [
    !profil.address_line1 && "adresse",
    !profil.city && "ville (le « Fait à » des documents)",
    !profil.email_contact && "e-mail de contact",
  ].filter(Boolean) as string[];

  return (
    <main className={`mx-auto w-full space-y-4 p-4 sm:p-7 ${estProprietaire ? "max-w-5xl" : "max-w-3xl"}`}>
      <EnteteReglages titre={titre} mention={mention}>
        {estProprietaire && !traverseeLectureSeule ? "Vos coordonnées, vos structures et ce qui part à vos locataires." : "Vos coordonnées pour les baux, quittances et états des lieux."}
      </EnteteReglages>

      {/* 24/09 : l'ordre « à compléter » ne s'adresse qu'à qui peut compléter.
          L'agent en lecture seule lit ce qui manque, et qui peut le faire. */}
      {manquants.length > 0 &&
        (responsable ? (
          <div className="border-l-[3px] border-l-warning bg-warning-soft p-3">
            <p className="text-sm text-warning-soft-foreground">
              Avant de générer vos documents : renseignez {manquants.join(", ")}.
            </p>
          </div>
        ) : (
          // 25/09 : une alerte est une obligation non tenue — pas pour qui ne
          // peut pas la tenir. L'agent lit ce qui manque, en mention neutre.
          <p className="mesure-lecture text-sm text-muted-foreground">
            Fiche incomplète : {manquants.join(", ")} — à renseigner par un
            responsable de l’organisation.
          </p>
        ))}

      {retour === "nouveau-lot" && estProprietaire && responsable && <div className="rounded-xl border bg-card p-4 text-sm">
        <p>Complétez et enregistrez votre profil pour reprendre l’ajout de votre logement.</p>
        <Link href={`${base}/parc/nouveau`} className="mt-2 inline-flex min-h-11 items-center font-semibold underline">Reprendre la création du lot →</Link>
      </div>}
      {retourAuBail && <Link href={retourAuBail} className="inline-flex min-h-11 items-center font-semibold underline">Revenir au bail</Link>}
      <div className={!estProprietaire ? "loc-carte" : responsable ? "min-w-0" : "loc-carte min-w-0"}>
        {!estProprietaire && <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">Identité</h2>
          {!responsable && <span className="puce puce-grise">lecture seule</span>}
        </div>}
        {!responsable && (
          <p className="mesure-lecture mb-4 text-sm text-muted-foreground">
            Demandez à un responsable de l’organisation de modifier ces
            informations.
          </p>
        )}
        <FormulaireProfilOrganisation
          orgId={orgId}
          organisation={profil}
          lectureSeule={!responsable}
          estProprietaire={estProprietaire}
          envoisProposes={{ avis: envoisOuverts.avis_echeance, relances: envoisOuverts.relance_loyer }}
        />
      </div>

      {/* Le propriétaire lit ses repères à la suite du formulaire ; l'agence garde ses deux volets. */}
      <div className={estProprietaire ? styles.colonnes : "contents"}>
      {estProprietaire && !traverseeLectureSeule && <div className={styles.pile}>
        <Suspense fallback={null}><VosStructures supabase={supabase} orgId={orgId} base={base} /></Suspense>
        <Suspense fallback={null}><SecuriteEtDonnees supabase={supabase} /></Suspense>
      </div>}
      <div className={estProprietaire ? styles.pile : "contents"}>
      {estProprietaire && !traverseeLectureSeule && <><CeQueThiraSignale base={base} /><EncartLancement /></>}
      {/* Audit du 10/12 (ESP-16) : volet fermé pour tous. Ouvert d'office chez l'agence, il plaçait un message
          commercial au premier plan d'une page de réglages. Décision du dirigeant (10/12) : « cache le
          "parrainage" » à l'agent — le parrainage engage l'agence, c'est l'affaire de son administrateur. */}
      {role !== "agent" && (
      <details className="loc-carte">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Parrainage{erreurParrainages ? "" : ` — ${filleuls} filleul${filleuls > 1 ? "s" : ""}`}</summary>
        <div className="mt-4">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">Parrainage</h2>
          {!erreurParrainages && (
            <span className="mono-discret">
              {filleuls} filleul{filleuls > 1 ? "s" : ""}
            </span>
          )}
        </div>
        {/* Décision du porteur (30/09) : le parrainage est réactivé — un mois
            offert au parrain à la conversion de chaque filleul ; rien de plus
            pour le filleul. Même phrase pour toutes les organisations. */}
        {/* Décision du dirigeant du 07/12/2026 : pendant le lancement, aucune promesse de mois offert (lib/lancement.ts). */}
        <p className="mb-1 text-sm font-semibold">{LANCEMENT_GRATUIT ? PROMESSE_PARRAIN_LANCEMENT : PROMESSE_PARRAIN}</p>
        <p className="mesure-lecture mb-3 text-sm text-muted-foreground">
          {LANCEMENT_GRATUIT ? PARRAINAGE_LANCEMENT : PARRAINAGE_PROGRAMME}
        </p>
        {suiviIllisible && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            Le suivi des récompenses n’a pas pu être lu : rechargez la page. Votre code et votre lien de parrainage
            restent valables.
          </p>
        )}
        {!suiviIllisible && filleuls > 0 && (
          <p className="mb-3 text-sm">
            Récompenses : {recompensesObtenues} obtenue{recompensesObtenues > 1 ? "s" : ""}
            {"\u00a0· "}
            {recompensesEnCours} en cours
            {"\u00a0· "}
            {filleulsAConvertir} filleul{filleulsAConvertir > 1 ? "s" : ""} pas encore
            converti{filleulsAConvertir > 1 ? "s" : ""}
          </p>
        )}
        {!suiviIllisible && mesAvantages.length > 0 && (
          <ul className="mb-3 space-y-1">
            {mesAvantages.map((a, i) => (
              <li key={i} className="ligne-info">
                <span>{libelleAvantage(a, (cents) => eur(cents / 100))}</span>
                <span
                  className={`puce ${
                    a.etat === "applique"
                      ? "puce-loue"
                      : a.etat === "a_appliquer"
                        ? "puce-prep"
                        : "puce-grise"
                  }`}
                >
                  {a.etat === "applique"
                    ? "acquis"
                    : a.etat === "a_appliquer"
                      ? "en cours"
                      : "sans objet"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {/* Deux colonnes seulement s'il y a deux entrées (24/09) : seule, la
            ligne « Votre code » s'arrêtait à mi-carte, filet coupé. */}
        <dl className={`grid gap-x-8 ${monParrain ? "sm:grid-cols-2" : ""}`}>
          <div className="ligne-info">
            <dt className="text-muted-foreground">Votre code</dt>
            <dd className="montant font-semibold tracking-wider">{codeParrainage ?? "—"}</dd>
          </div>
          {monParrain && (
            <div className="ligne-info">
              <dt className="text-muted-foreground">Votre parrain</dt>
              <dd className="font-medium">{monParrain}</dd>
            </div>
          )}
        </dl>
        {lienParrainage && (
          <div className="mt-3 space-y-2">
            {/* Le lien reste visible ; sur téléphone il se coupe au « ? »
                plutôt qu'au milieu de « parrain » (24/09), et les gestes
                « Copier » / « Partager » sont juste dessous. */}
            <p className="text-[length:var(--pas-mention)] text-muted-foreground">
              Lien à partager :{" "}
              <code className="text-[var(--corps)] [overflow-wrap:anywhere]">
                {lienParrainage.split("?")[0]}
                {lienParrainage.includes("?") && (
                  <>
                    <wbr />?{lienParrainage.split("?").slice(1).join("?")}
                  </>
                )}
              </code>
            </p>
            <BoutonsLienParrainage lien={lienParrainage} />
          </div>
        )}
      </div>
      </details>
      )}

      <details className="loc-carte" open={!estProprietaire || undefined}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold">Signature préenregistrée (facultatif)</summary>
        <div className="mt-4">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">Signature préenregistrée</h2>
          {!responsable && <span className="puce puce-grise">lecture seule</span>}
        </div>
        <p className="mesure-lecture mb-4 text-sm text-muted-foreground">
          Apposée sur les documents que vous émettez seul — quittances, reçus,
          courriers. Jamais sur un bail ni un état des lieux : là, chacun signe.
        </p>
        {roleMetier ? <FormulaireSignature
          orgId={orgId}
          apercu={apercuSignature}
          lectureSeule={!responsable}
        /> : <p className="rounded-lg bg-muted p-4 text-sm">La signature reste sous le contrôle du responsable de cette organisation. L’accès de supervision ne permet ni de la remplacer ni de l’apposer sur de nouveaux documents.</p>}
      </div>
      </details>
      </div>
      </div>
    </main>
  );
}
