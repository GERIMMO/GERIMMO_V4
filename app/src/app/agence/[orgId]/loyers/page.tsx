import { InfoContextuelle } from "@/components/info-contextuelle";
import { estReprisAuDecompte, ventilerLoyersMensuels } from "@/lib/loyers-parc-mois";
import { LIBELLE_REPRIS_AU_DECOMPTE } from "@/lib/libelle-decompte-depart";
import { LienDecompteDepart } from "@/components/lien-decompte-depart";
import { PageFinances } from "@/components/page-finances";
import { marquerDecomptesDepart } from "@/lib/decomptes-depart";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { verifierAccesEspace } from "@/lib/espace";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import { chargerQuittancementDuMois, marquerPlansApurement, marquerRetards } from "@/lib/quittancement-du-mois";
import { chargerRetardsARelancer, resteDuMois, type RetardBail, type RetardsARelancer } from "@/lib/retards-a-relancer";
import { gesteImpayeSelonPlan } from "@/lib/paliers-reception-loyer";
import { jourEnLettres } from "@/lib/delai-retractation";
import { aujourdhuiParis, eur, moisEnFrancais } from "@/lib/ged";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QuittancementMois } from "../comptabilite/quittancement-mois";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";

// L'onglet dit l'écran, comme ses voisins (24/09 : il n'affichait que
// « Gerimmo »).
export async function generateMetadata({ params }: { params: Promise<{ orgId: string }> }) {
  const { estProprietaire } = await verifierAccesEspace((await params).orgId);
  return { title: `${estProprietaire ? "Finances" : "Loyers & charges"} — ${MARQUE.nom}` };
}

/**
 * LOYERS & CHARGES — l'écran du mois (refonte v4, phase D, validée le 19/09).
 *
 * Ce que chaque locataire doit ce mois-ci, ce qui est encaissé, ce qui reste,
 * et les gestes : encaisser, envoyer les quittances, relancer. C'est l'écran
 * qu'ouvre un gérant le 5 du mois. La comptabilité — journal, écritures,
 * clôture, rapports — vit sur son propre écran ; elle n'a plus à porter le
 * quittancement au milieu du livre.
 *
 * Même portée que la comptabilité : l'agent y lit son portefeuille, l'admin
 * et le propriétaire tout.
 */
