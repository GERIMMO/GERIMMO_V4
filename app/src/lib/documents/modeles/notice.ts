// 05 — Résumé de la notice d'information (la notice officielle, fixée par
// l'arrêté du 29 mai 2015, est l'annexe du bail). Cible : le bail. Les rubriques reprennent le
// contenu de la notice officielle sous forme condensée et fidèle — le texte
// intégral officiel pourra remplacer chaque rubrique sans toucher au gabarit.
//
// Audit palier 1 (P0-07, 23/11/2026). Ce document est un RÉSUMÉ, pas la notice
// officielle : le texte complet de l'arrêté n'a pas pu être relu ni recopié
// (sites officiels fermés à l'environnement de l'agent). Tant qu'il ne l'est
// pas, le document dit lui-même ce qu'il est, en tête, et l'écran du bail
// demande au bailleur de remettre aussi le texte officiel.
//
// Phase 3 (C01, C14, C15). Le résumé ne se dit plus « annexé au contrat » ni
// « partie intégrante » du bail, et ne fait plus « reconnaître » sa réception au
// locataire (aucune signature, date de génération) : c'est la notice officielle
// que le bail déclare annexée. Titre, pied et titre de classement disent
// « résumé » ; le cartouche donne la date de prise d'effet du contrat comme
// telle (ce n'est pas la date du contrat). Les rubriques sont inchangées.
//
// Phase 3, lot 50 (W04) : l'introduction annonçait aussi les voies « d'indemnisation », qu'aucune rubrique ne traite ;
// elle n'annonce plus que les voies de recours (rubrique 11).

import type { SupabaseClient } from "@supabase/supabase-js";
import { Fusion, assemblerPage, cartouches, echapper, enTete, section, titre } from "../gabarit";
import {
  chargerContexteBail,
  expediteur,
  nomsBailleurs,
  nomsLocataires,
  adresseLogement,
  referenceCourte,
  liensLocataires,
} from "./communs";
import type { Assemblage } from "./index";
import { TITRE_GED_RESUME_NOTICE } from "@/lib/documents-bail";
import { MARQUE } from "../../marque";

/** Dit en tête du document, et repris par l'écran du bail : ce PDF ne remplace pas le texte officiel. */
export const AVERTISSEMENT_RESUME_NOTICE =
  `Ce document est un résumé établi par ${MARQUE.nom}. Il ne remplace pas la notice d'information officielle, dont le texte complet est fixé par arrêté : le bailleur la remet au locataire avec le bail.`;

/** Lot T2 : la version de la notice officielle à remettre, telle que le recueil la donne (l'écran du bail le dit aussi). */
export const VERSION_NOTICE_OFFICIELLE =
  "La notice officielle est l'annexe de l'arrêté du 29 mai 2015 ; pour un contrat conclu ou renouvelé depuis le 18 octobre 2026, dans sa rédaction issue de l'arrêté du 9 octobre 2026.";

