"use client";
import { messageDuChamp } from "@/lib/message-champ";
import { AvertissementClauses } from "./avertissement-clauses";
import { avertissementsCoherenceLoyer } from "@/lib/coherence-loyer";
import { AvertissementsLoyer } from "@/components/avertissements-loyer";
import { useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, CheckCheck, History } from "lucide-react";
import { initialiserParcoursBail } from "@/lib/initialiser-parcours-bail";
import { CHAMPS_LOYER_REPRIS, periodeBailPrecedent, premiereEntreePossible, type SortieDeLocation, type BailPrecedent } from "@/lib/reprise-bail-precedent";
import { CompletudeBail } from "@/lib/suivi-enregistrement";
import { champBailManquant } from "@/lib/reperes-bail";
import { eur, formaterDate } from "@/lib/ged";
import { Modale } from "@/components/ui/modale";
import { Button } from "@/components/ui/button";
import styles from "./formulaire-parcours-bail.module.css";
import { EtapeComplementsBail } from "@/lib/etape-complements-bail";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { modifierEtapeBail } from "@/app/actions/etapes-bail";
import { chercherReferenceIrlBail, type RetourReferenceIrlBail } from "@/app/actions/irl-reference-bail";
import type { EtatBail } from "@/app/actions/baux";
import { CHAMPS_ETAPE_BAIL, ETAPES_BAIL, champsDifferents, memeValeurEtapeBail, type EtapeSaisieBail, type ValeursParcoursBail } from "@/lib/champs-etape-bail";
import { Input } from "@/components/ui/input";
import { LabelBail as Label } from "@/components/pastille-bail";
import { lireMontantFacultatif } from "@/lib/saisie-montant";
import { MARQUE } from "@/lib/marque";
import { nombreAffiche } from "@/lib/nombre-affiche";

type IndiceReference = Extract<RetourReferenceIrlBail, { indice: unknown }>["indice"];

function valeursIndice(indice: IndiceReference) {
  return { irl_trimestre: `${indice.trimestre} ${indice.annee}`, irl_valeur: String(indice.valeur) };
}

