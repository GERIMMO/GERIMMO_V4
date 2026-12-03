import { deElide } from "@/lib/elision";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { notFound } from "next/navigation";
import { verifierAccesEspace } from "@/lib/espace";
import { eur, formaterDate, moisEnFrancais } from "@/lib/ged";
import { initiales, nomComplet } from "@/lib/roles-personnes";
import { buttonVariants } from "@/components/ui/button";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import { baseEspace } from "@/lib/racine-espace";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { TAILLE_PAQUET_IDENTIFIANTS } from "@/lib/lectures-fiscales";

export const metadata = { title: "Mandats & versements — Gerimmo" };

// Mandats & versements (maquette v6, admin d'agence) : chaque mandat actif avec
// son mandant, ses lots, son dernier rapport de gestion et l'état du
// versement. Les gestes (générer, envoyer, verser) restent sur la fiche du
// mandant — cette page est la tour de contrôle.
export default async function PageMandats(props: PageProps<"/agence/[orgId]/mandats">) {
  const { orgId } = await props.params;
  const { supabase, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  if (estProprietaire || role !== "admin_agence") notFound();

  // Audit du 02/12/2026 (PA-VOLUME-06) : le plafond de 1 000 lignes de l'API coupe sans le dire. Les lignes de mandat
  // (une par lot sous mandat) et les rapports (un par mandat et par mois) le dépassent vite ; la lecture des personnes
  // portait sur TOUTES les fiches de l'agence (locataires compris) pour n'en nommer que les mandants. Coupées, elles
  // faisaient mentir l'écran : moins de lots qu'en réalité, un mandant sans nom, « aucun rapport » pour un mandat dont le
  // dernier rapport tombait après la 1 000ᵉ ligne. Les trois listes se lisent en entier, page par page (ordre stable,
  // compte exact vérifié) ; les mandants se lisent par identifiants, par paquets.
  const [
    { data: mandats, error: e1 },
    { data: lignes, error: e2 },
    { data: rapports, error: e3 },
  ] = await Promise.all([
    lireToutEnReponse<{ id: string; person_id: string; etat: string; date_debut: string | null }>(
      (debut, fin) => supabase.from("mandats").select("id, person_id, etat, date_debut", { count: "exact" })
        .eq("organization_id", orgId).in("etat", ["actif", "preavis", "a_signer"])
        .order("created_at").order("id").range(debut, fin),
      (m) => m.id
    ),
    lireToutEnReponse<{ id: string; mandat_id: string }>(
      (debut, fin) => supabase.from("mandat_lignes").select("id, mandat_id", { count: "exact" })
        .eq("organization_id", orgId).is("date_fin", null).order("id").range(debut, fin),
      (l) => l.id
    ),
    // Le plus récent d'abord : le premier rapport rencontré pour un mandat est son dernier.
    lireToutEnReponse<{
      id: string; mandat_id: string; mois: string; net: number | null;
      envoye_le: string | null; versement_montant: number | null; versement_date: string | null;
    }>(
      (debut, fin) => supabase.from("rapports_gestion")
        .select("id, mandat_id, mois, net, envoye_le, versement_montant, versement_date", { count: "exact" })
        .eq("organization_id", orgId).order("mois", { ascending: false }).order("id").range(debut, fin),
      (r) => r.id
    ),
  ]);
  const idsMandants = [...new Set((mandats ?? []).map((m) => m.person_id))];
  const personnes: { id: string; nom: string; prenom: string | null }[] = [];
  let e4: unknown = null;
  for (let i = 0; i < idsMandants.length && !e4; i += TAILLE_PAQUET_IDENTIFIANTS) {
    const { data, error } = await supabase
      .from("persons")
      .select("id, nom, prenom")
      .eq("organization_id", orgId)
      .in("id", idsMandants.slice(i, i + TAILLE_PAQUET_IDENTIFIANTS));
    if (error) e4 = error;
    else personnes.push(...((data ?? []) as { id: string; nom: string; prenom: string | null }[]));
  }
  // Un échec de lecture ne doit pas se déguiser en « aucun mandat » (audit
  // 09/09). Il était rendu dans .vide — la classe de l'ÉTAT VIDE, centrée et
  // grisée : l'échec ressemblait exactement à ce qu'il n'était pas.
  const lecturesEnEchec = [
    e1 && "les mandats",
    e2 && "les lots sous mandat",
    e3 && "les rapports de gestion",
    e4 && "les mandants",
  ].filter((x): x is string => Boolean(x));
  if (lecturesEnEchec.length > 0) {
    return (
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
        <div className="entete-page">
          <TitreEcran rubrique="finances">Mandats &amp; versements</TitreEcran>
        </div>
        <div className="err" role="alert">
          <p className="font-medium">
            {lecturesEnEchec.length > 1
              ? "Plusieurs lectures ont échoué"
              : "Une lecture a échoué"}{" "}
            : {lecturesEnEchec.join(", ")}.
          </p>
          <p className="mt-1">
            Ce n’est pas une agence sans mandat : c’est la lecture qui n’a pas
            abouti. Rechargez la page dans un instant — et n’en concluez rien
            sur les versements en attente.
          </p>
        </div>
      </main>
    );
  }

  const noms = new Map(personnes.map((p) => [p.id, p]));
  const lotsParMandat = new Map<string, number>();
  for (const l of (lignes ?? []) as { mandat_id: string }[]) {
    lotsParMandat.set(l.mandat_id, (lotsParMandat.get(l.mandat_id) ?? 0) + 1);
  }
  const dernierRapport = new Map<
    string,
    { mois: string; net: number | null; envoye_le: string | null;
      versement_montant: number | null; versement_date: string | null }
  >();
  for (const r of (rapports ?? []) as {
    mandat_id: string; mois: string; net: number | null;
    envoye_le: string | null; versement_montant: number | null; versement_date: string | null;
  }[]) {
    if (!dernierRapport.has(r.mandat_id)) dernierRapport.set(r.mandat_id, r);
  }
  // Les états s'affichent en français, jamais en valeur d'enum (audit 09/09)
  const ETATS_MANDAT: Record<string, string> = {
    a_signer: "à signer",
    preavis: "préavis",
  };
  const liste = ((mandats ?? []) as {
    id: string; person_id: string; etat: string; date_debut: string | null;
  }[]);
  // Rapport envoyé sans versement : c'est l'attente qui coûte la confiance
  const enAttenteVersement = liste.filter((m) => {
    const r = dernierRapport.get(m.id);
    return r && r.envoye_le && !r.versement_date;
  }).length;

  // Colonne en max-w-5xl, comme Personnes, Artisans, Incidents ou Alertes :
  // en 4xl, la liste changeait de largeur d'un écran à l'autre (24/09).
  return (
    <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
      <div className="entete-page">
        <TitreEcran rubrique="finances">Mandats &amp; versements</TitreEcran>
        {/* La requête écarte les mandats résiliés : dire « en cours », sinon
            le compte de tête se lit comme le nombre de mandats de l'agence. */}
        <span className="mono-discret">
          {liste.length} mandat{liste.length > 1 ? "s" : ""} en cours
        </span>
      </div>
      {/* Une seule explication, en tête (24/09) : le pied la répétait, avec
          une date de décision interne et un « le mandant reçoit » sans objet. */}
      <p className="mb-6 max-w-3xl text-sm text-muted-foreground">
        Un rang par propriétaire qui vous confie ses lots : son dernier rapport de
        gestion et l&apos;état du versement. Pour générer un rapport, l&apos;envoyer
        ou enregistrer un versement, ouvrez sa fiche. Le propriétaire reçoit son
        rapport <span className="whitespace-nowrap">par e-mail</span> : il n&apos;a
        pas d&apos;accès à l&apos;application.
      </p>

      {enAttenteVersement > 0 && (
        <div
          className="mb-4 border-l-[3px] border-l-warning bg-warning-soft p-3 text-sm text-warning-soft-foreground"
          role="status"
        >
          {/* Le compte porte sur le DERNIER rapport de chaque mandat — c'est
              exactement ce que les puces « versement attendu » montrent plus
              bas. « n rapports envoyés » laissait croire à un total de
              rapports, et les deux chiffres ne se recoupaient pas. */}
          <b className="font-semibold">
            {enAttenteVersement} mandat{enAttenteVersement > 1 ? "s" : ""} dont le dernier
            rapport est envoyé sans versement émis.
          </b>{" "}
          <span>
            Le propriétaire a reçu son compte rendu et attend son argent : c&apos;est le
            versement qui clôt le mois.
          </span>
        </div>
      )}

      {liste.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">Aucun mandat en cours</p>
          <p className="explication">
            Un mandat de gestion lie l&apos;agence à un propriétaire bailleur : c&apos;est
            lui qui ouvre les rapports de gestion et les versements. Pour en créer
            un, ouvrez la fiche du propriétaire dans Personnes, puis la carte
            « Mandats de gestion ».
          </p>
          {/* L'état vide mène là où le mandat se crée (24/09). */}
          <span className="geste">
            <Link
              href={`${base}/personnes`}
              className={buttonVariants({ variant: "outline" })}
            >
              Ouvrir Personnes
              <IndicateurLien />
            </Link>
          </span>
        </div>
      ) : (
        <div className="colonne-liste">
          {liste.map((m) => {
            const p = noms.get(m.person_id);
            const r = dernierRapport.get(m.id);
            const nbLots = lotsParMandat.get(m.id) ?? 0;
            return (
              // Tout le rang mène à la fiche du mandant, comme dans Personnes :
              // seul le bouton « Fiche mandant » était un lien, le reste du rang
              // promettait un clic au survol sans rien ouvrir (24/09).
              <Link
                key={m.id}
                href={`${base}/personnes/${m.person_id}`}
                className="rang"
              >
                <span aria-hidden className="avatar">
                  {p ? initiales(p.nom, p.prenom) : "◇"}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{p ? nomComplet(p) : "Mandant"}</b>
                  {/* Lots et date sur leur propre ligne, sans troncature : dans le
                      nom tronqué, la date disparaissait au téléphone (24/09). */}
                  <span className="block text-xs text-muted-foreground">
                    {nbLots} lot{nbLots > 1 ? "s" : ""}
                    {m.date_debut ? ` · depuis le ${formaterDate(m.date_debut)}` : ""}
                  </span>
                  <span className="montant block text-xs text-muted-foreground">
                    {r
                      ? `Rapport ${deElide(moisEnFrancais(r.mois))} — ${
                          r.versement_date
                            ? `versé ${r.versement_montant != null ? eur(Number(r.versement_montant)) : ""} le ${formaterDate(r.versement_date)}`
                            : r.envoye_le
                              ? `validé le ${formaterDate(r.envoye_le)} · versement à émettre`
                              : "généré, à envoyer"
                        }`
                      : "Aucun rapport de gestion encore généré"}
                  </span>
                </span>
                {/* Indication, pas un second lien (pas de lien dans le lien).
                    Au téléphone, la flèche seule : le libellé prenait la place
                    du nom. Placée après les puces au bureau (sm:order-1). */}
                <span className="lien-discret shrink-0 sm:order-1">
                  <span className="max-sm:hidden">Fiche mandant&nbsp;</span>
                  <span aria-hidden>→</span>
                  <IndicateurLien />
                </span>
                {/* Au téléphone, les puces passent SOUS le nom (46 px = avatar
                    34 px + écart 12 px), comme dans Personnes. */}
                {(m.etat !== "actif" || (r && r.envoye_le && !r.versement_date)) && (
                  <span className="flex shrink-0 flex-wrap items-center gap-2 max-sm:basis-full max-sm:pl-[46px]">
                    {m.etat !== "actif" && (
                      <span className="puce puce-prep">{ETATS_MANDAT[m.etat] ?? "État du mandat à vérifier"}</span>
                    )}
                    {r && r.envoye_le && !r.versement_date && (
                      <span className="puce puce-encre">versement attendu</span>
                    )}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
