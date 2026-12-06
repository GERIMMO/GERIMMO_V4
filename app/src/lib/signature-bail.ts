import { presentationArchivee, typographieArchivee, type OptionsContrat } from "./documents/modeles/communs";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerContexteBail, type ContexteBail, type PersonneDocument } from "@/lib/documents/modeles/communs";
import { MODELES } from "@/lib/documents/modeles";
import { echapper, type DocumentAssemble } from "@/lib/documents/gabarit";
import { refusDocumentIncomplet } from "@/lib/documents/completude";
import { configurationZohoSign } from "@/lib/zoho-sign";
import { prestataireSignature, type ConfigurationSignature, type PrestataireSignature } from "@/lib/signature-prestataire";
import { aujourdhuiParis } from "@/lib/ged";
import { echeanceReglementaire, estResumeNoticeJoint, TITRE_GED_RESUME_NOTICE, TITRES_GED_RESUME_NOTICE, TYPE_GED_NOTICE_DEPOSEE } from "@/lib/documents-bail";
import { marquerDocumentEssai, signatureEnEssai } from "@/lib/signature-essai";
import { estBienHabitation } from "@/lib/parc";
import type { ModeleSignature } from "./politique-signature";
import { MENTION_PAGE_SIGNATURE_GARANT, mentionCadreCautionBail } from "./textes-signature-actes";
import { MARQUE } from "./marque";

type Pouvoir = {societe_id:string; personne_id:string; nom:string; prenom:string; email:string|null; telephone:string|null; justificatif_id:string; empreinte:string; confirme_le:string};
export type SignataireBail = {
  personId: string; qualite: "Locataire" | "Colocataire" | "Garant" | "Propriétaire";
  nom: string; prenom: string; email: string; telephone: string;
  externalId?: string; statut?: string; preuveDocumentId?: string;
  representation?: {societeId:string; societeNom:string; justificatifId:string; empreinte:string; confirmeLe:string};
  mentionCaution?: string;
  /**
   * Garant (acte de cautionnement, décision du 23/10 ; bail, décision du 24/10) : instant où il a confirmé lui-même ce
   * numéro par un lien à usage unique, posé en base seulement.
   */
  telephoneConfirmeLe?: string;
  /** Le lien (ligne de `confirmations_mobile_caution`) par lequel le garant a confirmé ce numéro. */
  confirmationMobile?: string;
};
export type CircuitBail = {
  created_by?: string; envoye_le?: string | null;
  essai?: boolean; modele?: ModeleSignature; cible_id?: string; options?: Record<string,string>;
  id: string; prestataire: PrestataireSignature; organization_id: string; bail_id: string | null; document_id: string;
  etat: "pret" | "preparation" | "en_cours" | "a_verifier" | "termine" | "annule" | "refuse" | "expire";
  environnement: "sandbox" | "production"; empreinte: string; pdf_hash: string; signataires: SignataireBail[];
  external_request_id: string | null; external_document_id: string | null;
  annexes: AnnexeSignature[];
  document_signe: string | null; erreur: string | null; created_at: string; expire_le: string;
  /** État des lieux : confirmation « établi contradictoirement, sur place » posée en base juste avant l'envoi. */
  confirmation_sur_place?: { texte: string; visite_le: string; confirme_le: string; confirme_par: string } | null;
};
export type AnnexeSignature = { id:string; titre:string; storage_path:string; empreinte:string };

/** Consigne affichée tant que le bailleur n'a pas déposé la notice d'information (décision du 24/11/2026, Q46). */
export const MANQUE_NOTICE_DEPOSEE = "Déposez la notice d’information officielle à l’étape Documents : l’envoi en signature électronique est bloqué sans elle.";

/**
 * Les pièces jointes au dossier de signature du bail, et ce qui manque pour l'envoyer.
 * `noticeDuCircuit` ne sert qu'à recalculer l'empreinte d'un circuit DÉJÀ préparé (activation du bail signé) : la notice
 * déposée que ce circuit portait (son identifiant), ou `null` s'il n'en portait pas (circuit d'avant la décision Q46).
 * Absent : la notice déposée la plus récente du bail, exigée pour un bien d'habitation (reprise du lot D3, M4).
 */