// Rubriques du résumé. Servies telles quelles : zéro donnée à demander.
//
// Textes officiels, lot T2 (R06-A2 = R11-A1, R06-A3) : phrases corrigées d'après le recueil fourni par le dirigeant (article 22
// de la loi du 6 juillet 1989 ; annexe de l'arrêté du 29 mai 2015 dans sa rédaction en vigueur depuis le 18 octobre 2026 ;
// source et version déclarées, non recontrôlées) :
//  · rubrique 4 : un dépôt restitué en retard ne « produit » pas « intérêt » ; il est majoré de 10 % du loyer mensuel en
//    principal par période mensuelle commencée en retard, et il ne porte pas intérêt (article 22) ;
//  · rubrique 1 : trois ans aussi pour une société civile immobilière familiale ;
//  · rubrique 5 : la présomption de bon état vaut à défaut d'état des lieux D'ENTRÉE, avec ses deux exceptions ;
//  · rubrique 9 : préavis du locataire d'un mois en meublé ; le préavis réduit se demande et se justifie dans le congé ;
//  · rubrique 11 : « tribunal judiciaire », les mots de la notice.
// Ce document reste un RÉSUMÉ : il ne suit pas la notice rubrique par rubrique (la rubrique 10 n'y a pas d'équivalent ; la
// notice traite en plus des nuisibles, du conjoint victime de violences, de la prévention des expulsions…). Un résumé déjà
// rangé, ou déjà joint à un dossier de signature, garde son fichier : seuls les résumés générés à partir de maintenant changent.
const RUBRIQUES: [string, string][] = [
  [
    "1 — Le contrat de location",
    "Le bail est signé pour trois ans au moins lorsque le bailleur est une personne physique ou une société civile immobilière familiale (six ans pour une autre personne morale), un an pour une location meublée (neuf mois pour un étudiant, sans reconduction). Il est conforme au contrat type réglementaire et remis en un exemplaire original à chaque partie. À l'échéance, il se reconduit tacitement aux mêmes conditions.",
  ],
  [
    "2 — Le loyer",
    "Le loyer est fixé librement, sauf en zone tendue où son évolution à la relocation est encadrée et où peut s'appliquer un plafonnement par arrêté préfectoral. Il ne peut être révisé qu'une fois par an, si le bail le prévoit, dans la limite de la variation de l'indice de référence des loyers (IRL) publié par l'INSEE.",
  ],
  [
    "3 — Les charges récupérables",
    "Les charges récupérables sont limitées à la liste du décret n° 87-713 du 26 août 1987 (eau, chauffage collectif, entretien des parties communes, taxe d'enlèvement des ordures ménagères…). Réglées par provisions, elles donnent lieu à une régularisation annuelle justifiée ; le forfait, possible en meublé et en colocation, ne peut être manifestement disproportionné.",
  ],
  [
    "4 — Le dépôt de garantie",
    "Le dépôt de garantie ne peut excéder un mois de loyer hors charges (deux mois en meublé). Il est restitué dans un délai maximal d'un mois après la remise des clés si l'état des lieux de sortie est conforme à celui d'entrée, deux mois sinon, déduction faite des sommes justifiées restant dues au bailleur. À défaut de restitution dans ce délai, le montant restant dû au locataire est majoré d'une somme égale à 10 % du loyer mensuel hors charges pour chaque période mensuelle commencée en retard ; cette majoration n'est pas due si le retard vient de ce que le locataire n'a pas communiqué l'adresse de son nouveau domicile. Le dépôt de garantie ne porte pas intérêt au bénéfice du locataire.",
  ],
  [
    "5 — L'état des lieux",
    "Un état des lieux contradictoire est établi à l'entrée et à la sortie, joint au contrat. Le locataire peut demander à le compléter dans les dix jours qui suivent son établissement pour tout élément, et pendant le premier mois de la période de chauffe pour le chauffage. À défaut d'état des lieux d'entrée, le logement est présumé avoir été délivré en bon état, sauf si le locataire en apporte la preuve contraire ou si le bailleur a fait obstacle à l'établissement de l'état des lieux.",
  ],
  [
    "6 — Les réparations, l'entretien et les travaux",
    "Le locataire assume l'entretien courant et les réparations locatives (décret n° 87-712) ; le bailleur prend en charge les réparations autres que locatives, les travaux d'amélioration des parties communes et le maintien en état de servir. Le locataire laisse l'accès pour les travaux nécessaires, qui peuvent ouvrir droit à réduction de loyer au-delà de vingt et un jours.",
  ],
  [
    "7 — Les obligations du bailleur",
    "Le bailleur remet un logement décent, en bon état d'usage et de réparations, avec les équipements en bon état de fonctionnement. Il assure au locataire une jouissance paisible, lui remet gratuitement une quittance s'il la demande, et transmet les documents obligatoires (diagnostics, régularisations, décompte de charges).",
  ],
  [
    "8 — Les obligations du locataire",
    "Le locataire paie le loyer et les charges aux termes convenus, use paisiblement du logement, répond des dégradations survenues pendant le bail, s'assure contre les risques locatifs et en justifie chaque année, et ne transforme pas les lieux sans accord écrit du bailleur.",
  ],
  [
    "9 — La fin du contrat et le congé",
    "Le locataire peut donner congé à tout moment. En location nue, le préavis est de trois mois ; il est réduit à un mois dans les cas prévus par la loi (zone tendue notamment), si le locataire précise le motif et le justifie dans sa lettre de congé. En location meublée, il est d'un mois. Le bailleur ne peut donner congé que pour l'échéance du bail, avec un préavis de six mois (trois mois en meublé), pour vendre, reprendre le logement ou pour motif légitime et sérieux ; des protections renforcées s'appliquent aux locataires âgés de plus de 65 ans aux ressources modestes.",
  ],
  [
    "10 — Les aides au logement",
    "Selon sa situation, le locataire peut bénéficier d'une aide au logement (APL, ALS, ALF) versée par la CAF ou la MSA, et des dispositifs d'Action Logement (garantie Visale, avance Loca-Pass). La demande s'effectue dès l'entrée dans les lieux.",
  ],
  [
    "11 — Les litiges et les voies de recours",
    "En cas de litige, les parties recherchent d'abord une solution amiable, le cas échéant devant la commission départementale de conciliation, compétente et gratuite pour la plupart des différends locatifs. À défaut, le litige relève du tribunal judiciaire dans le ressort duquel se situe le logement. L'agence départementale d'information sur le logement (ADIL) renseigne gratuitement locataires et bailleurs.",
  ],
];

