import { InfoContextuelle } from "@/components/info-contextuelle";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { aujourdhuiParis, eur, formaterDate } from "@/lib/ged";
import { TYPES_BAIL, chargesDuTermeEnCours, forfaitDuTermeEnCours, loyerDuTermeEnCours, type RevisionDuLoyer } from "@/lib/baux";
import { deElide } from "@/lib/elision";
import { verifierAccesEspaceLocataire } from "@/lib/espace";
import { buttonVariants } from "@/components/ui/button";
import { FenetreLotProvider, BoutonLot } from "@/components/fenetre-lot";
import { ConsultationDocument } from "../consultation-document";
import { CarteConge } from "./carte-conge";
import { aEchoue, LectureImpossible, PanneLecture } from "../panne-lecture";
import type { BailLocataire } from "../types";
import { lireIdentiteContact } from "../identite-contact";
import { interlocuteurDeLIdentite } from "@/lib/identite-contact-locataire";
import { mentionEtage } from "@/lib/etage";
import { CONDITION_PREAVIS_REDUIT, DELAI_RESTITUTION_DEPOT } from "@/lib/rappels-droit-locataire";
import { MotifsPreavisReduit } from "@/components/motifs-preavis-reduit";
import { nombreAffiche } from "@/lib/nombre-affiche";

export const metadata = { title: "Mon logement" };