export async function annexesSignatureBail(db:SupabaseClient,org:string,bail:string,ctx:ContexteBail,noticeDuCircuit?:string|null) {
  const champs="id,titre,type,storage_path,empreinte,mime_type,purged_at,created_at";
  const [contrat,diagnostics,liens]=await Promise.all([
    db.from("baux").select("reglement_copropriete").eq("id",bail).eq("organization_id",org).single(),
    db.from("diagnostics").select("id,type,date_realisation,date_expiration,document_id,lot_id").eq("organization_id",org).is("archived_at",null)
      .or(`lot_id.eq.${ctx.lot.id},and(bien_id.eq.${ctx.bien.id},lot_id.is.null)`).order("date_realisation",{ascending:false}),
    db.from("document_liens").select("document_id").eq("organization_id",org).eq("entite","bail").eq("entite_id",bail),
  ]);
  if (contrat.error || diagnostics.error || liens.error) throw new Error("Les annexes du bail ne peuvent pas être vérifiées.");
  const idsLies = [...new Set((liens.data??[]).map(l=>l.document_id))];
  // Phase 3 (C01) : la pièce jointe ici est le RÉSUMÉ de la notice établi par Gerimmo (nouveau titre « Résumé de la notice
  // d'information », ou l'ancien pour un résumé déjà rangé). Le libellé le dit ; le texte officiel n'est pas joint (JURISTE).
  // Lot 45 (T14) : le plus récent, à égalité de date le plus grand identifiant : le même que la fiche du bail et le
  // récapitulatif des pièces (resumeNoticeRetenu, documents-bail.ts).
  const notices = idsLies.length ? await db.from("documents").select(champs).eq("organization_id",org)
    .eq("type","courrier").in("titre",TITRES_GED_RESUME_NOTICE).in("id",idsLies).is("purged_at",null).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1) : {data:[],error:null};
  if(notices.error)throw new Error("Le résumé de la notice joint au bail ne peut pas être vérifié.");
  const notice = notices.data?.[0];
  const manquants:string[]=[];
  // Seconde reprise du lot D3 (point 5) : hors habitation, la notice n'est pas demandée (M4) ; son résumé non plus, et
  // la phrase qui renvoie à la notice officielle ne s'affiche plus. Un résumé déjà rangé reste joint au dossier (plus
  // bas : l'empreinte d'un circuit déjà préparé ne change pas) ; s'il porte l'ancien texte, il reste à actualiser.
  const habitation = estBienHabitation(ctx.bien.type);
  if (!notice) { if (habitation) manquants.push("Générez le résumé de la notice d’information à l’étape Documents. Il ne remplace pas la notice officielle, à remettre aussi au locataire."); }
  // Reprise du lot 40 (C01) : un résumé rangé sous l'ancien titre a l'ancien texte, qui se disait annexé au contrat, « partie
  // intégrante », et faisait reconnaître sa réception au locataire. Il reste lu (l'empreinte d'un circuit déjà préparé avec
  // lui se recalcule à l'identique à l'activation, qui ne lit pas ces consignes), mais une NOUVELLE préparation et l'envoi
  // exigent de le régénérer.
  else if (notice.titre !== TITRE_GED_RESUME_NOTICE) manquants.push("Actualisez le résumé de la notice d’information à l’étape Documents : celui qui est rangé a été établi avec un ancien texte, qui se disait à tort annexé au contrat et reçu par le locataire.");
  // Décision du 24/11/2026 (Q46) : la notice d'information déposée par le bailleur (type à elle, liée au bail). Sans elle,
  // ni préparation ni envoi ; déposée, elle est jointe comme annexe du contrat. Le résumé ci-dessus reste un document
  // d'information : il ne la remplace pas.
  let noticeDeposee: string | null = noticeDuCircuit ?? null;
  if (noticeDuCircuit === undefined) {
    const deposees = idsLies.length ? await db.from("documents").select("id").eq("organization_id",org)
      .eq("type",TYPE_GED_NOTICE_DEPOSEE).in("id",idsLies).is("purged_at",null).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1) : {data:[],error:null};
    if(deposees.error)throw new Error("La notice d’information déposée pour ce bail ne peut pas être vérifiée.");
    noticeDeposee = deposees.data?.[0]?.id ?? null;
    // Reprise du lot D3 (M4) : exigée pour les seuls biens d'habitation, comme le contrôle de mise en location.
    if (!noticeDeposee && habitation) manquants.push(MANQUE_NOTICE_DEPOSEE);
  }
  if (ctx.bien.copropriete && !contrat.data?.reglement_copropriete) manquants.push("Joignez les extraits du règlement de copropriété à l’étape Documents.");
  const ids=new Set<string>(); if(notice)ids.add(notice.id); if(noticeDeposee)ids.add(noticeDeposee); if(contrat.data?.reglement_copropriete)ids.add(contrat.data.reglement_copropriete);
  const types=new Set<string>();
  const aujourd = aujourdhuiParis();
  if (!(diagnostics.data??[]).some(d=>d.type==='erp')) manquants.push("Joignez le diagnostic ERP à l’étape Documents.");
  for(const d of diagnostics.data??[]) {
    const cle=`${d.lot_id??"bien"}:${d.type}`;
    if(types.has(cle))continue; types.add(cle);
    if(d.document_id)ids.add(d.document_id);
    else manquants.push(`${d.type.toUpperCase()} : joignez le rapport PDF à l’étape Documents.`);
    const echeance=echeanceReglementaire(d.type,d.date_realisation,d.date_expiration); // DOC-01 : plafond des DPE d'avant juillet 2021
    if(echeance && echeance<aujourd)manquants.push(`${d.type.toUpperCase()} : le diagnostic est expiré, remplacez-le à l’étape Documents.`);
  }
  if (!ids.size)return {annexes:[] as AnnexeSignature[],manquants};
  const fichiers=await db.from("documents").select(champs).eq("organization_id",org).in("id",[...ids]).is("purged_at",null);
  if(fichiers.error || fichiers.data?.length!==ids.size)throw new Error("Une annexe n’est plus disponible. Vérifiez l’étape Documents.");
  const annexes:AnnexeSignature[]=[];
  for(const d of fichiers.data) {
    if(d.mime_type!=="application/pdf" || !d.storage_path || !d.empreinte)manquants.push(`${d.titre??"Annexe"} : joignez une version PDF avant l’envoi en signature.`);
    else annexes.push({id:d.id,titre:d.titre??"Annexe du bail",storage_path:d.storage_path,empreinte:d.empreinte});
  }
  if(annexes.length>49)manquants.push("Le dossier dépasse la limite de 49 annexes. Vérifiez les pièces avant l’envoi.");
  return {annexes:annexes.sort((a,b)=>a.id.localeCompare(b.id)),manquants};
}

