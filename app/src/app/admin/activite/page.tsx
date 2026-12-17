import Link from "next/link";
import { TitreEcran } from "@/components/titre-ecran";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { createClient } from "@/lib/supabase/server";
import { formaterDateHeureParis, formaterDateParis } from "@/lib/heure-paris";
import { libelleActionAudit } from "@/lib/libelles-journaux";
import { LIBELLES_PAGES, LIMITE_GRATUITE_COURRIELS, libelleRoleActivite, lireActivite, tauxDeRetour, type Activite } from "@/lib/activite";
import { LectureIndisponible } from "../lecture-indisponible";
import { MarqueTest } from "./marque-test";
import { nombreAffiche } from "@/lib/nombre-affiche";
import { AdresseEmail } from "@/components/adresse-email";

export const metadata = { title: "Activité" };
export const dynamic = "force-dynamic";

/** Le tableau de bord Web Analytics du projet sur Vercel (lecture seule ; aucune clé ici). */
const TABLEAU_VERCEL = "https://vercel.com/gerimmo/gerimmo-v4/analytics";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${nombreAffiche(n)} ${n > 1 ? motPluriel : mot}`;

/** Ambre à 80 % d'une limite, rouge à 100 %. */
function accentLimite(valeur: number, limite: number): string {
  return valeur >= limite ? "rouge" : valeur >= 0.8 * limite ? "or" : "";
}

/**
 * LE BLOC « ACTIVITÉ » (mission Thira, phase 4, 07/12/2026). Ce que fait la plateforme, en chiffres simples : les
 * inscriptions, les espaces actifs du mois, le retour des inscrits, les pages publiques vues, les e-mails envoyés face à
 * la limite gratuite du service d'envoi, et la dernière action de chaque compte. Les comptes marqués « test » par le
 * superviseur et les comptes de supervision sont retirés des chiffres. Lecture : `lire_activite()` (superviseur
 * seulement) ; une réponse illisible affiche « lecture indisponible », jamais zéro.
 */
export default async function PageActivite() {
  const db = await createClient();
  const { data: autorise, error: refus } = await db.rpc("is_super_admin");
  if (refus || autorise !== true) return <main><div className="entete-page"><TitreEcran rubrique="statistiques">Accès réservé à la supervision</TitreEcran></div></main>;
  const [lecture, permanent] = await Promise.all([db.rpc("lire_activite"), db.rpc("is_permanent_super_admin")]);
  const activite = lecture.error ? null : lireActivite(lecture.data);
  const modifiable = !permanent.error && permanent.data === true;
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-7">
      <div className="entete-page">
        <div className="flex flex-wrap items-center gap-x-1">
          <TitreEcran rubrique="statistiques">Activité</TitreEcran>
          <InfoContextuelle libelle="Comprendre ces chiffres">
            Les comptes de supervision et les comptes marqués « test » ne sont jamais comptés. Les définitions de chaque chiffre
            sont en bas de page.
          </InfoContextuelle>
        </div>
      </div>
      {activite === null ? <LectureIndisponible sujet="L’activité" retour="/admin/activite" /> : <Tableau activite={activite} modifiable={modifiable} />}
    </main>
  );
}

function Tableau({ activite: a, modifiable }: { activite: Activite; modifiable: boolean }) {
  const taux = tauxDeRetour(a.retour);
  const tuiles = [
    { titre: "Inscriptions", valeur: nombreAffiche(a.inscriptions.total), accent: "",
      detail: `${pluriel(a.inscriptions.trenteJours, "nouvelle")} en 30 jours · ${pluriel(a.inscriptions.proprietaires, "propriétaire")}, ${pluriel(a.inscriptions.agences, "agence")}` },
    { titre: "Actifs ce mois-ci", valeur: nombreAffiche(a.actifsMois), accent: "",
      detail: "espaces avec un loyer enregistré ou une quittance émise depuis le 1er du mois" },
    { titre: "Taux de retour", valeur: taux === null ? "—" : `${taux} %`, accent: "",
      detail: taux === null
        ? "pas encore mesurable : aucun espace actif le mois dernier"
        : `${a.retour.revenus} sur ${a.retour.eligibles} espace${a.retour.eligibles > 1 ? "s" : ""} actif${a.retour.eligibles > 1 ? "s" : ""} le mois dernier, encore actif${a.retour.revenus > 1 ? "s" : ""} ce mois-ci` },
    { titre: "Pages vues", valeur: nombreAffiche(a.pages.trenteJours), accent: "",
      detail: `sur 30 jours · ${nombreAffiche(a.pages.septJours)} sur 7 jours · ${nombreAffiche(a.pages.aujourdhui)} aujourd’hui` },
    // Lot E du visuel (15/12) : « E-MAILS CE MOIS- » / « CI » se coupait au trait d'union dans une tuile étroite.
    { titre: "E-mails du mois", valeur: `${nombreAffiche(a.courriels.mois)} / ${nombreAffiche(LIMITE_GRATUITE_COURRIELS.mois)}`,
      accent: accentLimite(a.courriels.mois, LIMITE_GRATUITE_COURRIELS.mois), detail: "limite gratuite du mois" },
    { titre: "E-mails aujourd’hui", valeur: `${nombreAffiche(a.courriels.aujourdhui)} / ${LIMITE_GRATUITE_COURRIELS.jour}`,
      accent: accentLimite(a.courriels.aujourdhui, LIMITE_GRATUITE_COURRIELS.jour), detail: "limite gratuite du jour" },
  ];
  const procheLimite = tuiles.some((t) => t.accent);
  return (
    <>
      <section aria-label="Chiffres de l’activité" className="grid grid-cols-2 gap-4 lg:grid-cols-3" data-activite={a.inscriptions.total}>
        {tuiles.map((t) => (
          <div key={t.titre} className={`kpi ${t.accent}`}>
            <span className="libelle-champ">{t.titre}</span>
            <div className="chiffre montant">{t.valeur}</div>
            <span className="mono-discret sans-majuscules">{t.detail}</span>
          </div>
        ))}
      </section>
      {procheLimite && (
        <p role="alert" className="err">
          Les e-mails approchent de la limite gratuite du service d’envoi. Au-delà, il refuse l’envoi et ne le garde pas :
          passez à l’offre supérieure avant d’atteindre la limite.
        </p>
      )}

      <section className="loc-carte space-y-3" aria-labelledby="titre-comptes-activite">
        <div className="entete-carte">
          <h2 id="titre-comptes-activite">Dernières actions par compte</h2>
          <span className="puce puce-encre">{pluriel(a.comptes.length, "compte")}</span>
        </div>
        <p className="text-sm text-[var(--texte-secondaire)]">
          Les 50 comptes les plus récemment actifs, du plus récent au plus ancien.
          {modifiable ? " « Marquer comme test » retire un compte des chiffres ; rien n’est supprimé et le compte ne voit aucune différence." : " Seul un superviseur permanent peut marquer un compte « test »."}
        </p>
        {a.comptes.length === 0 ? <p className="text-sm">Aucun compte pour le moment.</p> : (
          <ul className="divide-y divide-[var(--filet)]">
            {a.comptes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm" data-compte-activite={c.id}>
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link className="lien-discret [overflow-wrap:anywhere] font-semibold" href={`/admin/comptes/${c.id}`}><AdresseEmail adresse={c.email} /></Link>
                    {c.test && <span className="puce puce-prep">Test</span>}
                  </p>
                  <p>{libelleRoleActivite(c.role)}{c.espaces ? ` · ${c.espaces}` : ""}</p>
                  <p className="text-[var(--texte-secondaire)]">
                    {c.derniereAction ? <>Dernière action : {libelleActionAudit(c.derniereAction)}, le <span className="mono-discret">{formaterDateHeureParis(c.derniereActionLe)}</span></> : "Aucune action enregistrée"}
                    {" · "}Dernière connexion : <span className="mono-discret">{c.derniereConnexion ? formaterDateHeureParis(c.derniereConnexion) : "jamais"}</span>
                    {" · "}Inscrit le <span className="mono-discret">{formaterDateParis(c.creeLe)}</span>
                  </p>
                </div>
                <MarqueTest compte={c.id} email={c.email} test={c.test} modifiable={modifiable} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="loc-carte space-y-3" aria-labelledby="titre-comptes-test">
        <div className="entete-carte">
          <h2 id="titre-comptes-test">Comptes de test</h2>
          <span className="puce puce-encre">{pluriel(a.comptesTest.length, "compte")}</span>
        </div>
        {a.comptesTest.length === 0 ? (
          <p className="text-sm">Aucun compte n’est marqué « test » : tous les comptes sont comptés.</p>
        ) : (
          <ul className="divide-y divide-[var(--filet)]">
            {a.comptesTest.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm" data-compte-test={c.id}>
                <div className="min-w-0">
                  <Link className="lien-discret [overflow-wrap:anywhere] font-semibold" href={`/admin/comptes/${c.id}`}><AdresseEmail adresse={c.email} /></Link>
                  <p className="text-[var(--texte-secondaire)]">Marqué le <span className="mono-discret">{formaterDateHeureParis(c.modifieLe)}</span></p>
                </div>
                <MarqueTest compte={c.id} email={c.email} test modifiable={modifiable} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="loc-carte space-y-3" aria-labelledby="titre-pages-vues">
        <div className="entete-carte">
          <h2 id="titre-pages-vues">Pages publiques vues (30 jours)</h2>
          {a.pages.depuis && <span className="puce puce-encre">Compté depuis le {formaterDateParis(a.pages.depuis)}</span>}
        </div>
        {a.pages.detail.length === 0 ? <p className="text-sm">Aucune page vue enregistrée sur les 30 derniers jours.</p> : (
          <ul className="space-y-1 text-sm">
            {a.pages.detail.map((p) => (
              <li key={p.page} className="flex justify-between gap-3"><span>{LIBELLES_PAGES[p.page] ?? p.page}</span><span className="mono-discret">{nombreAffiche(p.vues)}</span></li>
            ))}
          </ul>
        )}
        <p className="text-sm text-[var(--texte-secondaire)]">
          Ce compteur est celui de la plateforme : il compte les pages du site public, sans cookie ni identifiant. La mesure
          d’audience de Vercel (visiteurs, pays, provenance) se lit dans son tableau de bord, une fois activée :{" "}
          <a className="lien-discret" href={TABLEAU_VERCEL} target="_blank" rel="noreferrer">ouvrir Vercel Analytics</a>.
        </p>
      </section>

      <details className="loc-carte text-sm" id="definitions">
        <summary className="cursor-pointer font-semibold">Comment ces chiffres sont calculés</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li><b>Inscriptions</b> : les espaces créés (un propriétaire ou une agence). Les locataires, garants et artisans invités ne sont pas des inscriptions.</li>
          <li><b>Actifs ce mois-ci</b> : les espaces qui ont enregistré au moins un loyer ou émis au moins une quittance depuis le 1er du mois (heure de Paris).</li>
          <li><b>Taux de retour</b> : la part des espaces actifs le mois précédent qui le sont encore ce mois-ci (même règle que « Actifs ce mois-ci »). Le mois en cours n’étant pas fini, le taux peut encore monter jusqu’à son dernier jour.</li>
          <li><b>Pages vues</b> : les pages du site public (accueil, tarifs, inscription, journal…), comptées par jour. Les écrans des espaces ne sont jamais comptés.</li>
          <li><b>E-mails</b> : les e-mails acceptés par le service d’envoi depuis le 1er du mois et depuis minuit, en temps universel comme le service. Les e-mails de connexion envoyés par le service d’authentification n’y figurent pas. Limites de l’offre gratuite relevées le {LIMITE_GRATUITE_COURRIELS.relevee_le} : {nombreAffiche(LIMITE_GRATUITE_COURRIELS.mois)} par mois, {LIMITE_GRATUITE_COURRIELS.jour} par jour.</li>
          <li><b>Comptes de test</b> : un espace dont tous les titulaires sont marqués « test » est retiré des chiffres. Les e-mails, eux, comptent toujours : ils sont réellement partis.</li>
        </ul>
        <p className="mt-3 text-[var(--texte-secondaire)]">Chiffres calculés le {formaterDateHeureParis(a.genereLe)}.</p>
      </details>
    </>
  );
}