export default async function PageLoyers({ params, searchParams }: PageProps<"/agence/[orgId]/loyers">) {
  const { orgId } = await params;
  const { supabase, user, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  if (estProprietaire) return <PageFinances orgId={orgId} recherche={await searchParams} />;
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04) : un portefeuille illisible n'est pas un portefeuille vide. On s'arrête avant
  // toute lecture et tout agrégat ; le refus reste fermé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="finances" titre="Loyers & charges" reessayer={`${base}/loyers`} />;
  }
  const dansPortefeuille = (lotId: string | null | undefined) =>
    !portefeuille || (lotId != null && portefeuille.has(lotId));
  const quittancement = await chargerQuittancementDuMois(supabase, orgId, dansPortefeuille);
  const { mois, error } = quittancement;
  // Phase 3, lot 44 (reprise, C65) : chaque terme non couvert porte l'état du plan d'apurement de son bail. Sous plan en
  // cours, les relances sont suspendues et le bail refuse d'enregistrer une relance datée de l'activation ou après : la
  // page ne compte plus ce terme « à relancer » et mène au plan au lieu d'inviter à « Relancer sur le bail ».
  const lignes = error ? quittancement.lignes : await marquerDecomptesDepart(
    supabase,
    orgId,
    await marquerRetards(supabase, await marquerPlansApurement(supabase, orgId, quittancement.lignes)),
  );

  const loyers = ventilerLoyersMensuels(lignes);
  const appele = loyers?.attendu ?? 0;
  const recu = loyers?.recu ?? 0;
  // Baux clôturés (30/11/2026) : le mois porte aussi les termes des baux clôturés. Un terme resté dû d'un bail dont le
  // décompte de départ est finalisé (« repris au décompte ») reste compté dans l'appelé, mais il n'est plus réclamé comme
  // loyer : il n'est ni « à relancer » ni listé parmi les retards à suivre.
  const nonCouverts = lignes.filter((l) => Number(l.montant_couvert) < Number(l.montant_du));
  const reprisAuDecompte = nonCouverts.filter(estReprisAuDecompte);
  const resteRepris = loyers?.reprisAuDecompte ?? 0;
  const mentionRepris = resteRepris > 0
    ? `${eur(resteRepris)} repris au décompte de départ (${reprisAuDecompte.length} terme${reprisAuDecompte.length > 1 ? "s" : ""})`
    : null;
  const bauxRepris = [...new Map(reprisAuDecompte.map(l => [l.bail_id, l])).values()];
  const nbRegles = lignes.length - nonCouverts.length;
  // Audit « concurrent hostile » du 01/12/2026 : la tuile rouge disait « 700 € restant dus · 1 locataire à relancer »
  // pour un terme « À échoir », pendant que la dette réellement échue (400 € de novembre) n'était qu'une « dette
  // antérieure » plus bas. Le mois se lit désormais en sommes (appelé, couvert, à échoir) ; ce qui est à relancer — les
  // seuls termes échus et non couverts, tous mois confondus — a son bloc daté, au-dessus du tableau.
  const jour = aujourdhuiParis();
  const resteMois = resteDuMois(lignes);
  const retards: RetardsARelancer = error ? { erreur: true } : await chargerRetardsARelancer(supabase, orgId, lignes, jour);
  // Un mois sans appel n'est pas un mois réussi : rien n'était dû. Les tuiles
  // restent neutres (24/09).
  const moisVide = lignes.length === 0;
  // Un seul mot par rôle pour la même destination, celui du menu et du titre
  // de /parc : « Mes lots » pour le propriétaire, « Mon portefeuille » pour
  // l'agent — jamais « le parc » qu'ils ne lisent nulle part (24/09).
  const libelleParc = estProprietaire
    ? "Ouvrir mes lots"
    : role === "agent"
      ? "Ouvrir mon portefeuille"
      : "Ouvrir le parc";

  return (
    <main className="mx-auto w-full max-w-5xl space-y-[1.125rem] p-4 sm:p-7">
      <div>
        {/* La marge sous l'en-tête est celle de `.entete-page`, commune à
            l'espace : plus de mb-4 / mb-6 posés page par page (24/09). */}
        <div className="entete-page">
          <TitreEcran rubrique="finances">Loyers &amp; charges</TitreEcran>
          <span className="mono-discret">
            {portefeuille ? "Mon portefeuille · " : ""}
            {moisEnFrancais(mois)}
          </span>
        </div>
        {/* Lot C du visuel (17/12) : les deux passages vers la comptabilité et le parc sont des boutons secondaires (sans
            flèche), comme les autres gestes de l'espace ; avant, deux textes bleus dont un seul fléché. */}
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`${base}/comptabilite`} className="btn-secondaire">
            {estProprietaire ? "Ouvrir le livre recettes-dépenses" : role === "agent" ? "Écritures & rapports de gestion" : "Ouvrir la comptabilité"}
          </Link>
          <div className="flex flex-wrap items-center gap-x-1">
            <Link href={`${base}/parc`} className="btn-secondaire">{libelleParc}</Link>
            <InfoContextuelle libelle="Où gérer les charges ?">
              Saisissez les appels de charges sur la fiche du lot et la régularisation annuelle sur la fiche du bail.
            </InfoContextuelle>
          </div>
        </div>
      </div>

      {error || !loyers ? (
        <Card>
          <CardContent className="pt-5">
            <p className="err mb-0" role="alert">
              Impossible de lire le quittancement du mois — ce n&rsquo;est pas un mois sans
              appels de loyer, c&rsquo;est une lecture qui a échoué. Les encaissements restent
              accessibles depuis chaque bail.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Les tuiles de la charte (`.kpi`), comme la Comptabilité et la
              fiche bail : un seul dessin de chiffres dans l'espace (24/09). La
              couleur dit ce qu'on compte ; un mois sans appel reste neutre. Le
              mois est déjà dans la mention d'en-tête : « Appelé ce mois » ne se
              plie plus sur trois lignes au téléphone. */}
          <section className="grille-kpi" aria-label="Le mois en chiffres">
            <div className={`kpi ${moisVide ? "" : "bleu"}`}>
              {/* Le vocabulaire du bailleur, pas celui du comptable (27/09) :
                  « appel », « terme » deviennent « demandé », « loyer ». */}
              <span className="eyebrow">{estProprietaire ? "Demandé ce mois" : "Appelé ce mois"}</span>
              <span className="chiffre montant mt-1 block">{eur(appele)}</span>
              <span className="block text-xs text-muted-foreground">
                {estProprietaire
                  ? `${lignes.length} loyer${lignes.length > 1 ? "s" : ""}`
                  : `${lignes.length} terme${lignes.length > 1 ? "s" : ""} de loyer — ${lignes.length > 1 ? "les loyers demandés" : "le loyer demandé"} pour ce mois`}
              </span>
            </div>
            <div className={`kpi ${moisVide ? "" : "vert"}`}>
              {/* Audit visuel du 15/12/2026 : « la période » ne disait pas laquelle. La tuile compte ce qui couvre les termes
                  du mois, comme sa voisine « À encaisser sur … » ; un règlement imputé à un mois plus ancien compte sur
                  ce mois-là (le fil d'activité et le livre, eux, datent l'encaissement). */}
              <span className="eyebrow">Reçu sur {moisEnFrancais(mois)}</span>
              <span className="chiffre montant mt-1 block">{eur(recu)}</span>
              <span className="block text-xs text-muted-foreground">
                {moisVide
                  ? estProprietaire
                    ? "aucun loyer ce mois-ci"
                    : "aucun terme ce mois-ci"
                  : `${nbRegles} sur ${lignes.length} réglé${nbRegles > 1 ? "s" : ""} en entier`}
              </span>
            </div>
            {/* Audit du 01/12/2026 : ce que le mois attend encore, sans aucun mot de relance. La part déjà échue de ce
                mois est comptée dans les retards, plus bas ; un terme repris au décompte n'est plus réclamé comme loyer. */}
            <div className={`kpi ${resteMois.aEchoir > 0 ? "or" : ""}`}>
              <span className="eyebrow">À échoir</span>
              <span className="chiffre montant mt-1 block">{eur(resteMois.aEchoir / 100)}</span>
              <span className="block text-xs text-muted-foreground">
                {moisVide
                  ? "rien n’était dû"
                  : [
                      resteMois.termesAEchoir > 0
                        ? `${resteMois.termesAEchoir} terme${resteMois.termesAEchoir > 1 ? "s" : ""} dont l’échéance n’est pas encore passée`
                        : "aucun terme de ce mois en attente de son échéance",
                      resteMois.echu > 0 && `${eur(resteMois.echu / 100)} de ce mois déjà échus : voir les retards`,
                      resteMois.aVerifier > 0 && `${eur(resteMois.aVerifier / 100)} dont l’échéance n’a pas pu être lue`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </span>
            </div>
            {/* Audit du 10/12 (ECR-08) : la tuile ne compte que les termes du mois. Sans période, elle côtoyait le total
                des retards (tous mois confondus) sans dire pourquoi les deux montants diffèrent. */}
            {loyers && !moisVide && <div className="kpi">
              <span className="eyebrow">À encaisser sur {moisEnFrancais(mois)}</span>
              <span className="chiffre montant mt-1 block">{eur(loyers.aEncaisser)}</span>
              {!retards.erreur && retards.total > 0 && <a className="inline-flex min-h-11 items-center gap-1 text-xs underline" href="#titre-retards">
                Ce mois seulement · retards de tous les mois plus bas
              </a>}
              {resteRepris > 0 && <a className="inline-flex min-h-11 items-center gap-1 text-xs underline" href="#decomptes-du-mois">
                {LIBELLE_REPRIS_AU_DECOMPTE} · {eur(resteRepris)}
              </a>}
            </div>}
          </section>

          {mentionRepris && <section id="decomptes-du-mois" className="scroll-mt-24 text-sm text-muted-foreground" data-repris-au-decompte>
            <p>{mentionRepris}. Ces montants se suivent dans les décomptes de départ.</p>
            <ul>{bauxRepris.map((l) => <li key={l.bail_id}>
              {l.decompte_document_id ? <>
                <span>{l.lot_nom} · </span><LienDecompteDepart base={base} documentId={l.decompte_document_id} />
              </> : <Link className="inline-flex min-h-11 items-center underline underline-offset-2" href={`${base}/baux/${l.bail_id}#restitution`}>
                Décompte de départ · {l.lot_nom}
              </Link>}
            </li>)}</ul>
          </section>}

          {/* Les retards, datés, avant le tableau du mois : ce qui est à relancer se lit avant ce qui est à encaisser. */}
          {!moisVide && <BlocRetards retards={retards} jour={jour} base={base} />}

          {!moisVide ? (
            // L'en-tête et le corps viennent du composant, posés directement
            // dans la carte comme ceux des cartes voisines (24/09).
            <Card>
              <QuittancementMois
                orgId={orgId}
                mois={mois}
                moisLabel={moisEnFrancais(mois)}
                lignes={lignes}
                proprietaire={estProprietaire}
              />
            </Card>
          ) : (
            // Même gabarit que les autres cartes de l'écran (CardHeader /
            // CardTitle) : plus de titre dans un CardContent « pt-5 » et de
            // bande vide au-dessus (24/09).
            <Card>
              <CardHeader>
                <CardTitle>
                  {estProprietaire ? "Aucun loyer à percevoir ce mois-ci" : "Aucun appel de loyer ce mois-ci"}
                </CardTitle>
                <CardDescription>
                  {estProprietaire
                    ? "Le loyer du mois est calculé seul le 1ᵉʳ pour chaque bail en cours ; sans bail en cours, il n’y a rien à percevoir."
                    : "Le cycle mensuel crée les appels le 1ᵉʳ du mois pour chaque bail actif ; sans bail actif, il n’y a rien à quittancer."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* L'état vide mène au geste qui le remplit : un bail se crée
                    depuis la fiche d'un lot. */}
                <Link
                  href={`${base}/parc`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {libelleParc}
                </Link>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </main>
  );
}

/** « novembre 2026 (échéance du 5 novembre 2026) » ; au-delà de trois termes, le plus ancien et le nombre. */
function termesDuRetard(retard: RetardBail): string {
  const terme = (t: RetardBail["termes"][number]) => `${moisEnFrancais(t.periode)} (échéance du ${jourEnLettres(t.date_echeance)})`;
  if (retard.termes.length <= 3) return retard.termes.map(terme).join(", ");
  return `${retard.termes.length} termes, depuis ${terme(retard.termes[0])}`;
}

/**
 * RETARDS À RELANCER (audit du 01/12/2026) — daté, au-dessus du tableau du mois. Seuls les termes échus et non couverts
 * des baux du mois, tous mois confondus (`chargerRetardsARelancer`). Un bail sous plan d'apurement en cours mène au plan
 * (relances suspendues) ; plans illisibles, aucune relance n'est proposée (phase 3, lot 44, C65). Une lecture en échec est
 * dite comme telle.
 */
function BlocRetards({
  retards,
  jour,
  base,
}: {
  retards: RetardsARelancer;
  jour: string;
  base: string;
}) {
  const baux = retards.erreur ? [] : retards.baux;
  const sousPlan = baux.filter((b) => b.plan_apurement === "en_cours").length;
  const planIllisible = baux.some((b) => b.plan_apurement === "illisible");
  const aRelancer = baux.filter((b) => b.plan_apurement === "aucun").length;
  return (
    <section data-retards-a-relancer aria-labelledby="titre-retards">
      <Card>
        <CardHeader>
          {/* Niveau 2, comme le tableau du mois : la page ne porte qu'un h1. Un bail sous plan n'est pas « à relancer ». */}
          <CardTitle id="titre-retards" role="heading" aria-level={2}>
            {sousPlan > 0 || planIllisible ? "Retards de paiement" : "Retards à relancer"}
          </CardTitle>
          <CardDescription>
            Au {jourEnLettres(jour)} : les loyers dont l’échéance est passée et qui restent à régler, tous mois
            confondus, pour les baux du tableau ci-dessous. La relance se consigne sur le bail — elle vaut preuve.
            {sousPlan > 0 && <> Sous un plan d’apurement en cours, les relances sont suspendues jusqu’à sa fin (dette soldée, plan caduc ou annulé).</>}
            {planIllisible && <> Impossible de vérifier les plans d’apurement : aucune relance n’est proposée ici.</>}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {retards.erreur ? (
            <p className="err mb-0" role="alert">
              Impossible de vérifier les retards de paiement pour le moment : aucune relance n’est proposée ici. Les
              loyers de chaque bail restent consultables depuis le bail.
            </p>
          ) : baux.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun loyer échu ne reste à régler au {jourEnLettres(jour)}.</p>
          ) : (
            <>
              <p className="text-sm font-medium" data-total-retards>
                {[
                  `${eur(retards.total / 100)} échus et non réglés`,
                  aRelancer > 0 && `${aRelancer} locataire${aRelancer > 1 ? "s" : ""} à relancer`,
                  sousPlan > 0 && `${sousPlan} sous plan d’apurement`,
                  planIllisible && "plans d’apurement à vérifier",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <ul className="divide-y divide-border">
                {baux.map((b) => {
                  const geste = gesteImpayeSelonPlan(b.plan_apurement);
                  return (
                    <li key={b.bail_id}>
                      {/* Tout le rang mène au bail (retour du 24/09 : « je veux que tout le carré soit cliquable »). */}
                      <Link
                        href={`${base}/baux/${b.bail_id}${geste.ancre}`}
                        className="-mx-2 flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 hover:bg-[var(--survol)]"
                      >
                        <span className="min-w-0">
                          <span className="block font-medium">{b.locataire ?? "Locataire"}</span>
                          <span className="block text-xs text-muted-foreground">
                            {b.lot_nom ? `${b.lot_nom} · ` : ""}
                            {eur(b.reste / 100)} échus : {termesDuRetard(b)}
                            {geste.detail ? ` · ${geste.detail}` : ""}
                          </span>
                        </span>
                        <span className="lien-discret">{geste.libelle}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