type Champ = { nom:string; titre:string; type?:"number"|"montant"|"date"|"textarea"; options?:[string,string][]; requis?:boolean; aide?:string; visible?:(v:Record<string,string>)=>boolean; min?:number; max?:number; entier?:boolean };
type Groupe = { etapes:string[]; titre:string; aide?:string; agence?:boolean; repliable?:boolean; resume?:string; ancre?:string; champs:Champ[] };
const ouiNon:[string,string][]=[["","À confirmer"],["true","Oui"],["false","Non"]];
const choix:[string,string][]=[["true","Oui"],["false","Non"]];
const recent=(v:Record<string,string>)=>v.precedente_location==="recente";
// Le champ « justification » apparaît dès qu'un complément est saisi : lu comme le serveur (« 40,50 » vaut 40,5), jamais par Number().
export const complementPositif=(brut:string|undefined)=>{const lu=lireMontantFacultatif(brut??"");return "montant" in lu&&(lu.montant??0)>0;};
const groupes:Groupe[]=[
 {etapes:["bail"],titre:"Le contrat",champs:[
  {nom:"type",titre:"Type de bail",requis:true,options:[["nu","Location nue"],["meuble","Location meublée"],["colocation","Colocation · contrat commun"],["colocation_individuelle","Colocation · contrat individuel"]]},
  {nom:"chambre_id",titre:"Chambre privative",requis:true,visible:v=>v.type==="colocation_individuelle"},
  {nom:"date_debut",titre:"Date d’entrée",type:"date",requis:true},
  {nom:"date_conclusion_prevue",titre:"Date prévue du contrat",type:"date",aide:"La date prévue sur le contrat ; elle ne vaut pas signature."},
 ]},
 {etapes:["bail"],titre:"Option étudiante",repliable:true,resume:"Durée de 9 mois pour un étudiant",champs:[
  {nom:"meuble_etudiant",titre:"Bail étudiant de 9 mois",options:choix,visible:v=>v.type==="meuble"||((v.type==="colocation"||v.type==="colocation_individuelle")&&v.logement_meuble==="true")},
 ]},
 {etapes:["loyer"],titre:"Loyer et charges",aide:"Saisissez 0 lorsqu’un montant est nul.",champs:[
  {nom:"loyer_hc",titre:"Loyer hors charges (€)",type:"montant",requis:true},
  {nom:"charges",titre:"Charges mensuelles (€)",type:"montant",requis:true},
  {nom:"depot_garantie",titre:"Dépôt de garantie (€)",type:"montant",requis:true,aide:"Le plafond est vérifié selon le type de bail et le caractère meublé du logement."},
  {nom:"jour_echeance",titre:"Jour d’échéance",type:"number",requis:true,min:1,max:28,entier:true,aide:"Chaque mois, entre le 1er et le 28."},
  {nom:"charges_mode",titre:"Mode de charges",options:[["provision","Provision avec régularisation annuelle"],["forfait","Forfait sans régularisation"]]},
 ]},
 {etapes:["loyer"],titre:"Précédente location",ancre:"complements-precedent",champs:[
  {nom:"precedente_location",titre:"Situation du logement",options:[["","À confirmer"],["premiere","Première location"],["ancienne","Ancien locataire parti depuis au moins 18 mois"],["recente","Ancien locataire parti depuis moins de 18 mois"]]},
  {nom:"dernier_loyer",titre:"Précédent loyer hors charges (€)",type:"montant",visible:recent},
  {nom:"dernier_loyer_versement",titre:"Date du dernier versement",type:"date",visible:recent},
  {nom:"precedent_loyer_revise",titre:"Ce loyer a-t-il été révisé ?",options:ouiNon,visible:recent},
  {nom:"dernier_loyer_revision",titre:"Date de la dernière révision",type:"date",visible:v=>recent(v)&&v.precedent_loyer_revise==="true"},
 ]},
 {etapes:["loyer"],titre:"Révision et paiement",repliable:true,ancre:"complements-paiement",resume:"Révision annuelle, fixation et modalités de paiement",champs:[
  {nom:"revision_irl",titre:"Révision annuelle du loyer (IRL)",options:choix},
  {nom:"irl_trimestre",titre:"Trimestre IRL",options:[["","À confirmer"],["T1","T1"],["T2","T2"],["T3","T3"],["T4","T4"]],visible:v=>v.revision_irl==="true"},
  {nom:"irl_valeur",titre:"Valeur de l’IRL de référence",type:"montant",visible:v=>v.revision_irl==="true"},
  {nom:"fixation_loyer",titre:"Fixation initiale du loyer",options:[["","À confirmer"],["libre","Librement fixé"],["plafonnement","Plafonnement en zone d’encadrement"],["reevaluation","Réévaluation après travaux"]]},
  {nom:"paiement_echeance",titre:"Paiement du loyer",options:[["echoir","À échoir (d’avance)"],["echu","À terme échu"]]},
  {nom:"lieu_paiement",titre:"Lieu ou modalités de paiement",aide:"Exemple : virement au bailleur."},
 ]},
 {etapes:["loyer"],titre:"Honoraires",ancre:"complements-honoraires",agence:true,aide:"À renseigner pour une location gérée par une agence. Indiquez 0 si aucun honoraire n’est facturé. Le contrat rappelle la loi et répartit ces montants ; le détail des prestations réellement réalisées et les autres prestations facturées au bailleur ne s’y impriment pas : écrivez-les dans les clauses particulières.",champs:[
  {nom:"zone_honoraires",titre:"Zone des honoraires",options:[["","À confirmer"],["tres_tendue","Très tendue"],["tendue","Tendue"],["autre","Autre zone"]]},
  {nom:"honoraires_bailleur",titre:"Visite, dossier, bail — bailleur (€ TTC)",type:"montant"},
  {nom:"honoraires_locataire",titre:"Visite, dossier, bail — locataire (€ TTC)",type:"montant"},
  {nom:"honoraires_edl_bailleur",titre:"État des lieux — bailleur (€ TTC)",type:"montant"},
  {nom:"honoraires_edl_locataire",titre:"État des lieux — locataire (€ TTC)",type:"montant"},
 ]},
 {etapes:["documents"],titre:"Montants figurant sur le DPE",ancre:"complements-energie",aide:"À reprendre dans le rapport si ces informations ne sont pas encore renseignées.",champs:[
  {nom:"dpe_depenses_min",titre:"Dépenses annuelles minimales (€)",type:"montant"},
  {nom:"dpe_depenses_max",titre:"Dépenses annuelles maximales (€)",type:"montant"},
  {nom:"dpe_annees_reference",titre:"Année(s) des prix de l’énergie",aide:"Par exemple : 2021, 2022 et 2023, selon le DPE."},
 ]},
 {etapes:["clauses"],titre:"Règles locales",ancre:"complements-conditions",champs:[
  {nom:"encadrement_loyer",titre:"Loyers de référence imposés par arrêté local",options:ouiNon,aide:"Une zone tendue n’est pas nécessairement soumise aux loyers de référence."},
  {nom:"loyer_reference",titre:"Loyer de référence (€/m²)",type:"montant",visible:v=>v.encadrement_loyer==="true"},
  {nom:"loyer_reference_majore",titre:"Loyer de référence majoré (€/m²)",type:"montant",visible:v=>v.encadrement_loyer==="true"},
  {nom:"complement_loyer",titre:"Complément de loyer (€)",type:"montant",visible:v=>v.encadrement_loyer==="true"},
  {nom:"complement_justification",titre:"Justification du complément",visible:v=>v.encadrement_loyer==="true"&&complementPositif(v.complement_loyer),aide:"À préciser si un complément est appliqué."},
  {nom:"servitude_residence_principale",titre:"Servitude de résidence principale",options:ouiNon,aide:"À vérifier dans les règles d’urbanisme applicables au logement."},
 ]},
 {etapes:["clauses"],titre:"Clauses de résiliation",ancre:"complements-resiliation",repliable:true,resume:"Défaut d’assurance et troubles de voisinage : clauses proposées, modifiables",champs:[
  {nom:"clause_resolutoire_assurance",titre:"Défaut d’assurance",options:choix},
  {nom:"clause_resolutoire_troubles",titre:"Troubles de voisinage jugés",options:choix},
  {nom:"clause_resolutoire_servitude",titre:"Non-respect de la servitude",options:choix,visible:v=>v.servitude_residence_principale==="true"},
  // Textes officiels, lot T2 (R20-A1, R17-A2) : la durée réduite n'existe pas en location meublée (champ masqué) ; en location
  // nue, Gerimmo ne sait pas encore préparer ce contrat et le dit avant que l'utilisateur ne remplisse le champ.
  {nom:"duree_reduite_evenement",titre:"Événement justifiant une durée réduite",visible:v=>!(v.type==="meuble"||((v.type==="colocation"||v.type==="colocation_individuelle")&&v.logement_meuble==="true")),aide:`Laissez vide pour un bail de la durée normale. ${MARQUE.nom} ne sait pas encore préparer un bail à durée réduite : si ce champ est rempli, le contrat n’est pas produit.`},
 ]},
 {etapes:["clauses"],titre:"Travaux et accords particuliers",repliable:true,ancre:"complements-travaux",resume:"À compléter seulement si vous avez prévu des dispositions particulières",champs:[
  {nom:"travaux_recents",titre:"Travaux récents du bailleur",type:"textarea"},
  {nom:"travaux_recents_montant",titre:"Montant de ces travaux (€)",type:"montant",visible:v=>Boolean(v.travaux_recents?.trim()),aide:"À renseigner si des travaux sont indiqués."},
  {nom:"travaux_locataire",titre:"Travaux à la charge du locataire",type:"textarea"},
  {nom:"clauses_particulieres",titre:"Clauses particulières",type:"textarea"},
 ]},
];
const champsParNom=new Map(groupes.flatMap(g=>g.champs).map(c=>[c.nom,c]));
const ETAPES_SAISIE=["bail","loyer","documents","clauses"] as const;
const libelleChamp=(nom:string)=>champsParNom.get(nom)?.titre.replace(/\s*\([^)]*\)$/,"")??nom;