export function telephoneSignature(v: string | null | undefined): string {
  const n = (v ?? "").replace(/[\s().-]/g, "");
  const normalise = /^0\d{9}$/.test(n) ? `+33${n.slice(1)}` : n.replace(/^00/, "+");
  return /^\+[1-9]\d{7,14}$/.test(normalise) ? normalise : "";
}

/**
 * Le mobile d'un garant n'est jamais pris dans le dossier, où le bailleur l'a saisi : le garant le confirme lui-même
 * avant l'envoi (acte de cautionnement, décision du 23/10 ; bail qu'il signe aussi, décision du 24/10). Il reste vide
 * ici, n'entre pas dans l'empreinte et n'est pas réclamé comme manquant.
 * `telephoneGarantDuDossier` : l'ancien calcul, où le garant du bail signait avec le numéro de sa fiche. Il ne sert qu'à
 * reconnaître l'empreinte d'un bail préparé avant le 24/10, pour l'activer après sa signature (avec, dans
 * `documentSignatureBail`, le contrat sans les deux mentions du garant ajoutées ce jour-là).
 */
export function partiesSignatureBail(ctx: Pick<ContexteBail,"bailleurs"|"locataires"|"garants"> & {organisation:{type:string}}, inclureLocataires = true, options: { telephoneGarantDuDossier?: boolean; pouvoirs?:Pouvoir[] } = {}): { signataires: SignataireBail[]; manquants: string[] } {
  const manquants: string[] = [];
  if (ctx.organisation.type !== "proprietaire_direct") manquants.push("La signature du mandataire d’agence reste à configurer.");
  if (inclureLocataires && !ctx.locataires.length) manquants.push("Ajoutez un locataire au bail.");
  if (!ctx.bailleurs.length) manquants.push("Renseignez les propriétaires du lot.");
  const ids = new Set<string>(); const signataires: SignataireBail[] = [];
  function ajouter(p: PersonneDocument, qualite: SignataireBail["qualite"], representation?:SignataireBail["representation"]) {
    if (ids.has(p.id)) { manquants.push(`${p.prenom ?? ""} ${p.nom} apparaît dans plusieurs rôles : vérifiez les parties au bail.`); return; }
    ids.add(p.id);
    const parCaution = qualite === "Garant" && options.telephoneGarantDuDossier !== true;
    const s: SignataireBail = { personId: p.id, qualite, nom: p.nom.trim(), prenom: p.prenom?.trim() ?? "", email: p.email?.trim() ?? "", telephone: parCaution ? "" : telephoneSignature(p.telephone) };
    if(representation) s.representation=representation;
    const libelle = `${s.prenom} ${s.nom}`.trim() || qualite;
    if (!s.nom || !s.prenom) manquants.push(`${libelle} : nom et prénom du signataire à renseigner.`);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) manquants.push(`${libelle} : adresse e-mail à renseigner.`);
    if (!s.telephone && !parCaution) manquants.push(`${libelle} : téléphone pour recevoir le code SMS à renseigner.`);
    if (qualite === "Propriétaire" && p.qualite && /sci|morale|soci[eé]t[eé]/i.test(p.qualite)) manquants.push(`${libelle} : le représentant habilité de la personne morale doit être défini avant la signature électronique.`);
    signataires.push(s);
  }
  if (inclureLocataires) ctx.locataires.forEach((p,i) => ajouter(p, i === 0 ? "Locataire" : "Colocataire"));
  [...ctx.garants].sort((a,b) => a.id.localeCompare(b.id)).forEach(p => ajouter(p, "Garant"));
  [...ctx.bailleurs].sort((a,b) => a.id.localeCompare(b.id)) .forEach(p => {
    const r=options.pouvoirs?.find(x=>x.societe_id===p.id);
    if(!r || !/sci|morale|soci[eé]t[eé]/i.test(p.qualite??"")) return ajouter(p,"Propriétaire");
    ajouter({...p,id:r.personne_id,qualite:"Personne physique",nom:r.nom,prenom:r.prenom,email:r.email,telephone:r.telephone},"Propriétaire",{societeId:p.id,societeNom:p.nom,justificatifId:r.justificatif_id,empreinte:r.empreinte,confirmeLe:r.confirme_le});
  });
  if (signataires.length > 25) manquants.push("Le prestataire accepte au maximum 25 signataires par circuit.");
  return { signataires, manquants };
}