export async function assemblerNotice(
  supabase: SupabaseClient,
  orgId: string,
  bailId: string
): Promise<Assemblage> {
  const ctx = await chargerContexteBail(supabase, orgId, bailId);
  if ("erreur" in ctx) return ctx;

  const f = new Fusion();
  const exp = expediteur(ctx);
  const referenceBail = referenceCourte("BAIL", ctx.bail.id);
  const corps = `
    ${enTete(f, exp, { libelle: "Contrat", reference: referenceBail, etabliLe: new Date().toISOString() })}
    ${titre("Résumé de la notice d'information", `Établi par ${MARQUE.nom} — ne remplace pas la notice officielle`, [
      "Notice relative aux droits et obligations des locataires et des bailleurs",
      "Arrêté du 29 mai 2015 pris en application de l'article 3 de la loi n° 89-462 du 6 juillet 1989",
    ])}
    ${cartouches([
      ["Contrat", `Réf. ${f.champ(referenceBail, "référence du bail")} — prise d'effet le ${f.date(ctx.bail.date_debut)}`],
      ["Logement", `<div>${f.champ(adresseLogement(ctx.lot, ctx.bien), "adresse complète, étage, porte")}</div>`],
      ["Bailleur", `<div>${nomsBailleurs(f, ctx.bailleurs)}</div>`],
      [ctx.locataires.length > 1 ? "Locataires" : "Locataire", `<div>${nomsLocataires(f, ctx.locataires)}</div>`],
    ])}
    <p class="mentions"><b>${echapper(AVERTISSEMENT_RESUME_NOTICE)}</b></p>
    <p>Ce résumé rappelle les droits et obligations respectifs des parties ainsi que les voies de
    recours ouvertes en cas de litige.</p>
    <p class="mentions">${echapper(VERSION_NOTICE_OFFICIELLE)}</p>
    ${RUBRIQUES.map(([t, texte]) => `${section(t)}<p>${echapper(texte)}</p>`).join("")}
    ${section("Pour toute question")}
    <p>La commission départementale de conciliation et l'ADIL de votre département (coordonnées sur
    service-public.fr et anil.org).</p>
  `;

  return {
    document: assemblerPage({
      f,
      titreDocument: "Résumé de la notice d'information",
      nomPied: "Résumé de la notice d'information",
      // Reprise du lot D3 (M6) : la référence s'imprime au pied de chaque page du résumé, qui est joint au dossier de
      // signature. « NOTICE-… » le faisait passer pour la notice officielle. Seuls les résumés générés à partir de
      // maintenant changent : un résumé déjà rangé (et joint à un circuit envoyé) garde son fichier et son empreinte.
      reference: referenceCourte("RESUME-NOTICE", ctx.bail.id),
      corps,
    }),
    titreGed: TITRE_GED_RESUME_NOTICE,
    nomFichier: "resume-notice-information",
    liens: [
      { entite: "bail", entiteId: ctx.bail.id },
      ...liensLocataires(ctx),
    ],
  };
}