export function FormulaireParcoursBail({orgId,bailId,defauts,bailPrecedent,sorties = [],agence,meuble,chambres,surfaceHabitable,lienChambres}:{orgId:string;bailId:string;defauts:ValeursParcoursBail;bailPrecedent?:BailPrecedent|null;sorties?:SortieDeLocation[];agence:boolean;meuble:boolean;chambres:{id:string;nom:string}[];surfaceHabitable?:number|null;lienChambres?:string}) {
 const parcours=useContext(EtapeComplementsBail);
 const etape=parcours?.etape??"bail";
 const controle=useContext(CompletudeBail);
 const formulaireRef=useRef<HTMLFormElement>(null);
 const envoiRef=useRef(false);
 const [valeurs,setValeurs]=useState<Record<string,string>>(()=>initialiserParcoursBail(defauts,meuble));
 const entreeMin = premiereEntreePossible(sorties, valeurs.type === "colocation_individuelle" ? valeurs.chambre_id : null);
 // Dernières valeurs enregistrées connues de cette fenêtre. Envoyées avec la saisie, elles
 // permettent au serveur de refuser d’écraser une étape enregistrée entre-temps ailleurs (CB-01).
 const [lues,setLues]=useState<Record<string,string>>(()=>initialiserParcoursBail(defauts,meuble));
 const destinationDemandee=useRef<string|null>(null);
 const destinationEnvoi=useRef<string|null>(null);
 const [demande,setDemande]=useState<string|null>(null);
 // Le bouton Retour du navigateur change l’étape sous la fenêtre : elle se referme
 // au lieu d’agir sur l’étape nouvellement affichée.
 const [etapeDemande,setEtapeDemande]=useState(etape);
 if(etapeDemande!==etape){setEtapeDemande(etape);setDemande(null);}
 const boutonEnregistrer=useRef<HTMLButtonElement>(null);
 const [ouverts,setOuverts]=useState<Record<string,boolean>>({});
 useEffect(()=>{
   const ouvrirCible=(hash:string)=>{
     const groupe=groupes.find(g=>g.ancre===hash.replace(/^#/,""));
     if(groupe?.repliable)setOuverts(v=>({...v,[groupe.titre]:true}));
   };
   const sync=()=>ouvrirCible(location.hash);
   const clic=(event:MouseEvent)=>{
     const lien=(event.target as Element).closest('a[href^="#"]');
     if(lien)ouvrirCible(lien.getAttribute("href")??"");
   };
   sync();window.addEventListener("hashchange",sync);document.addEventListener("click",clic);
   return()=>{window.removeEventListener("hashchange",sync);document.removeEventListener("click",clic);};
 },[etape]);
 // Lire la valeur pendant l’événement : une mise à jour différée ne doit pas
 // relire un champ DOM déjà restauré par React ou par une actualisation.
 const [erreursNatives,setErreursNatives]=useState<Record<string,string>>({});
 const modifierValeur=(nom:string,valeur:string)=>{setErreursNatives(v=>({...v,[nom]:""}));setValeurs(v=>({
   ...v,[nom]:valeur,
   ...(nom==="type"&&valeur==="colocation_individuelle"&&!v.chambre_id&&chambres.length===1?{chambre_id:chambres[0].id}:{}),
 }));};
 const [retourEtape,setRetourEtape]=useState("");
 const [modifie,setModifie]=useState(false);
 const [lectureIrl, setLectureIrl] = useState<{ cle: string; retour: RetourReferenceIrlBail } | null>(null);
 const [tentativeIrl, setTentativeIrl] = useState(0);
 const dateContrat = valeurs.date_conclusion_prevue ?? "";
 const cleIrl = `${dateContrat}:${tentativeIrl}`;
 const revisionIrl = etape === "loyer" && valeurs.revision_irl === "true";
 const referenceVide = !valeurs.irl_trimestre && !valeurs.irl_valeur;
 const peutChercherIrl = revisionIrl && ((referenceVide && Boolean(dateContrat)) || tentativeIrl > 0);
 const retourIrl = lectureIrl?.cle === cleIrl ? lectureIrl.retour : null;
 useEffect(() => {
   if (!peutChercherIrl || retourIrl) return;
   let abandon = false;
   chercherReferenceIrlBail(orgId, bailId, dateContrat).catch(() => ({
     erreur: "La recherche Insee est indisponible. Réessayez ou renseignez l’indice vous-même.",
   })).then(retour => {
     if (abandon) return;
     setLectureIrl({ cle: cleIrl, retour });
     if (referenceVide && "indice" in retour && !retour.provisoire) {
       setValeurs(v => v.irl_trimestre || v.irl_valeur ? v : { ...v, ...valeursIndice(retour.indice) });
       setModifie(true);
     }
   });
   return () => { abandon = true; };
 }, [peutChercherIrl, retourIrl, orgId, bailId, dateContrat, cleIrl, referenceVide]);
 const {etat,soumettre,enCours}=useActionFormulaire<EtatBail>(async (ancien,form)=>{
   const active=etape as EtapeSaisieBail;
   setRetourEtape(active);
   if(active==="documents"&&(form.get("continuer")==="1"||destinationEnvoi.current)) {
     const fichiers=document.getElementById("documents-bail")?.querySelectorAll<HTMLInputElement>('input[type="file"]');
     if(Array.from(fichiers??[]).some(champ=>Boolean(champ.files?.length))) {
       return {erreur:"Un fichier est sélectionné mais pas encore déposé. Utilisez le bouton de dépôt de son formulaire avant de continuer."};
     }
   }
   const res=await modifierEtapeBail(orgId,bailId,active,ancien,form);
   if(res.modifieesAilleurs) {
     const recentes=res.modifieesAilleurs;
     // Un champ resté tel que lu reprend la valeur enregistrée ailleurs ; une saisie différente est conservée.
     setValeurs(v=>({...v,...Object.fromEntries(Object.entries(recentes).filter(([nom])=>memeValeurEtapeBail(nom,v[nom],lues[nom])))}));
     setLues(l=>({...l,...recentes}));
   }
   if(res.erreur) {
     setOuverts(v=>({...v,...Object.fromEntries(groupes.filter(g=>g.etapes.includes(active)&&g.repliable).map(g=>[g.titre,true]))}));
   }
   if(res.succes){
     setModifie(false);
     const enregistrees=res.valeursEnregistrees;
     if(enregistrees)setLues(l=>({...l,...enregistrees}));
     if(destinationEnvoi.current)parcours?.allerA?.(destinationEnvoi.current);
     else if(form.get("continuer")==="1")parcours?.ouvrir(({bail:"personnes",loyer:"documents",documents:"clauses",clauses:"recapitulatif"})[active]);
   }
   return res;
 });
 // Le retour serveur et le dépliage doivent être rendus avant de guider la correction.
 useEffect(()=>{
   if(!etat.erreur || enCours || etape!==retourEtape)return;
   const form=formulaireRef.current;
   const champ=etat.champErreur ? form?.elements.namedItem(etat.champErreur) : null;
   const cible=champ instanceof HTMLElement && champ.getClientRects().length && !champ.matches(":disabled")
     ? champ : form?.querySelector<HTMLElement>('[role="alert"][tabindex="-1"]');
   if(cible){
     cible.focus({preventScroll:true});
     cible.scrollIntoView({block:"center"});
   }
 },[etat,enCours,etape,retourEtape]);
 // Étapes dont un champ affiché diffère de la valeur enregistrée : signalées dans le fil
 // et au récapitulatif, et retenues le temps de proposer de les enregistrer (CB-05).
 const contexteAffichage={...valeurs,logement_meuble:String(meuble)};
 const champsAffiches=new Set(groupes.filter(g=>!g.agence||agence).flatMap(g=>g.champs.filter(c=>!c.visible||c.visible(contexteAffichage)).map(c=>c.nom)));
 const nonEnregistres=(id:EtapeSaisieBail)=>champsDifferents(id,valeurs,lues).filter(nom=>champsAffiches.has(nom));
 const etapesNonEnregistrees=ETAPES_SAISIE.filter(id=>nonEnregistres(id).length).join(",");
 const etapeNonEnregistree=etapesNonEnregistrees.split(",").includes(etape);
 const signalerNonEnregistrees=parcours?.signalerNonEnregistrees;
 const definirGarde=parcours?.definirGarde;
 useEffect(()=>{signalerNonEnregistrees?.(etapesNonEnregistrees?etapesNonEnregistrees.split(","):[]);},[etapesNonEnregistrees,signalerNonEnregistrees]);
 useEffect(()=>{
   if(!definirGarde)return;
   definirGarde(etapeNonEnregistree?ancre=>{setDemande(ancre);return true;}:null);
   return()=>definirGarde(null);
 },[definirGarde,etapeNonEnregistree]);
 // La fenêtre place d’abord le focus sur sa croix de fermeture : il revient à l’action proposée.
 useEffect(()=>{if(demande)boutonEnregistrer.current?.focus({preventScroll:true});},[demande]);
 const enregistrerPuisAller=()=>{
   const ancre=demande;setDemande(null);
   // Après la fermeture de la fenêtre : un champ invalide doit pouvoir recevoir le focus.
   requestAnimationFrame(()=>{destinationDemandee.current=ancre;formulaireRef.current?.requestSubmit();destinationDemandee.current=null;});
 };
 const abandonner=()=>{
   const ancre=demande,active=etape as EtapeSaisieBail;
   setValeurs(v=>({...v,...Object.fromEntries(CHAMPS_ETAPE_BAIL[active].map(nom=>[nom,lues[nom]??""]))}));
   setModifie(false);setDemande(null);
   if(ancre)parcours?.allerA?.(ancre);
 };
 const afficherValeur=(nom:string,brut:string)=>{
   const champ=champsParNom.get(nom);
   if(!brut.trim())return "non renseigné";
   const option=(nom==="chambre_id"?chambres.map(c=>[c.id,c.nom] as [string,string]):champ?.options)?.find(([v])=>v===brut);
   if(option)return option[1];
   if(champ?.type==="montant"){const lu=lireMontantFacultatif(brut);return "montant" in lu&&lu.montant!=null?eur(lu.montant):brut;}
   if(champ?.type==="date")return formaterDate(brut);
   return brut.length>80?`${brut.slice(0,80)}…`:brut;
 };
 const visible=["bail","loyer","documents","clauses"].includes(etape);
 const montantLoyer=lireMontantFacultatif(valeurs.loyer_hc??"");
 const montantCharges=lireMontantFacultatif(valeurs.charges??"");
 const totalMensuel="montant" in montantLoyer&&"montant" in montantCharges&&montantLoyer.montant!=null&&montantCharges.montant!=null?montantLoyer.montant+montantCharges.montant:null;
 const titreEtape=ETAPES_BAIL.find(e=>e.id===etape)?.titre??"";
 // Relocation (décision du 27/10, CB-08) : les valeurs de l’étape Loyer encore identiques au bail précédent sont
 // signalées avec sa période, et un lien les efface ; la mention disparaît dès que le loyer et les charges changent.
 const reprises=bailPrecedent?CHAMPS_LOYER_REPRIS.filter(nom=>bailPrecedent[nom]!=null&&valeurs[nom]?.trim()&&memeValeurEtapeBail(nom,valeurs[nom],String(bailPrecedent[nom]))):[];
 const periodePrecedent=bailPrecedent?periodeBailPrecedent(bailPrecedent):"";
 const mentionReprise=bailPrecedent&&(reprises.includes("loyer_hc")||reprises.includes("charges"));
 const typeRepris=Boolean(bailPrecedent&&["nu","meuble"].includes(bailPrecedent.type)&&valeurs.type===bailPrecedent.type);
 const minuscule=(libelle:string)=>libelle.charAt(0).toLowerCase()+libelle.slice(1);
 const effacerReprises=()=>{
   // Les réglages du parcours, le jour d’échéance (1) et la révision IRL (oui) d’un brouillon sans bail précédent (défauts de la base) ; les montants restent à saisir.
   const vides=initialiserParcoursBail({jour_echeance:1,revision_irl:true},meuble);
   setValeurs(v=>({...v,...Object.fromEntries(CHAMPS_LOYER_REPRIS.map(nom=>[nom,vides[nom]??""]))}));
   setModifie(true);
 };
 return <><form ref={formulaireRef} data-saisie-confirmee id="form-parcours-bail" hidden={!visible} onSubmit={async event=>{
   if(envoiRef.current){event.preventDefault();return;}
   envoiRef.current=true;destinationEnvoi.current=destinationDemandee.current;parcours?.signalerEnregistrement?.(true);
   try { await soumettre(event); }
   finally { envoiRef.current=false;destinationEnvoi.current=null;parcours?.signalerEnregistrement?.(false); }
 }} className={`bail-formulaire-etape ${styles.formulaire}`} onChange={()=>setModifie(true)} aria-busy={enCours} onInvalidCapture={event=>{
   const champ=event.target as HTMLInputElement;
   if(champ.name) setErreursNatives(v=>({...v,[champ.name]:messageDuChamp(champ)}));
   const bloc=champ.closest<HTMLDetailsElement>("details[data-groupe]");
   if(bloc){bloc.open=true;setOuverts(v=>({...v,[bloc.dataset.groupe!]:true}));}
 }}>
  {visible&&<input type="hidden" name="valeurs_lues" value={JSON.stringify(Object.fromEntries(CHAMPS_ETAPE_BAIL[etape as EtapeSaisieBail].map(nom=>[nom,lues[nom]??""])))}/>}
  {etape==="bail"&&<p className={styles.reprise}><CheckCheck size={17} aria-hidden="true"/><span>Les informations du lot, les propriétaires et les diagnostics déjà enregistrés sont repris dans ce parcours.{typeRepris&&` Le type de bail est repris du bail précédent${periodePrecedent?` (${periodePrecedent})`:""}, à vérifier.`}</span></p>}
  {etape==="loyer"&&mentionReprise&&<p id="reprise-bail-precedent" className={styles.reprise}><History size={17} aria-hidden="true"/><span>Repris du bail précédent{periodePrecedent?` (${periodePrecedent})`:""}, à vérifier : {reprises.map(nom=>minuscule(libelleChamp(nom))).join(", ")}. <button type="button" className="underline" onClick={effacerReprises}>Effacer ces valeurs</button></span></p>}
  {groupes.filter(g=>!g.agence||agence).map(g=>{
   const actif=g.etapes.includes(etape),contexte={...valeurs,logement_meuble:String(meuble)};
   const champsVisibles=g.champs.filter(c=>!c.visible||c.visible(contexte));
   const restant=champsVisibles.filter(c=>!valeurs[c.nom]?.trim()&&(c.requis||(!controle?.erreur&&champBailManquant(controle?.manquants??[],`bail.${c.nom}`)))).length;
   const champs=<fieldset disabled={!actif||enCours} className={`${styles.groupe} ${g.titre==="Le contrat"?styles.sansTitre:""}`}>
    <legend>{g.titre}</legend>
    {g.aide&&<p className={styles.aide}>{g.aide}</p>}
    <div className={`grid gap-4 ${g.etapes[0]==="documents"?"sm:grid-cols-3":"sm:grid-cols-2"}`}>{g.champs.map(c=>{
     const erreurChamp = erreursNatives[c.nom] || (retourEtape === etape && etat.champErreur === c.nom && valeurs[c.nom] === etat.valeurs?.[c.nom] ? etat.erreur : undefined);
     const id=`parcours-${c.nom}`,affiche=!c.visible||c.visible(contexte);
     const dateMinimum = c.nom === "date_debut" ? entreeMin : undefined;
     const optionIrl = valeurs.irl_trimestre;
     const opts=c.nom==="chambre_id"?[["","Choisir une chambre"],...chambres.map(ch=>[ch.id,ch.nom])] as [string,string][]
       :c.nom==="irl_trimestre"&&optionIrl&&!c.options?.some(([v])=>v===optionIrl)?[...(c.options??[]),[optionIrl,optionIrl] as [string,string]]:c.options;
     return <div key={c.nom} hidden={!affiche} className={c.type==="textarea"?"space-y-1.5 sm:col-span-2":"space-y-1.5"}>
      <Label htmlFor={id} champ={`bail.${c.nom}`} renseigne={Boolean(valeurs[c.nom]?.trim())}>{c.titre}{c.requis?" *":""}</Label>
      {opts?<select id={id} name={c.nom} value={valeurs[c.nom]??""} required={c.requis&&affiche} disabled={!affiche} aria-invalid={Boolean(erreurChamp)} aria-describedby={[erreurChamp ? `${id}-erreur` : "", c.aide ? `${id}-aide` : ""].filter(Boolean).join(" ") || undefined} onChange={e=>modifierValeur(c.nom,e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{opts.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
       :c.type==="textarea"?<textarea id={id} name={c.nom} value={valeurs[c.nom]??""} disabled={!affiche} aria-invalid={Boolean(erreurChamp)} aria-describedby={[erreurChamp ? `${id}-erreur` : "", c.aide || c.nom === "clauses_particulieres" ? `${id}-aide` : ""].filter(Boolean).join(" ") || undefined} rows={3} maxLength={c.nom==="clauses_particulieres"?4000:2000} onChange={e=>modifierValeur(c.nom,e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"/>
       :<Input id={id} name={c.nom} type={c.type==="montant"?"text":(c.type??"text")} inputMode={c.type==="montant"?"decimal":undefined} disabled={!affiche} value={valeurs[c.nom]??""} required={c.requis&&affiche} aria-invalid={Boolean(erreurChamp)} aria-describedby={[erreurChamp ? `${id}-erreur` : "", c.aide || dateMinimum ? `${id}-aide` : ""].filter(Boolean).join(" ") || undefined} min={dateMinimum ?? (c.type==="number"?(c.min??0):undefined)} max={c.max} step={c.type==="number"?(c.entier?1:"0.01"):undefined} maxLength={c.nom==="dpe_annees_reference"?100:500} onChange={e=>modifierValeur(c.nom,e.target.value)}/>}
      {dateMinimum && <p id={`${id}-aide`} className="text-xs text-muted-foreground">Entrée possible à partir du {formaterDate(dateMinimum)}, date de fin de l’occupation précédente.</p>}
      {erreurChamp && <p id={`${id}-erreur`} role="alert" className="text-sm text-destructive">{erreurChamp}</p>}
      {c.nom==="date_conclusion_prevue"&&valeurs.date_debut&&!valeurs.date_conclusion_prevue&&<button type="button" className="inline-flex min-h-9 items-center text-xs underline" onClick={()=>{modifierValeur("date_conclusion_prevue",valeurs.date_debut);setModifie(true);}}>Même date que l’entrée</button>}
      {c.nom==="chambre_id"&&lienChambres&&<Link href={lienChambres} className="text-xs underline">{chambres.length?"Modifier les chambres du lot":"Ajouter une chambre au lot"}</Link>}
      {c.nom === "clauses_particulieres" && <AvertissementClauses id={`${id}-aide`} />}
      {c.aide&&<p id={`${id}-aide`} className="text-xs text-muted-foreground">{c.aide}</p>}
      {/* Phase 3 (C08) : une première location n'a pas de « dernier contrat » : le bail n'imprime pas ces travaux, l'écran le dit. */}
      {c.nom==="travaux_recents"&&valeurs.precedente_location==="premiere"&&<p data-travaux-premiere-location className="text-xs text-muted-foreground">Vous avez indiqué une première location : le contrat imprime « Sans objet — première location » pour cette rubrique, qui porte sur les travaux faits depuis la fin du dernier contrat. Ce que vous saisissez ici n’y figure pas.</p>}
     </div>;
    })}</div>
    {actif && g.ancre === "complements-paiement" && revisionIrl && (
      <div className="space-y-2 text-sm" data-reference-irl>
        {referenceVide && !dateContrat && !retourIrl && !peutChercherIrl && <p>Renseignez la date prévue du contrat pour compléter l’IRL automatiquement.</p>}
        {peutChercherIrl && !retourIrl && <p role="status">Recherche de l’indice publié par l’Insee…</p>}
        {retourIrl && "erreur" in retourIrl && <p role="status">{retourIrl.erreur}</p>}
        {retourIrl && "indice" in retourIrl && (
          <>
            <p role="status">IRL {retourIrl.indice.trimestre} {retourIrl.indice.annee} : {nombreAffiche(retourIrl.indice.valeur)}, publié par l’Insee le {formaterDate(retourIrl.indice.publication)}.
              {retourIrl.provisoire && " Indice actuellement publié. Vérifiez-le à la signature."}
            </p>
            {(!memeValeurEtapeBail("irl_valeur", valeurs.irl_valeur, String(retourIrl.indice.valeur)) || valeurs.irl_trimestre !== valeursIndice(retourIrl.indice).irl_trimestre) && (
              <button type="button" className="underline" onClick={() => {
                setValeurs(v => ({ ...v, ...valeursIndice(retourIrl.indice) }));
                setModifie(true);
              }}>Utiliser cet indice</button>
            )}
          </>
        )}
        {(!peutChercherIrl || (retourIrl && "erreur" in retourIrl)) && (
          <button type="button" className="underline" onClick={() => setTentativeIrl(t => t + 1)}>Rechercher l’IRL officiel</button>
        )}
      </div>
    )}
    {g.titre==="Loyer et charges"&&totalMensuel!=null&&<div className={styles.total} role="status"><span>Loyer + charges, par mois</span><strong>{eur(totalMensuel)}</strong></div>}
   </fieldset>;
   // Replier ne désactive rien : tous les réglages applicables restent soumis.
   return g.repliable?<details key={g.titre} id={g.ancre} data-groupe={g.titre} hidden={!actif||!champsVisibles.length} className={styles.options} open={ouverts[g.titre]??false} onToggle={event=>{
    const ouvert=event.currentTarget.open;setOuverts(v=>v[g.titre]===ouvert?v:{...v,[g.titre]:ouvert});
   }}><summary><span><strong>{g.titre}</strong><small>{g.resume}</small></span>{restant>0&&<span className={styles.restant}>{restant} à compléter</span>}<ChevronDown size={17} aria-hidden="true"/></summary>{champs}</details>:<div key={g.titre} id={g.ancre} hidden={!actif}>{champs}</div>;
  })}
  {["loyer","clauses"].includes(etape)&&<AvertissementsLoyer avertissements={!modifie&&retourEtape===etape&&etat.avertissements?etat.avertissements:avertissementsCoherenceLoyer({...valeurs,encadrement_loyer:valeurs.encadrement_loyer==="true",chambre_id:valeurs.type==="colocation_individuelle"?valeurs.chambre_id:null},surfaceHabitable)} enregistre={!modifie&&retourEtape===etape&&Boolean(etat.succes)} />}
  {retourEtape===etape&&etat.erreur&&<div role="alert" tabIndex={-1} className="text-sm text-destructive"><p>{etat.erreur}</p>
   {etat.modifieesAilleurs&&<ul className="mt-1 list-disc space-y-0.5 pl-5">{Object.entries(etat.modifieesAilleurs).map(([nom,enregistree])=><li key={nom}>
    {libelleChamp(nom)} — valeur enregistrée : {afficherValeur(nom,enregistree)}{memeValeurEtapeBail(nom,valeurs[nom],enregistree)?", reprise ici.":` ; votre saisie (${afficherValeur(nom,valeurs[nom]??"")}) est conservée.`}
   </li>)}</ul>}
  </div>}
  {retourEtape===etape&&etat.succes&&!modifie&&<p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>}
 </form>
 {demande&&<Modale titre="Modifications non enregistrées" surtitre={`Étape ${titreEtape}`} fermer={()=>setDemande(null)}
  pied={<div className="flex flex-wrap justify-end gap-2">
   <Button type="button" variant="outline" onClick={()=>setDemande(null)}>Rester sur l’étape</Button>
   <Button type="button" variant="outline" onClick={abandonner}>Abandonner les modifications</Button>
   <Button ref={boutonEnregistrer} type="button" onClick={enregistrerPuisAller}>Enregistrer et continuer</Button>
  </div>}>
  <p className="text-sm">Les modifications de l’étape « {titreEtape} » ne sont pas encore enregistrées : {ETAPES_SAISIE.includes(etape as EtapeSaisieBail)?nonEnregistres(etape as EtapeSaisieBail).map(libelleChamp).join(", "):""}.</p>
  <p className="text-sm text-muted-foreground">Tant qu’elles ne le sont pas, le récapitulatif et le contrat reprennent les valeurs enregistrées.</p>
 </Modale>}
 </>;
}