/**
 * Une page par personne : aucun chevauchement avec le texte ou une autre signature.
 * `mentionGarant` (finitions du 24/10) : faux pour l'ancien calcul de l'empreinte (bail préparé avant le 24/10). La
 * mention du garant tient sur la ligne de son nom : absente, la page est octet pour octet celle d'avant (relecture
 * transverse 3, I1 : un retour à la ligne ajouté changeait l'empreinte de TOUS les circuits, même sans garant).
 */
export function ajouterPagesSignature(doc: DocumentAssemble, parties: SignataireBail[], annexes: AnnexeSignature[] = [], titre = "contrat de location", caution = false, mentionGarant = true): DocumentAssemble {
  const pages = parties.map((p,i) => `<section style="break-before:page;break-inside:avoid;${caution && p.qualite === "Garant" ? "position:relative;min-height:680pt;" : ""}background:#fff;color:#17324d">
    <h1>Signature — ${echapper(titre)}</h1><p>Référence : ${echapper(doc.reference)}</p>
    <p>Cette page fait partie du document qui précède. La signature porte sur l’ensemble de ce document.</p>
    <h2>${i + 1}. ${echapper(p.qualite)}</h2><p>${echapper(`${p.prenom} ${p.nom}`)}${p.representation ? ` — représentant habilité de ${echapper(p.representation.societeNom)}` : ""}</p>${mentionGarant && !caution && p.qualite === "Garant" ? `<p>${echapper(MENTION_PAGE_SIGNATURE_GARANT)}</p>` : ""}
    <p>La date et la preuve de signature sont établies par le prestataire au moment de la signature.</p>
    ${caution && p.qualite === "Garant" ? `<div style="font-size:8.5pt;line-height:1.25;overflow-wrap:anywhere"><strong>Mention personnelle de la caution</strong><p>Sur téléphone, copiez ce paragraphe depuis votre e-mail d’invitation avant d’ouvrir la saisie Zoho, puis collez-le vous-même dans le champ « Mention personnelle ». Il est aussi reproduit ci-dessous.</p><p>${echapper(p.mentionCaution ?? "Mention à préparer à nouveau avant tout envoi.")}</p></div>` : ''}
    <div style="${caution && p.qualite === "Garant" ? "position:absolute;top:656pt" : "margin-top:32pt;min-height:100pt"}"><span style="color:#fff;font:12px Arial;white-space:nowrap">{{s${i + 1}|signature|190|80}}</span></div>
  </section>`).join("");
  const piece = (a: AnnexeSignature) => `<div style="break-inside:avoid;margin:14pt 0"><strong>${echapper(a.titre)}</strong><p style="font:8px monospace;overflow-wrap:anywhere">SHA-256 : ${echapper(a.empreinte)}</p></div>`;
  // Reprise du lot 40 (C01) : le résumé de la notice établi par Gerimmo n'est pas présenté comme une annexe du contrat, que
  // le bail réserve à la notice officielle : il est listé à part, dit pour ce qu'il est. Un dossier préparé avant (résumé
  // rangé sous l'ancien titre, ou aucun résumé) garde sa page octet pour octet : son empreinte se recalcule à l'identique.
  const resumes = annexes.filter(estResumeNoticeJoint);
  const pieces = annexes.filter(a => !estResumeNoticeJoint(a));
  const inventaire = !annexes.length ? "" : !resumes.length
    ? `<section style="break-before:page"><h1>Annexes remises avec le contrat</h1><p>Ces pièces accompagnent le document dans le même dossier de signature. Leur empreinte identifie exactement la version remise.</p>${annexes.map(piece).join("")}</section>`
    : `<section style="break-before:page">${pieces.length ? `<h1>Annexes remises avec le contrat</h1><p>Ces pièces accompagnent le document dans le même dossier de signature. Leur empreinte identifie exactement la version remise.</p>${pieces.map(piece).join("")}` : ""}<h1>Document d’information joint</h1><p>Ce résumé, établi par ${MARQUE.nom}, accompagne le document dans le même dossier de signature. Il n’est pas une annexe du contrat et ne remplace pas la notice d’information officielle, que le bailleur remet au locataire avec le contrat.</p>${resumes.map(piece).join("")}</section>`;
  return { ...doc, html: doc.html.replace("</body>", `${inventaire}${pages}</body>`) };
}

