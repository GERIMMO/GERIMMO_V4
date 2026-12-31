"use client";

import { useContext, useEffect, useId, useState, useTransition } from "react";
import { CheckCircle2, FileSignature, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBaseEspace, useRacineEspace } from "@/components/racine-espace-contexte";
import { ETAPE_RECAPITULATIF_BAIL } from "@/lib/retour-bail-personne";
import { cibleChampBail } from "@/lib/documents/champs-bail-parcours";
import { EtapeComplementsBail } from "@/lib/etape-complements-bail";
import { actualiserSignatureBail, annulerSignatureBail, envoyerSignatureBail, lireSignatureBail, preparerSignatureBail, activerBailApresSignature, type VueSignatureBail } from "@/app/actions/signature-bail";

import { DOCUMENTS_ZOHO, type SelectionSignature } from "@/lib/politique-signature";
import { formaterDate } from "@/lib/ged";
import { confirmationEdlSurPlace, dateVisiteFr, LIBELLE_SIGNATURE_ELECTRONIQUE } from "@/lib/textes-signature-actes";
import { estResumeNoticeJoint } from "@/lib/documents-bail";
import { MARQUE } from "@/lib/marque";
import { AdresseEmail } from "@/components/adresse-email";

/** Le jour de Paris, « AAAA-MM-JJ » : borne de la date de la visite (jamais dans le futur). */
const aujourdhuiIso = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const instant = (iso: string) => new Date(iso).toLocaleString("fr-FR",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"});

const ETATS = { pret:"Prêt à relire",preparation:"Préparation de l’envoi",en_cours:"Signatures en cours",a_verifier:"Envoi à vérifier",termine:"Toutes les signatures reçues",annule:"Circuit annulé",refuse:"Signature refusée",expire:"Demande expirée" };
const PERSONNES: Record<string,string> = { signed:"Signé",notified:"Invitation envoyée",initiated:"À son tour",verified:"Identité vérifiée",processing:"Signature en cours",declined:"Refusé",error:"Invitation à vérifier",aborted:"Interrompu",consent_given:"Signature en cours" };

/** Filtre de présentation seulement : les actions conservent les manquants du serveur. */
export function ManquantsSignature({ manquants, manquantsDejaAffiches, corriger }: {
  manquants: string[]; manquantsDejaAffiches?: string[]; corriger?: (champ: string) => string;
}) {
  if (!manquants.length) return null;
  const visibles = manquants.filter(m => !manquantsDejaAffiches?.includes(m));
  return <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm">
    {visibles.length ? <><strong>À compléter avant l’envoi</strong><ul className="mt-2 list-disc pl-5 space-y-1">{visibles.map((m, i) => <li key={i}>{corriger ? <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={corriger(m)}>{m} →</a> : m}</li>)}</ul></>
      : <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="#bilan-bail">Complétez les points du bilan avant de préparer les signatures →</a>}
  </div>;
}

export function SignatureElectroniqueBail({orgId,bailId,selection,apresSignature,manquantsDejaAffiches}:{orgId:string;bailId:string;selection?:SelectionSignature;apresSignature?:React.ReactNode;manquantsDejaAffiches?:string[]}) {
  const titreId = useId();
  const cleSelection = JSON.stringify(selection);
  const base = useBaseEspace(orgId);
  const racine = useRacineEspace();
  const parcours = useContext(EtapeComplementsBail);
  const visible = Boolean(selection) || !parcours || parcours.etape === "recapitulatif";
  const revision = parcours?.revision;
  const [vue,setVue] = useState<VueSignatureBail | null>(null);
  const [occupe,demarrer] = useTransition();
  const [versionRelue,setVersionRelue] = useState<string | null>(null);
  const [confirmerAnnulation,setConfirmerAnnulation] = useState(false);
  // État des lieux (décision du 23/10) : date de la visite et case « établi contradictoirement, sur place ».
  const [visiteLe,setVisiteLe] = useState("");
  const [surPlace,setSurPlace] = useState(false);
  useEffect(()=>{
    if (!visible) return;
    let vivant=true;
    lireSignatureBail(orgId,bailId,cleSelection ? JSON.parse(cleSelection) : undefined).then(v=>{if(vivant)setVue(v);}).catch(()=>{if(vivant)setVue({erreur:"Le suivi des signatures n’a pas pu être chargé."});});
    return ()=>{vivant=false;};
  },[orgId,bailId,visible,revision,cleSelection]);
  function agir(action:()=>Promise<VueSignatureBail>) {
    demarrer(async()=>{
      try {const res=await action();setVue(v=>({...v,erreur:undefined,succes:undefined,...res}));setConfirmerAnnulation(false);}
      catch {setVue(v=>({...v,erreur:"La confirmation n’a pas été reçue. Actualisez le suivi avant de réessayer."}));}
    });
  }
  const c=vue?.circuit;
  const versionPdf = c ? `${cleSelection}:${c.id}:${c.document_id}:${c.pdf_hash}` : null;
  const relu = Boolean(versionPdf && versionRelue === versionPdf && !vue?.versionDepassee);
  const contratId = vue?.bailId ?? bailId;
  const code = selection?.code ?? "bail";
  const estBail = code === "bail";
  const actif=c && ["preparation","en_cours","a_verifier"].includes(c.etat);
  // Cautionnement (décision du 23/10) : tant que la caution n'a pas confirmé son mobile, « envoyer » lui adresse le lien.
  const attente = code==="cautionnement" && c?.etat==="pret" ? vue?.attenteCaution : undefined;
  const mobileCautionConfirme = code==="cautionnement" && Boolean(vue?.signataires?.some(p=>p.qualite==="Garant"&&p.telephoneConfirmeLe));
  // Relecture du 24/10 : un acte de cautionnement envoyé avant la confirmation du mobile par la caution (circuits ouverts
  // au déploiement) garde le numéro de la fiche ; l'écran le dit au lieu d'affirmer le contraire.
  const cautionSansConfirmation = code==="cautionnement" && Boolean(actif) && !c?.signataires.some(p=>p.qualite==="Garant"&&p.telephoneConfirmeLe);
  // Bail (décision du 24/10) : chaque garant confirme lui-même son mobile (ou son numéro confirmé pour l'acte de
  // cautionnement est repris) ; le bail attend tant qu'un garant n'a pas confirmé.
  const garantsBail = estBail ? (vue?.signataires ?? []).filter(p=>p.qualite==="Garant") : [];
  const garantsEnAttente = c?.etat==="pret" ? garantsBail.filter(p=>!p.telephoneConfirmeLe) : [];
  const liensGarants = new Map((vue?.attenteGarants ?? []).map(a=>[a.personId,a]));
  const attenteGarant = garantsEnAttente.some(p=>liensGarants.get(p.personId)?.etat==="en_attente");
  const liensGarantsEnvoyes = garantsEnAttente.some(p=>liensGarants.has(p.personId));
  // Un bail envoyé avant le 24/10 : son garant signe avec le numéro de sa fiche ; l'écran le dit.
  const garantSansConfirmation = estBail && Boolean(actif) && Boolean(c?.signataires.some(p=>p.qualite==="Garant"&&!p.telephoneConfirmeLe));
  const quiConfirme = code==="cautionnement" ? "la caution" : "le garant";
  // Relecture du 24/10 : la visite confirmée est celle que porte l'état des lieux (« Établi le »), préremplie et
  // verrouillée ; la saisie libre ne reste que si cette date n'a pas pu être lue (la base la compare de toute façon).
  const visite = vue?.dateEdl ? vue.dateEdl.slice(0,10) : visiteLe;
  const edlConfirme = code!=="edl" || (surPlace && Boolean(dateVisiteFr(visite)) && visite<=aujourdhuiIso());
  const parties=c && !["annule","refuse","expire"].includes(c.etat)?c.signataires:vue?.signataires??[];
  const signes=parties.filter(p=>p.statut==="signed").length;
  const pieces=c && !["annule","refuse","expire"].includes(c.etat)?c.annexes:vue?.annexes??[];
  // Phase 3, reprise du lot 45 (T15) : le résumé de la notice établi par Gerimmo n'est pas une annexe du contrat. L'écran le
  // liste à part, comme la page de garde du dossier (« Document d’information joint ») ; les autres pièces restent les annexes.
  const annexes=pieces.filter(a=>!estResumeNoticeJoint(a));
  const resumesJoints=pieces.filter(estResumeNoticeJoint);
  const lienPiece=(a:{id:string;titre:string})=><li key={a.id}><a className="inline-flex min-h-11 items-center underline underline-offset-4" href={`${base}/documents/${a.id}/fichier`} target="_blank" rel="noreferrer">{a.titre}</a></li>;
  function corriger(champ:string) {
    // Décision du 24/11/2026 (Q46) : la consigne « Déposez la notice d’information officielle… » mène à la carte du dépôt.
    if (/notice d’information officielle/i.test(champ)) return "#notice-deposee";
    if (/annexe|notice|règlement|version PDF|diagnostic|étape Documents/i.test(champ)) return "#etape-bail-5";
    if (/signataire|propriétaire|locataire|rôles|e-mail|SMS|représentant/i.test(champ)) return "#etape-bail-2";
    const retour = estBail && parcours ? { bailId: contratId, etape: ETAPE_RECAPITULATIF_BAIL } : undefined;
    return cibleChampBail(champ, orgId, racine, retour).href;
  }
  if (!visible) return null;
  return <section aria-labelledby={titreId} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4 [&_button]:h-auto [&_button]:min-h-10 [&_button]:max-w-full [&_button]:whitespace-normal">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 gap-3"><span className="shrink-0 rounded-xl bg-primary/10 p-2.5 text-primary h-fit"><FileSignature size={22}/></span><div className="min-w-0">
        <h4 id={titreId} className="font-semibold text-base">{LIBELLE_SIGNATURE_ELECTRONIQUE} · {DOCUMENTS_ZOHO[code]}</h4>
        <p className="text-sm text-muted-foreground">{code === "devis_artisan" ? "L’offre validée par l’artisan est jointe sans modification. Les propriétaires signent leur acceptation." : "Un document commun, les propriétaires signent en dernier."}</p>
      </div></div>
      {c&&<span className={`rounded-full px-3 py-1 text-xs font-semibold ${c.etat==="termine"?"bg-success-soft text-foreground":"bg-primary/10 text-primary"}`}>{attente?.etat==="en_attente"&&!mobileCautionConfirme?"En attente de la caution":attenteGarant?"En attente du garant":ETATS[c.etat]}</span>}
    </header>
    {!vue&&<p role="status" className="text-sm text-muted-foreground">Chargement des signataires…</p>}
    {vue?.mode==="indisponible"&&<p role="status" className="rounded-xl bg-warning-soft p-3 text-sm">{vue.fermeture ?? <><strong>Signature en ligne en préparation.</strong> Vous pouvez vérifier les personnes et préparer le PDF. L’envoi sera disponible après la connexion et les essais du prestataire. Aucun e-mail ne part pendant cette préparation.</>}</p>}
    {vue?.mode==="sandbox"&&<p role="status" className="rounded-xl bg-warning-soft p-3 text-sm font-medium">Environnement d’essai : documents fictifs uniquement.</p>}
    {vue?.essai&&<p role="status" className="rounded-xl bg-warning-soft p-3 text-sm font-medium">Essai sans engagement · le document et les invitations sont fictifs. Cet essai ne met aucun logement en location.</p>}
    {code==="cautionnement"&&!cautionSansConfirmation&&<div>
      <p className="text-sm">La caution confirme son numéro de mobile avant la signature de l’acte.</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
        <p className="rounded-xl bg-primary/5 p-3 text-sm">Avant l’envoi, la caution confirme elle-même son numéro de mobile, par un lien reçu par e-mail : le numéro de sa fiche n’est pas utilisé. Elle renseigne ensuite elle-même la mention de caution dans Zoho ; le bailleur la vérifie avant de signer à son tour. Une copie du bail est jointe.</p>
      </details>
    </div>}
    {cautionSansConfirmation&&<div role="status" className="rounded-xl bg-warning-soft p-3 text-sm">
      <p>Cet acte a été envoyé avant que la caution confirme elle-même son numéro de mobile : son code de signature part au numéro saisi sur sa fiche.</p>
      <p className="mt-1">Annulez ce circuit, puis préparez et envoyez de nouveau l’acte : la caution recevra un lien pour confirmer son numéro.</p>
    </div>}
    {estBail&&garantsBail.length>0&&!garantSansConfirmation&&<div>
      <p className="text-sm">Le bail est envoyé en signature dès que tous les garants ont confirmé leur numéro de mobile.</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
        <p className="rounded-xl bg-primary/5 p-3 text-sm">Avant l’envoi, chaque garant confirme lui-même son numéro de mobile, par un lien reçu par e-mail : le numéro de sa fiche n’est pas utilisé. S’il l’a déjà confirmé pour son acte de cautionnement, ce numéro est repris sans nouveau lien. Le bail part en signature dès que tous les garants ont confirmé.</p>
      </details>
    </div>}
    {garantSansConfirmation&&<div role="status" className="rounded-xl bg-warning-soft p-3 text-sm">
      <p>Ce bail a été envoyé avant que les garants confirment eux-mêmes leur numéro de mobile : leur code de signature part au numéro saisi sur leur fiche.</p>
      <p className="mt-1">Pour appliquer la confirmation, annulez ce circuit, puis préparez et envoyez de nouveau le bail : chaque garant recevra un lien, ou son numéro déjà confirmé pour l’acte de cautionnement sera repris.</p>
    </div>}
    {!!parties.length&&<ol className="divide-y divide-border rounded-xl border border-border">
      {parties.map((p,i)=><li key={p.personId} className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 p-3 md:flex md:flex-wrap md:gap-3">
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${p.statut==="signed"?"bg-success-soft":"bg-muted"}`}>{p.statut==="signed"?<CheckCircle2 size={18}/>:i+1}</span>
        <div className="min-w-0 flex-1"><p className="font-medium text-sm break-words">{p.prenom} {p.nom} <span className="font-normal text-muted-foreground">· {p.qualite}</span></p>
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]"><span>{p.email ? <AdresseEmail adresse={p.email} /> : "E-mail manquant"}</span><span className="block whitespace-nowrap md:inline"><span className="hidden md:inline"> · </span>{(code==="cautionnement"||estBail)&&p.qualite==="Garant"&&(!c||c.etat==="pret")?(p.telephoneConfirmeLe?`${p.telephone} · confirmé par ${quiConfirme}`:`Mobile à confirmer par ${quiConfirme}`):p.telephone||"Téléphone manquant"}</span></p></div>
        <span className="col-start-2 text-xs text-muted-foreground">{p.statut?PERSONNES[p.statut]??"À vérifier":"À vérifier avant l’envoi"}</span>
        {p.preuveDocumentId&&<a className="col-start-2 text-xs underline" href={`${base}/documents/${p.preuveDocumentId}/fichier`} target="_blank" rel="noreferrer">Preuve de signature<span className="sr-only"> de {p.prenom} {p.nom}</span></a>}
      </li>)}
    </ol>}
    {!!vue?.manquants?.length&&!actif&&c?.etat!=="termine"&&<ManquantsSignature manquants={vue.manquants} manquantsDejaAffiches={estBail ? manquantsDejaAffiches : undefined} corriger={estBail ? corriger : undefined}/>}
    {!!annexes.length&&<div className="text-sm"><p className="font-medium">Annexes jointes au contrat · {annexes.length}</p><ul className="mt-1 grid gap-x-4 sm:grid-cols-2">{annexes.map(lienPiece)}</ul></div>}
    {!!resumesJoints.length&&<div className="text-sm" data-document-information-joint><p className="font-medium">Document d’information joint</p><div>
      <p className="text-sm">Le document d’information accompagne le contrat dans le dossier de signature.</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
        <p className="text-xs text-muted-foreground">Ce résumé, établi par {MARQUE.nom}, accompagne le contrat dans le même dossier de signature. Il n’est pas une annexe du contrat et ne remplace pas la notice d’information officielle, que le bailleur remet au locataire avec le contrat.</p>
      </details>
    </div><ul className="mt-1 grid gap-x-4 sm:grid-cols-2">{resumesJoints.map(lienPiece)}</ul></div>}
    {code==="edl"&&c&&c.etat!=="pret"&&c.confirmation_sur_place?.texte&&<div className="rounded-xl border border-border p-3 text-sm"><p className="font-medium">Confirmation du bailleur avant l’envoi</p><p>{c.confirmation_sur_place.texte}</p><p className="text-xs text-muted-foreground">Donnée le {instant(c.confirmation_sur_place.confirme_le)}, depuis l’espace propriétaire. Elle est conservée avec ce circuit de signature.</p></div>}
    {actif&&<div className="space-y-2"><div className="flex justify-between text-sm"><span>Progression</span><span>{signes} / {parties.length} signatures</span></div><progress className="h-2 w-full accent-primary" max={Math.max(1,parties.length)} value={signes} aria-label="Signatures reçues"/><p className="text-xs text-muted-foreground">Le PDF envoyé reste inchangé. Chaque personne reçoit son invitation lorsque vient son tour.</p></div>}
    {c?.etat==="pret"&&<div className="rounded-xl bg-muted/40 p-3 space-y-3">
      {vue?.versionDepassee&&<p role="alert" className="text-sm text-destructive">Le dossier a changé ou la préparation est trop ancienne. Actualisez le PDF et relisez la nouvelle version avant l’envoi.</p>}
      <a className="font-medium text-sm underline" href={`${base}/documents/${c.document_id}/fichier`} target="_blank" rel="noreferrer">1. Ouvrir et relire le PDF à signer</a>
      <p className="text-xs text-muted-foreground">Les signatures devront être recueillies avant le {formaterDate(c.expire_le)}.</p>
      <label className="flex items-start gap-2 text-sm"><input className="mt-1 size-4 accent-primary" type="checkbox" checked={relu} onChange={e=>setVersionRelue(e.target.checked ? versionPdf : null)} disabled={occupe||vue?.versionDepassee}/><span>J’ai relu ce PDF et vérifié l’identité, les coordonnées et l’ordre de tous les signataires.</span></label>
      {code==="edl"&&<div className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
        <label className="block space-y-1"><span className="font-medium">Date de la visite</span>
          <input type="date" className="block h-10 rounded-md border border-input bg-transparent px-2" value={visite} max={aujourdhuiIso()} readOnly={Boolean(vue?.dateEdl)} onChange={e=>{if(!vue?.dateEdl){setVisiteLe(e.target.value);setSurPlace(false);}}} disabled={occupe}/></label>
        {vue?.dateEdl&&<p className="text-xs text-muted-foreground">C’est la date portée par l’état des lieux ({formaterDate(vue.dateEdl)}). Si elle est inexacte, corrigez l’état des lieux puis préparez un nouveau PDF.</p>}
        <label className="flex items-start gap-2"><input className="mt-1 size-4 accent-primary" type="checkbox" checked={surPlace} onChange={e=>setSurPlace(e.target.checked)} disabled={occupe||!dateVisiteFr(visite)}/><span>{confirmationEdlSurPlace(dateVisiteFr(visite)||"…")}</span></label>
        <p className="text-xs text-muted-foreground">La date, votre confirmation, son heure et son auteur sont conservées avec ce circuit de signature et affichées dans le suivi de ce circuit.</p>
      </div>}
      {attente&&!mobileCautionConfirme&&<p role="status" className="rounded-xl bg-warning-soft p-3 text-sm">{attente.etat==="expire"
        ?<>Le lien de confirmation préparé le {instant(attente.envoyeLe)} a expiré sans confirmation. Envoyez-lui un nouveau lien.</>
        :<><strong>En attente de la caution.</strong> Lien de confirmation préparé le {instant(attente.envoyeLe)} ; il expire le {instant(attente.expireLe)}. Sa confirmation du mobile est nécessaire avant l’envoi en signature.</>}</p>}
      {garantsEnAttente.filter(p=>liensGarants.has(p.personId)).map(p=>{const lien=liensGarants.get(p.personId)!;return <div key={p.personId} role="status" className="space-y-2 rounded-xl bg-warning-soft p-3 text-sm">
        <p>{lien.etat==="expire"
          ?<>Le lien de confirmation de {p.prenom} {p.nom}, préparé le {instant(lien.envoyeLe)} a expiré sans confirmation. Envoyez-lui un nouveau lien.</>
          :<><strong>En attente du garant {p.prenom} {p.nom}.</strong> Lien de confirmation préparé le {instant(lien.envoyeLe)} ; il expire le {instant(lien.expireLe)}. Chaque garant doit confirmer son mobile avant l’envoi du bail en signature.</>}</p>
        <Button variant="outline" disabled={occupe||vue?.versionDepassee||vue?.mode==="indisponible"} onClick={()=>agir(()=>envoyerSignatureBail(orgId,contratId,c.id,{garant:p.personId}))}>{lien.etat==="expire"?"Envoyer un nouveau lien":"Renvoyer le lien"}<span className="sr-only"> à {p.prenom} {p.nom}</span></Button>
      </div>;})}
      <Button disabled={occupe||!relu||!edlConfirme||vue?.versionDepassee||vue?.mode==="indisponible"} onClick={()=>agir(()=>envoyerSignatureBail(orgId,contratId,c.id,code==="edl"?{visiteLe:visite,surPlace}:undefined))}><Mail size={16}/>{occupe?"Traitement…":code==="cautionnement"&&!mobileCautionConfirme?(attente?"2. Renvoyer le lien à la caution":"2. Envoyer le lien de confirmation à la caution"):garantsEnAttente.length&&liensGarantsEnvoyes?"2. Renvoyer le lien aux garants en attente":"2. Envoyer ce document pour signature"}</Button>
    </div>}
    {c?.etat==="termine"&&<div className="rounded-xl bg-success-soft p-3 space-y-3"><p className="flex items-center gap-2 font-medium text-sm"><ShieldCheck size={18}/>Document signé et preuves enregistrés dans Documents.</p>
      <a className="block underline text-sm" href={`${base}/documents/${c.document_signe}/fichier`} target="_blank" rel="noreferrer">Télécharger le document signé</a>
      {code==="devis_artisan"&&c.environnement==="production"&&!vue?.essai&&apresSignature}
      {estBail&&c.environnement==="production"&&!vue?.essai&&<Button disabled={occupe} onClick={()=>agir(()=>activerBailApresSignature(orgId,contratId,c.id))}>Activer le bail signé</Button>}
      {estBail&&<p className="text-xs text-muted-foreground">La mise en location applique les contrôles habituels du dossier. Un document d’essai n’active jamais un bail réel.</p>}
    </div>}
    {(vue?.erreur||c?.erreur)&&<p role="alert" className="text-sm text-destructive">{vue?.erreur||c?.erreur}</p>}
    {vue?.succes&&<p role="status" className="text-sm font-medium">{vue.succes}</p>}
    <div className="flex flex-wrap gap-2">
      {!actif&&(c?.etat!=="termine"||(!estBail&&code!=="edl"&&code!=="devis_artisan"))&&<Button variant="outline" disabled={occupe||!vue?.signataires?.length||Boolean(vue.manquants?.length)} onClick={()=>{setVersionRelue(null);agir(()=>preparerSignatureBail(orgId,contratId,selection));}}>{c?.etat==="pret"?"Actualiser le PDF préparé":c?.etat==="termine"?"Préparer un nouveau document":"Préparer le PDF et son circuit"}</Button>}
      <Button variant="outline" disabled={occupe} onClick={()=>agir(()=>c?actualiserSignatureBail(orgId,contratId,c.id):lireSignatureBail(orgId,contratId,selection))}><RefreshCw size={14}/>Actualiser le suivi</Button>
      {c&&(actif||c.etat==="pret")&&<Button variant="ghost" disabled={occupe} onClick={()=>setConfirmerAnnulation(true)}>Annuler le circuit</Button>}
    </div>
    {confirmerAnnulation&&c&&<div role="group" aria-label="Confirmation d’annulation" className="rounded-xl border border-destructive/30 p-3 text-sm space-y-2"><p>Arrêter ce circuit et ses invitations ? Le contrat déjà signé par toutes les parties ne peut plus être annulé ici.</p><div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={occupe} onClick={()=>agir(()=>annulerSignatureBail(orgId,contratId,c.id))}>Confirmer l’annulation</Button><Button variant="outline" disabled={occupe} onClick={()=>setConfirmerAnnulation(false)}>Conserver le circuit</Button></div></div>}
    <p className="text-xs text-muted-foreground">Le lien de signature et le code SMS ne nécessitent pas de compte {MARQUE.nom}. {code !== "devis_artisan" && "L’acte de cautionnement reste un document distinct. L’état des lieux se signe lors de la visite contradictoire."}</p>
  </section>;
}