// « Mon logement » (maquette v10) : le logement, le bail en clair — préavis
// compris —, le dépôt de garantie expliqué, et le congé qui se donne ici.
export default async function PageLogementLocataire(
  props: PageProps<"/locataire/[orgId]/logement">
) {
  const { orgId } = await props.params;
  const { supabase, adhesionActive } = await verifierAccesEspaceLocataire(orgId);
  // Lot 47 : « votre gestionnaire » seulement dans un espace d'agence ; chez un propriétaire, « votre bailleur ».
  const qui = interlocuteurDeLIdentite(await lireIdentiteContact(orgId));

  const [
    { data: baux, error: eBaux },
    { data: depart, error: eDepart },
    { data: depotRows, error: eDepot },
    { data: infosRows, error: eInfos },
    { data: intentions, error: eIntentions },
    { data: edlRows, error: eEdl },
    { data: pdfRows, error: ePdf },
    { data: revisions },
  ] =
    await Promise.all([
      supabase.rpc("mon_bail_locataire", { p_org: orgId }),
      supabase.rpc("mon_depart_individuel_locataire", { p_org: orgId }),
      supabase.rpc("mon_depot_locataire", { p_org: orgId }),
      supabase.rpc("mes_infos_pratiques_locataire", { p_org: orgId }),
      supabase.rpc("mon_intention_conge", { p_org: orgId }),
      supabase.rpc("mes_edl_locataire", { p_org: orgId }),
      supabase.rpc("mes_pdf_edl_locataire", { p_org: orgId }),
      // Reprise du lot D2 (24/11) : les révisions du bail, pour afficher le loyer du terme en cours et annoncer le loyer
      // révisé avec son premier terme. Lecture ratée : le loyer du bail s'affiche comme avant, sans annonce.
      supabase.rpc("revisions_de_mon_loyer_locataire", { p_org: orgId }),
    ]);
  // L'identifiant du lot : `mon_bail_locataire` n'en rend que le nom, et la
  // fenêtre du lot — la même que voit son gestionnaire, à sa portée à lui —
  // a besoin de l'identifiant pour s'ouvrir (12/09).
  const { data: lotId } = await supabase.rpc("mon_lot_locataire", { p_org: orgId });
  const bail = ((baux ?? []) as BailLocataire[])[0];
  const departIndividuel = depart === true;
  const occupationEnCours = adhesionActive && !departIndividuel;
  const depot = ((depotRows ?? []) as {
    depot_du: number;
    encaisse: number;
  }[])[0];

  const etatsDesLieux = (() => {
    // États des lieux (chantier D3) : l'EDL est opposable au locataire —
    // il en suit l'avancement ici ; la signature reste un geste sur place.
    const edls = ((edlRows ?? []) as {
      id: string;
      type: string;
      etat: string;
      date_edl: string | null;
      signe_le: string | null;
    }[]).filter((e) => (e.type === "entree" || e.type === "sortie") && (occupationEnCours || e.etat === "signe"));
    const pdfParEtatDesLieux = new Map(((pdfRows ?? []) as { edl_id: string; document_id: string }[])
      .map(p => [p.edl_id, p.document_id]));
    if (edls.length === 0) return null;
    return (
      <div id="etats-des-lieux" className="loc-carte scroll-mt-24">
        <div className="flex flex-wrap items-center gap-x-1">
          <h2 className="titre-carte text-base font-medium">Mes états des lieux</h2>
          {occupationEnCours && <InfoContextuelle libelle="Comment signer un état des lieux ?">
            L’état des lieux se signe sur place, le jour du rendez-vous avec votre {qui}. Vous en gardez un exemplaire.
          </InfoContextuelle>}
        </div>
        <div className="mt-2">
          {edls.map((e) => {
            const document = pdfParEtatDesLieux.get(e.id);
            const titre = e.type === "entree" ? "État des lieux d’entrée" : "État des lieux de sortie";
            return (
              // La pastille passe sous le libellé à 390 px pour laisser le titre lisible.
              <div key={e.id} className="ligne-info flex-wrap gap-y-1.5">
                <span className="shrink-0">{titre}</span>
                <span className="ml-auto text-right">
                  {e.etat === "signe" ? (
                    <span className="loc-tag vert">
                      signé{e.signe_le ? ` le ${formaterDate(e.signe_le)}` : ""}
                    </span>
                  ) : (
                    <span className="loc-tag ambre">
                      en préparation
                      {e.date_edl
                        ? e.date_edl.slice(0, 10) < aujourdhuiParis()
                          ? ` — prévu le ${formaterDate(e.date_edl)} (date dépassée : voyez-la avec votre ${qui})`
                          : ` — prévu le ${formaterDate(e.date_edl)}`
                        : ""}
                    </span>
                  )}
                </span>
                {e.etat === "signe" && document && (
                  <ConsultationDocument
                    titre={titre}
                    cible={{ fichier: `/locataire/${orgId}/documents/${document}/fichier`, mime: "application/pdf" }}
                    className="lien-discret basis-full text-left"
                  >Consulter le PDF signé</ConsultationDocument>
                )}
              </div>
            );
          })}
        </div>
        {aEchoue(ePdf) && <LectureImpossible quoi="les PDF de vos états des lieux" />}
      </div>
    );
  })();

  // « Aucun bail actif » est la phrase la plus lourde de l'espace : elle ne
  // doit jamais tomber sur une simple lecture ratée (relevé 11/09).
  if (!bail || departIndividuel) {
    return (
      <div className="loc-logement space-y-4">
        <div className="entete-page">
          <TitreEcran rubrique="lots">Mon logement</TitreEcran>
        </div>
        <div className="loc-carte">
          {aEchoue(eBaux, eDepart) ? (
            <LectureImpossible quoi="votre logement" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {departIndividuel ? "Vous avez quitté ce logement. Retrouvez ci-dessous vos états des lieux signés." : adhesionActive
                ? "Aucun bail actif. Votre logement apparaîtra ici après l’activation du bail."
                : "Votre bail est terminé. Retrouvez ci-dessous les états des lieux enregistrés."}
            </p>
          )}
        </div>
        {aEchoue(eEdl) ? <LectureImpossible quoi="vos états des lieux" /> : etatsDesLieux}
      </div>
    );
  }

  // Le type du bail prime (un bail nu : 3 mois par défaut, 1 mois sur motif précisé et justifié) ; pour
  // une colocation à bail unique, le meublé du logement fait foi — même règle
  // que le serveur (enregistrer_conge).
  const bailMeuble = bail.type === "meuble" || (bail.type === "colocation" && bail.meuble);
  // Textes officiels, lot T1 (R02-A5) : en zone tendue, le préavis d'un mois n'est pas automatique — le locataire doit
  // le préciser et le justifier dans sa lettre de congé, sinon trois mois (article 15 I de la loi du 6 juillet 1989).
  const preavisMois = bailMeuble ? 1 : 3;
  const zoneTendue = !bailMeuble && bail.zone_tendue === true;
  // Audit gestion du 29/09 : zone tendue non vérifiée par le gestionnaire —
  // l'écran ne tranche pas à la place de la loi.
  const zoneInconnue = !bailMeuble && bail.zone_tendue == null;
  const forfait = bail.charges_mode === "forfait";
  // Reprise du lot D2 : le bail porte le loyer révisé dès l'enregistrement de la révision ; avant son premier terme,
  // l'écran affiche le loyer du terme en cours et annonce le suivant.
  const jour = aujourdhuiParis();
  const revisionsDuBail = ((revisions ?? []) as (RevisionDuLoyer & { bail_id: string })[]).filter((r) => r.bail_id === bail.bail_id);
  const duTerme = loyerDuTermeEnCours(
    bail.loyer_hc,
    revisionsDuBail,
    jour,
    // Seconde reprise du lot D2 : un bail qui finit avant le premier terme révisé n'annonce rien.
    bail.date_fin,
  );
  const chargesEnCours = chargesDuTermeEnCours(bail.charges, bail.charges_mode, revisionsDuBail, jour);
  // Deuxième relecture de la M10 : le forfait révisé s'annonce avec son premier terme, comme le loyer.
  const forfaitAVenir = forfaitDuTermeEnCours(bail.charges, bail.charges_mode, revisionsDuBail, jour, bail.date_fin).aVenir;
  const moisDuTerme = (terme: string) =>
    new Date(`${terme}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const depotDu = Number(depot?.depot_du ?? 0);
  const depotRecu = Number(depot?.encaisse ?? 0);

  return (
    <FenetreLotProvider orgId={orgId} interlocuteur={qui}>
    <div className="loc-logement space-y-4">
      {/* L'en-tête porte sa mention, comme ses pages sœurs (24/09) : la carte
          était vide à droite du titre. */}
      <div className="entete-page">
        <TitreEcran rubrique="lots">Mon logement</TitreEcran>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="mono-discret">
            Bail {(TYPES_BAIL[bail.type] ?? "d'habitation").toLowerCase()}
            {bail.date_debut ? ` · Depuis le ${formaterDate(bail.date_debut)}` : ""}
          </span>
          {bail.etat === "preavis" && (
            // La date de fin est déjà dite deux fois plus bas (ligne « Bail » et
            // carte de congé) : le bandeau n'en rajoute pas une troisième.
            <span className="loc-tag ambre">Préavis en cours</span>
          )}
        </div>
      </div>

      {aEchoue(eDepot, eInfos, eIntentions, eEdl) && (
        <PanneLecture quoi="le détail de votre logement" interlocuteur={qui} />
      )}

      {/* Sur un poste (30/12/2026) : le logement et le bail à gauche, l'état des lieux et le départ à droite. */}
      <div className="deux-colonnes">
      <div className="min-w-0 space-y-4">
      <div className="loc-carte">
        {/* Le logement s'ouvre EN FENÊTRE, comme chez son gestionnaire : même
            composant, même forme, portée différente — son bail, ses documents,
            ses loyers, jamais le propriétaire ni les honoraires de l'agence.
            24/09 : tout le rang est un bouton, et désormais il le montre —
            survol, focus, chevron, libellé en couleur de marque. Plus de
            vignette à initiale ; l'adresse en titre, le nom du lot (saisi par
            l'agence) en appui. Espaces insécables : « 45 m² » ne se coupe plus
            entre le nombre et l'unité. */}
        <BoutonLot
          lotId={String(lotId ?? "")}
          href="#bail"
          className="-m-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-xl p-2 text-left transition-colors hover:bg-[var(--survol)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="font-heading block text-lg text-[var(--encre)]">{bail.adresse || bail.lot_nom}</span>
            <span className="block text-[length:var(--pas-mention)] text-muted-foreground">
              {[
                bail.adresse ? bail.lot_nom : null,
                bail.surface_m2 != null ? `${nombreAffiche(Number(bail.surface_m2))}\u00a0m²` : null,
                bail.pieces != null ? `${bail.pieces} pièce${bail.pieces > 1 ? "s" : ""}` : null,
                mentionEtage(bail.etage, bail.lot_nom),
                bail.meuble ? "meublé" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            {/* Un seul signe de clic pour un seul déclencheur (25/09, D44) :
                le libellé porte la flèche, plus de chevron à part qui
                ressemblait à un second lien. */}
            <span className="mt-1 block text-[length:var(--pas-mention)] font-medium text-[var(--marque)]">
              Tout mon logement en un coup d’œil&nbsp;→
            </span>
          </span>
        </BoutonLot>

        <div id="bail" className="mt-4 scroll-mt-24">
          <div className="ligne-info">
            <span>Bail</span>
            <span className="text-right">
              Bail {(TYPES_BAIL[bail.type] ?? "d'habitation").toLowerCase()}
              {bail.date_debut ? ` · Depuis le ${formaterDate(bail.date_debut)}` : ""}
              {bail.etat === "preavis" && bail.date_fin
                ? ` · fin le ${formaterDate(bail.date_fin)}`
                : ""}
            </span>
          </div>
          <div className="ligne-info">
            <span>Préavis si vous partez</span>
            {/* Audit « droit visible » du 01/12/2026 (défaut 4) : « 1 mois si … zone tendue …, 3 mois sinon » omettait les
                autres cas de l'article 15 I (emploi, santé, violences, RSA ou AAH, logement social). Le délai par défaut
                d'abord, puis la réduction et ses motifs (liste sous la ligne). Reprise T1R-3 conservée : en zone tendue, le
                mois n'est jamais acquis d'office, la lettre de congé doit préciser et justifier le motif. */}
            <span className="text-right">
              {`${preavisMois} mois${bailMeuble ? " (logement meublé)" : ""}`}
              {!bailMeuble && (
                <span className="block text-xs font-normal text-muted-foreground" data-preavis-reduit>
                  1 mois si votre lettre de congé précise et justifie un motif prévu par la loi
                  {zoneTendue
                    ? ", comme la zone tendue où se trouve votre logement"
                    : zoneInconnue
                      ? ` (la zone tendue en est un : elle est en cours de vérification par votre ${qui})`
                      : ""}
                </span>
              )}
            </span>
          </div>
          {!bailMeuble && (
            <details className="border-b border-[var(--filet)] text-[length:var(--pas-mention)] text-muted-foreground" data-motifs-preavis>
              <summary className="min-h-11 cursor-pointer content-center font-medium text-[var(--encre)]">
                Quels motifs réduisent le préavis à 1 mois ?
              </summary>
              <MotifsPreavisReduit
                className="mt-1"
                noteZoneTendue={zoneTendue ? "c’est le cas du vôtre" : zoneInconnue ? `en cours de vérification par votre ${qui}` : null}
              />
              <p className="mt-2 pb-2">{CONDITION_PREAVIS_REDUIT}</p>
            </details>
          )}
          <div className="ligne-info">
            <span>Loyer</span>
            <span className="montant text-right">
              {eur(Number(duTerme.loyer ?? 0))} + {eur(Number(chargesEnCours ?? 0))} de{" "}
              {forfait ? "forfait" : "provision"} de charges
              {duTerme.aVenir && (
                <span className="block text-xs font-normal text-muted-foreground" data-loyer-a-venir>
                  loyer de {eur(Number(duTerme.loyer ?? 0))} jusqu’au terme {deElide(moisDuTerme(duTerme.aVenir.dernierTermeAvant))},{" "}
                  {eur(duTerme.aVenir.loyer)} à compter du terme {deElide(moisDuTerme(duTerme.aVenir.premierTerme))}{" "}
                  (révision annuelle du loyer)
                </span>
              )}
              {forfaitAVenir && (
                <span className="block text-xs font-normal text-muted-foreground" data-forfait-a-venir>
                  forfait de charges de {eur(Number(chargesEnCours ?? 0))} jusqu’au terme {deElide(moisDuTerme(forfaitAVenir.dernierTermeAvant))},{" "}
                  {eur(forfaitAVenir.loyer)} à compter du terme {deElide(moisDuTerme(forfaitAVenir.premierTerme))}{" "}
                  (révision annuelle du forfait)
                </span>
              )}
            </span>
          </div>
          {/* Sans versement enregistré, on connaît le montant au bail mais
              l’historique peut être antérieur à la reprise du dossier. */}
          {depot && depotDu > 0 && (
            <div className="ligne-info">
              {/* Le libellé ne se coupe pas en trois lignes à 390 px (25/09, D28) */}
              <span className="shrink-0 whitespace-nowrap">Dépôt de garantie</span>
              <span className="montant min-w-0 text-right">
                {/* La mention passe sous le montant (D28) : sur une ligne,
                    elle sortait de la carte à 390 px. */}
                {depotRecu <= 0 ? (
                  <>
                    {eur(depotDu)}
                    <span className="block whitespace-normal text-xs font-normal text-muted-foreground">Montant prévu au bail</span>
                  </>
                ) : depotRecu < depotDu ? (
                  `${eur(depotRecu)} reçus sur ${eur(depotDu)}`
                ) : (
                  <>
                    {eur(depotDu)}
                    <span className="block text-xs font-normal text-muted-foreground">reçu</span>
                  </>
                )}
              </span>
            </div>
          )}
        </div>
        {depot && depotDu > 0 && (
          <p className="mt-3 text-[length:var(--pas-mention)] text-muted-foreground">
            {/* Audit « droit visible » du 01/12/2026 (défaut 3) : le délai court à compter de la remise des clés, pas
                de l'état des lieux (art. 22) ; formulation commune : lib/rappels-droit-locataire. */}
            {depotRecu > 0 ? "Cet argent reste le vôtre : il vous est restitué" : "Le dépôt de garantie est restitué"}{" "}
            {DELAI_RESTITUTION_DEPOT} (toute retenue doit
            être justifiée, pièces à l’appui). L’usure normale du logement ne peut pas vous être retenue.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {/* En fenêtre, comme depuis l'accueil et « Mes documents » (27/10,
              ED-04) : un seul geste de consultation dans l'espace. */}
          {bail.document_signe && (
            <ConsultationDocument
              titre="Mon bail signé"
              cible={{ fichier: `/locataire/${orgId}/bail/fichier`, mime: null }}
              className={`pointer-coarse:min-h-11 ${buttonVariants({ variant: "outline", size: "sm" })}`}
            >
              Consulter mon bail signé
            </ConsultationDocument>
          )}
          <Link
            href={`/locataire/${orgId}/loyers`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {/* Le nom de la page où il mène (24/09) */}
            Mes paiements
          </Link>
          {/* Audit du 10/12 (ESP-10) : la page des relevés n'était atteignable que lorsqu'un relevé était attendu. Le
              locataire y relit les index qu'il a transmis (historique), par exemple pour vérifier une régularisation. */}
          <Link
            href={`/locataire/${orgId}/releves`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Mes relevés de compteurs
          </Link>
        </div>
      </div>

      {(() => {
        // « Votre logement, mode d'emploi » : les infos pratiques que
        // l'agence a renseignées sur le bien (backend v10)
        const infos = ((infosRows ?? []) as {
          sortie_poubelles: string | null;
          local_poubelles: string | null;
          gardien: string | null;
          travaux: string | null;
          stationnement: string | null;
          autres: string | null;
        }[])[0];
        const lignes = infos
          ? ([
              ["Local poubelles et tri", infos.local_poubelles],
              ["Sortie des poubelles", infos.sortie_poubelles],
              ["Gardien", infos.gardien],
              ["Stationnement", infos.stationnement],
              ["Travaux en cours", infos.travaux],
              ["Bon à savoir", infos.autres],
            ] as const).filter(([, v]) => v)
          : [];
        if (lignes.length === 0) return null;
        return (
          <div className="loc-carte">
            <h2 className="titre-carte text-base font-medium">Votre logement, mode d&apos;emploi</h2>
            <div className="mt-2">
              {lignes.map(([titre, valeur]) => (
                <div key={titre} className="ligne-info">
                  <span>{titre}</span>
                  <span className="text-right">{valeur}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      </div>
      <div className="min-w-0 space-y-4">
      {etatsDesLieux}

      {occupationEnCours && (bail.etat === "actif" || bail.etat === "preavis") && <CarteConge
        orgId={orgId}
        enPreavis={bail.etat === "preavis"}
        dateFin={bail.date_fin}
        preavisMois={preavisMois}
        zoneTendue={zoneTendue}
        intentionDu={
          ((intentions ?? []) as { created_at: string; traitee_le: string | null }[]).find(
            (i) => !i.traitee_le
          )?.created_at ?? null
        }
        interlocuteur={qui}
      />}
      </div>
      </div>
    </div>
    </FenetreLotProvider>
  );
}