/**
 * Le contrat de bail à signer (pages de signature comprises) et son empreinte, depuis le corps du contrat.
 * `calculAvant24Octobre` : l'empreinte d'un bail préparé avant le 24/10, recalculée à l'activation après sa signature
 * (relecture transverse 3, I1) : contrat sans la mention ajoutée au cadre « La caution », page du garant sans sa
 * mention ; le numéro du garant, celui de sa fiche, vient des signataires (`partiesSignatureBail`, même option).
 */
export function documentSignatureBail(corps: DocumentAssemble, signataires: SignataireBail[], annexes: AnnexeSignature[], nombreGarants: number, calculAvant24Octobre = false): { document: DocumentAssemble; empreinte: string } {
  const base = calculAvant24Octobre && nombreGarants > 0
    ? { ...corps, html: corps.html.replace(`<br/>${mentionCadreCautionBail(nombreGarants)}`, "") }
    : corps;
  const document = ajouterPagesSignature(base, signataires, annexes, undefined, false, !calculAvant24Octobre);
  return { document, empreinte: empreinteSignatureBail(document.html, signataires) };
}

export function empreinteSignatureBail(html: string, signataires: SignataireBail[]): string {
  // Seule la date d'édition du cartouche est volatile ; les dates du contrat
  // et toutes les valeurs métier restent dans l'empreinte.
  const stable = html.replace(/(<div>Établi le )<span class="v">[^<]*<\/span>(<\/div>)/g,"$1[date d’édition]$2");
  return createHash("sha256").update(JSON.stringify({ html: stable, signataires })).digest("hex");
}

/**
 * Le contrat à signer et son empreinte. Options réservées au recalcul de l'empreinte d'un circuit déjà préparé
 * (`activerBailApresSignature`) : `presentationAncienne` (bail d'avant #331, mise en forme d'alors comprise),
 * `typographieArchivee` (présentation d'aujourd'hui, mise en forme d'avant la version g8), `telephoneGarantDuDossier`
 * (bail d'avant le 24/10), `noticeDuCircuit` (la notice déposée que le circuit portait, ou `null` : voir annexesSignatureBail).
 */
export async function assemblerSignatureBail(db: SupabaseClient, org: string, bail: string, options: { telephoneGarantDuDossier?: boolean; presentationAncienne?: boolean; typographieArchivee?: boolean; noticeDuCircuit?: string | null } = {}) {
  const ctx = await chargerContexteBail(db, org, bail);
  if ("erreur" in ctx) throw new Error(ctx.erreur);
  if (ctx.bail.etat !== "brouillon") throw new Error("Seul un bail brouillon peut être envoyé pour signature.");
  // Les personnes sorties ne doivent pas réapparaître dans le contrat à signer.
  const { data: parties, error } = await db.from("bail_personnes").select("person_id,date_depart").eq("bail_id", bail).eq("organization_id", org);
  if (error) throw new Error("Les parties du bail ne peuvent pas être vérifiées.");
  if ((parties ?? []).some(p => p.date_depart)) throw new Error("Le bail contient une personne sortie : vérifiez ses parties avant de préparer la signature.");
  const pouvoirs = ctx.bailleurs.some(p=>/sci|morale|soci[eé]t[eé]/i.test(p.qualite??""))
    ? await db.rpc("representants_actifs_bail",{p_bail:bail}) : {data:[],error:null};
  if(pouvoirs.error) throw new Error("Impossible de vérifier le pouvoir de signature de la SCI.");
  const { signataires, manquants } = partiesSignatureBail(ctx, true, {...options,pouvoirs:pouvoirs.data??[]});
  // Décision du 24/10 : le lien de confirmation du mobile part à l'adresse de chaque garant ; celle d'une autre personne
  // du bail la lui ferait recevoir (la base le refuse aussi).
  const adresse = (e: string) => e.trim().toLowerCase();
  for (const g of signataires) {
    if (g.qualite === "Garant" && adresse(g.email) && signataires.some(s => s.personId !== g.personId && adresse(s.email) === adresse(g.email))) {
      manquants.push(`${`${g.prenom} ${g.nom}`.trim() || "Garant"} : l’adresse e-mail du garant est celle d’une autre personne du bail. Renseignez l’adresse personnelle du garant : le lien de confirmation de son mobile lui est envoyé.`);
    }
  }
  const pieces = await annexesSignatureBail(db,org,bail,ctx,options.noticeDuCircuit);
  manquants.push(...pieces.manquants);
  const code = ctx.bail.chambre_id ? "bail_individuel" : ctx.bail.type === "colocation" ? "bail_colocation" : ctx.bail.type === "meuble" ? "bail_meuble" : "bail_nu";
  const archive: OptionsContrat = {};
  if (options.presentationAncienne) archive[presentationArchivee] = true;
  if (options.typographieArchivee) archive[typographieArchivee] = true;
  const modele = await MODELES[code].assembler(db, org, bail, options.presentationAncienne || options.typographieArchivee ? archive : undefined);
  if ("erreur" in modele) throw new Error(modele.erreur);
  const incomplet = refusDocumentIncomplet(modele.document);
  if (incomplet) manquants.push(...incomplet.manquants);
  const { document, empreinte } = documentSignatureBail(signatureEnEssai(org) ? marquerDocumentEssai(modele.document) : modele.document, signataires, pieces.annexes, ctx.garants.length, options.telephoneGarantDuDossier === true);
  return { ...modele, document, empreinte, signataires, manquants,annexes:pieces.annexes };
}

/** La suspension des nouveaux envois ne doit pas abandonner les dossiers déjà envoyés. */
export function configurationSuiviSignatureBail(env: Record<string,string|undefined> = process.env, prestataire: PrestataireSignature = prestataireSignature(env)): ConfigurationSignature | null {
  if (prestataire !== "zoho") return null;
  const config = configurationZohoSign(env);
  if (!config || !env.ZOHO_SIGN_WEBHOOK_SECRET?.trim()) return null;
  if (config.environnement === "sandbox") {
    // Les environnements déployés et les bases de production ne peuvent pas envoyer de vrais baux en sandbox.
    const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    try { if (!['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname) || env.VERCEL) return null; }
    catch { return null; }
  }
  return config;
}

/** Opt-in distinct : posséder une clé ne permet jamais d'envoyer une invitation. */
export function configurationSignatureBail(env: Record<string,string|undefined> = process.env, prestataire: PrestataireSignature = prestataireSignature(env), org?: string): ConfigurationSignature | null {
  if (prestataire !== "zoho") return null;
  const essai = Boolean(org && signatureEnEssai(org, env));
  return env.ZOHO_SIGN_BAIL_ACTIF === "true" || essai ? configurationSuiviSignatureBail(env, prestataire) : null;
}
