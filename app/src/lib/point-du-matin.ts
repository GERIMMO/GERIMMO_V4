// Le point du matin (25/09) : ce que chaque équipe a fait cette nuit, ce qui a
// échoué, et les décisions qu'elle soumet. `assemblerPoints` est pure et testée ;
// `genererPointsDuMatin` lit les tables et enregistre par la fonction SQL.
import type {SupabaseClient} from '@supabase/supabase-js';
import {EQUIPES,MISSIONS,missionsDeLEquipe,type Equipe,type Mission} from './missions';
// Le bilan d'un passage se lit par UNE fonction, partagée avec Santé et Équipes (audit console 27/09).
import {resumerBilan,bilanDuPassage} from './sante-service';
export {bilanDuPassage};
import {ETATS_DEVELOPPEMENT} from './pilotage';
import {piecesAdministrativesManquantes} from '@/domaines/08-artisans/inscription';

export type PassageLu={id:string;mission:string;debut:string;fin:string|null;etat:string;compte:number;bilan:unknown};
export type LigneJournal={evenement:string;details:unknown;created_at:string};
export type SourceDecision='developpement'|'publication'|'artisan'|'retour'|'veille';
export type DecisionAssemblee={
 cle:string;titre:string;pourquoi:string;options:string[];recommandation:string;lien:string;
 source:SourceDecision;source_id:string;
 /** Valider en un clic est possible depuis le point (sinon : ouvrir l'écran). */
 validation:boolean;
 /** Refuser (avec motif) est possible depuis le point. */
 refus:boolean;
 /** Attestation à cocher avant de valider (gardes de l'écran d'origine). */
 attestation?:string;
 /** La version présentée : l'accord porte sur ELLE, pas sur celle du moment du clic (audit console 27/09). */
 revision?:string;
 gestes?:{validation:boolean;refus:boolean;attestation?:string;revision?:string};
};
export type PassageDuPoint={mission:Mission;nom:string;debut:string;fin:string|null;etat:string;bilan:string};
export type ContenuPoint={
 passages:PassageDuPoint[];
 /** Ce que l'équipe a fait, en français, une ligne par passage utile. */
 realisations:string[];
 echecs:string[];
 /** Missions de l'équipe sans passage dans la fenêtre. */
 sans_passage:string[];
};
export type PointAssemble={equipe:Equipe;contenu:ContenuPoint;decisions:DecisionAssemblee[]};

export type Attentes={
 developpements:{id:string;titre:string;probleme:string|null;risque:string;statut:string;revision:string|null}[];
 publications:{id:string;titre:string;statut:string;corps:string|null;programmee_pour?:string|null;valide_le?:string|null}[];
 artisans:{artisan_id:string;raison_sociale:string;siret_etat:string;registre_confirme:boolean;pieces_administratives_completes:boolean;decennale_valide:boolean|null;rc_pro_deposee:boolean|null;nb_pieces:number|null}[];
 retours:{id:string;titre:string;nature:string;gravite:string;etat:string}[];
 veille:{id:string;titre:string;source_nom:string;etude:{resume?:string;action?:string;publics?:string[]}|null}[];
};
export const ATTENTES_VIDES:Attentes={developpements:[],publications:[],artisans:[],retours:[],veille:[]};

const ETATS_PASSAGE:Record<string,string>={reussi:'terminé',a_reprendre:'à vérifier',interrompu:'interrompu',en_cours:'en cours'};
const RISQUES:Record<string,string>={faible:'impact limité',moyen:'à examiner',eleve:'impact important',critique:'priorité critique'};
const EQUIPE_DES_SOURCES:Record<SourceDecision,Equipe>={developpement:'qualite',retour:'qualite',publication:'marketing',artisan:'incidents',veille:'conformite'};

function dansLaFenetre(iso:string,maintenant:Date,heures:number){const t=new Date(iso).getTime();return Number.isFinite(t)&&t<=maintenant.getTime()+60_000&&maintenant.getTime()-t<=heures*3_600_000;}
function aEchoue(bilan:unknown){
 if(!bilan||typeof bilan!=='object')return false;
 return Object.entries(bilan as Record<string,unknown>).some(([k,v])=>/(^|_)(erreur|echec)s?$/i.test(k)&&(typeof v==='number'?v>0:Array.isArray(v)?v.length>0:Boolean(v)));
}
function decisionsDeLEquipe(equipe:Equipe,a:Attentes):DecisionAssemblee[]{
 const d:DecisionAssemblee[]=[];
 if(EQUIPE_DES_SOURCES.developpement===equipe)for(const p of a.developpements){
  if(p.statut!=='autorisation')continue;
  d.push({cle:`developpement:${p.id}`,titre:`Autoriser la version « ${p.titre} »`,pourquoi:`${ETATS_DEVELOPPEMENT[p.statut]??p.statut} · risque ${RISQUES[p.risque]??p.risque}.${p.probleme?` ${p.probleme.slice(0,300)}`:''}`,
   options:['Autoriser cette version contrôlée','Refuser la publication'],recommandation:p.revision?'Autoriser si les contrôles de cette version sont réussis ; ils sont revérifiés au moment du clic.':'Ouvrir le suivi : aucune version précise n’est encore attachée.',
   lien:'/admin/autonomie#ameliorations',source:'developpement',source_id:p.id,validation:Boolean(p.revision),refus:true,...(p.revision?{revision:p.revision}:{})});
 }
 if(EQUIPE_DES_SOURCES.retour===equipe)for(const r of a.retours){
  // Audit du 23/10 : un problème signalé reçoit la gravité N2 (« majeur ») par défaut et n'arrivait ni au point ni
  // aux décisions attendues, qui ne retenaient que N1. Les problèmes N1 et N2 non traités sont désormais soumis ;
  // N3 (« mineur ») reste une requalification volontaire de la supervision, suivie sur l'écran des retours.
  const idee=r.nature==='idee',bloquant=r.gravite==='N1',probleme=r.nature==='bug'&&(bloquant||r.gravite==='N2');
  if(!(idee||probleme)||!['nouveau','en_examen'].includes(r.etat))continue;
  d.push({cle:`retour:${r.id}`,titre:idee?`Retenir l’idée « ${r.titre} »`:bloquant?`Prendre en charge le bug bloquant « ${r.titre} »`:`Prendre en charge le problème majeur « ${r.titre} »`,
   pourquoi:idee?'Une idée d’utilisateur attend une réponse : retenue (un article d’annonce est préparé) ou non retenue, avec réexamen dans six mois.':bloquant?'Un problème classé bloquant attend d’être pris en charge ; l’auteur reçoit votre réponse.':'Un problème signalé, de gravité majeure (celle de tout signalement non encore requalifié), attend d’être pris en charge ; l’auteur reçoit votre réponse.',
   options:idee?['Retenir l’idée','Ne pas retenir (réexamen dans six mois)']:['Prendre en charge'],recommandation:idee?'Relire la description avant de retenir : le motif saisi est envoyé à l’auteur.':bloquant?'Prendre en charge sans attendre ; le motif saisi est envoyé à l’auteur.':'Relire le signalement (requalifier sa gravité sur l’écran des retours si besoin), puis le prendre en charge ; le motif saisi est envoyé à l’auteur.',
   lien:`/admin/retours?nature=${r.nature}`,source:'retour',source_id:r.id,validation:true,refus:idee});
 }
 if(EQUIPE_DES_SOURCES.publication===equipe)for(const p of a.publications){
  // 06/10 : un post programmé par l'agent marketing attend le veto du
  // superviseur jusqu'à son heure ; valider = laisser paraître, refuser = retirer.
  if(p.statut==='programmee'){
   const quand=p.programmee_pour?new Date(p.programmee_pour).toLocaleString('fr-FR',{timeZone:'Europe/Paris',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'à l’heure prévue';
   d.push({cle:`publication:${p.id}`,titre:`Laisser paraître « ${p.titre} »`,pourquoi:`Post préparé par l’agent marketing, parution ${quand} (journal et Facebook).${p.valide_le?' Déjà validé.':' Sans geste de votre part, il part à l’heure dite.'}`,
    options:['Laisser paraître','Refuser avec un motif','Relire, modifier ou reporter dans l’écran marketing'],recommandation:'Relire le texte et le visuel dans l’écran marketing ; le refus retire le post, il ne partira jamais.',
    lien:'/admin/marketing#veto',source:'publication',source_id:p.id,validation:!p.valide_le,refus:true});
   continue;
  }
  if(!['proposition','brouillon'].includes(p.statut))continue;
  const complet=Boolean(p.corps&&p.corps.trim().length>=200&&!p.corps.includes('[['));
  d.push({cle:`publication:${p.id}`,titre:`Faire paraître « ${p.titre} »`,pourquoi:p.statut==='proposition'?'Sujet proposé par l’équipe, texte à rédiger dans l’éditeur.':complet?'Brouillon relu par l’équipe, prêt à paraître dans le journal.':'Brouillon incomplet : des passages restent à compléter dans l’éditeur.',
   options:['Faire paraître','Refuser avec un motif','Relire dans l’éditeur'],recommandation:complet?'Relire le texte une dernière fois puis faire paraître.':'Ouvrir l’éditeur : rien ne peut paraître tant que le texte n’est pas complet.',
   lien:`/admin/publications/${p.id}`,source:'publication',source_id:p.id,validation:complet,refus:true});
 }
 if(EQUIPE_DES_SOURCES.artisan===equipe)for(const ar of a.artisans){
  const siret=ar.siret_etat==='verifie'&&ar.registre_confirme;
  const dossierComplet=Boolean(siret&&ar.pieces_administratives_completes&&ar.decennale_valide&&ar.rc_pro_deposee);
  d.push({cle:`artisan:${ar.artisan_id}`,titre:`Accréditer ${ar.raison_sociale}`,pourquoi:`Inscription à examiner : SIRET ${siret?'confirmé':'à vérifier'}, ${ar.nb_pieces??0} justificatif(s), décennale ${ar.decennale_valide?'valide':'non confirmée'}, RC pro ${ar.rc_pro_deposee?'déposée':'absente'}.`,
   options:[dossierComplet?'Valider l’inscription':'Ouvrir le dossier','Refuser avec un motif communiqué à l’artisan'],recommandation:dossierComplet?'Valider après relecture des justificatifs.':'Contrôler le SIRET et les pièces sur l’écran des artisans.',
   lien:'/admin/artisans',source:'artisan',source_id:ar.artisan_id,validation:dossierComplet,refus:true,attestation:dossierComplet?'J’ai relu les justificatifs et contrôlé leur conformité pour cette inscription.':undefined});
 }
 if(EQUIPE_DES_SOURCES.veille===equipe)for(const v of a.veille){
  const e=v.etude,complet=Boolean(e&&(e.resume?.trim().length??0)>=20&&(e.action?.trim().length??0)>=10&&e.publics?.length);
  d.push({cle:`veille:${v.id}`,titre:`Diffuser « ${v.titre} »`,pourquoi:`${v.source_nom} · ${complet?`étude préparée : ${e!.resume!.slice(0,240)}`:'l’étude n’est pas complète.'}`,
   options:['Diffuser aux utilisateurs concernés','Écarter'],recommandation:complet?'Lire la source officielle, puis diffuser si l’étude tient.':'Ouvrir la veille : compléter l’étude avant toute diffusion.',
   lien:'/admin/veille',source:'veille',source_id:v.id,validation:complet,refus:true});
 }
 // Les gestes sont aussi portés en JSON pour l'enregistrement (colonne `gestes`).
 return d.map(x=>({...x,gestes:{validation:x.validation,refus:x.refus,...(x.attestation?{attestation:x.attestation}:{}),...(x.revision?{revision:x.revision}:{})}}));
}
/**
 * Assemble le point de chaque équipe à partir des passages de la fenêtre
 * (24 h par défaut), des lignes `tache_*` du journal et des files de décision.
 */
/** Passages détaillés par mission dans un point : au-delà, ils sont seulement comptés. */
export const PASSAGES_DETAILLES_PAR_MISSION=12;
export function assemblerPoints(entree:{passages:PassageLu[];journaux:LigneJournal[];attentes:Attentes;maintenant:Date;fenetreHeures?:number}):PointAssemble[]{
 const fenetre=entree.fenetreHeures??24;
 return (Object.keys(EQUIPES) as Equipe[]).map(equipe=>{
  const missions=missionsDeLEquipe(equipe);
  const passages:PassageDuPoint[]=[],realisations:string[]=[],echecs:string[]=[];
  for(const m of missions){
   const recents=entree.passages.filter(p=>p.mission===m&&dansLaFenetre(p.debut,entree.maintenant,fenetre)).sort((a,b)=>b.debut.localeCompare(a.debut));
   // 23/10 : la mission marketing passe toutes les 5 minutes (tâche `marketing-declencheur`) ; ses ~170 passages
   // quotidiens faisaient dépasser au point la taille admise par `enregistrer_point_du_matin` (20 000 caractères)
   // vers 15 h, et le point n'était plus enregistré. Seuls les plus récents sont détaillés, les autres comptés.
   if(recents.length>PASSAGES_DETAILLES_PAR_MISSION)realisations.push(`${MISSIONS[m].nom} : ${recents.length} passages sur ${fenetre} h, les ${PASSAGES_DETAILLES_PAR_MISSION} plus récents détaillés.`);
   for(const p of recents.slice(0,PASSAGES_DETAILLES_PAR_MISSION)){
    const bilan=bilanDuPassage(p,entree.journaux),texte=resumerBilan(bilan,m);
    passages.push({mission:m,nom:MISSIONS[m].nom,debut:p.debut,fin:p.fin,etat:p.etat,bilan:texte});
   }
   const dernier=recents[0];
   if(!dernier)continue;
   const bilan=bilanDuPassage(dernier,entree.journaux),texte=resumerBilan(bilan,m);
   if(texte!=='—')realisations.push(`${MISSIONS[m].nom} : ${texte}`);
   else if(dernier.etat==='reussi')realisations.push(`${MISSIONS[m].nom} : passage ${ETATS_PASSAGE[dernier.etat]}, aucun compte détaillé.`);
   if(dernier.etat==='a_reprendre'||dernier.etat==='interrompu')echecs.push(`${MISSIONS[m].nom} : passage ${ETATS_PASSAGE[dernier.etat]}.`);
   else if(aEchoue(bilan))echecs.push(`${MISSIONS[m].nom} : des éléments ont échoué (${texte}).`);
  }
  const sans_passage=missions.filter(m=>!passages.some(p=>p.mission===m)).map(m=>MISSIONS[m].nom);
  return {equipe,contenu:{passages,realisations,echecs,sans_passage},decisions:decisionsDeLEquipe(equipe,entree.attentes)};
 });
}

// ── Lecture des tables et enregistrement ───────────────────────────────────
type Lecteur=Pick<SupabaseClient,'from'|'rpc'>;
/**
 * Les artisans qui attendent une décision. Lecture directe des tables : la fonction
 * `artisans_a_valider()` exige une session humaine au second facteur
 * (`is_super_admin()`) et refuse donc toujours le client de service qui génère le
 * point après chaque mission (constat du 14/10/2026 : le point était figé).
 * Même contenu que la fonction : artisans « en_attente » par ancienneté, justificatifs
 * non retirés, décennale non échue (une échéance inconnue ne compte pas), RC pro
 * sans échéance ou non échue. Une seule requête, justificatifs imbriqués : aucune liste
 * d'identifiants dans l'adresse, aucun plafond propre aux justificatifs.
 * Écart voulu : l'échéance se compare au jour de Paris, la fonction SQL au jour UTC
 * (1 à 2 h de différence chaque nuit, dans le sens le plus strict).
 * L'appelant doit être le client de service ou une session de supervision : une autre
 * session verrait la sécurité de ligne filtrer en silence (les pages et actions
 * d'administration sont gardées avant tout appel).
 */
async function lireArtisansEnAttente(db:Lecteur,maintenant:Date):Promise<{data:Attentes['artisans']|null;error:unknown}>{
 const artisans=await db.from('artisans').select('id,raison_sociale,siret_etat,siret_registre_verifie_le,artisan_pieces(type,expire_le,retiree_le)').eq('statut_plateforme','en_attente').order('created_at',{ascending:true});
 if(artisans.error||!Array.isArray(artisans.data))return {data:null,error:artisans.error??new Error('Les artisans en attente sont illisibles.')};
 const jour=jourDuPoint(maintenant);
 type Piece={type:string;expire_le:string|null;retiree_le:string|null};
 const lignes=artisans.data as unknown as {id:string;raison_sociale:string;siret_etat:string;siret_registre_verifie_le:string|null;artisan_pieces:Piece[]|null}[];
 return {error:null,data:lignes.map(a=>{
  const siennes=(a.artisan_pieces??[]).filter(l=>l.retiree_le==null);
  return {artisan_id:a.id,raison_sociale:a.raison_sociale,siret_etat:a.siret_etat,
   registre_confirme:Boolean(a.siret_registre_verifie_le),pieces_administratives_completes:piecesAdministrativesManquantes(siennes,jour).length===0,
   decennale_valide:siennes.some(l=>l.type==='decennale'&&l.expire_le!=null&&l.expire_le>=jour),
   rc_pro_deposee:siennes.some(l=>l.type==='rc_pro'&&(l.expire_le==null||l.expire_le>=jour)),
   nb_pieces:siennes.length};
 })};
}
/**
 * Plafond de chaque lecture d'une file de décision. L'équipe qualité reçoit trois files (évolutions, bugs bloquants,
 * autres retours) : 3 × 30 = 90, sous les 100 décisions admises par `enregistrer_point_du_matin`.
 */
const PLAFOND_FILE=30;
/**
 * Les retours à soumettre, en DEUX lectures (relecture adverse du 23/10). Une lecture commune, triée par date
 * décroissante et plafonnée, laissait trente signalements N2 (gravité par défaut de tout signalement) ou idées plus
 * récents évincer un bug bloquant N1 plus ancien ; `enregistrer_point_du_matin` passait alors sa décision en « sans
 * objet ». Les N1 ont donc leur propre lecture, du plus ancien (le plus urgent) au plus récent, et viennent en tête ;
 * les idées et les N2, les plus récents d'abord, ont la leur. Une lecture en échec rend toute la file indisponible.
 */
async function lireRetoursATraiter(db:Lecteur):Promise<{data:Attentes['retours']|null;error:unknown}>{
 const etats=['nouveau','en_examen'];
 const [bloquants,autres]=await Promise.all([
  db.from('retours_utilisateurs').select('id,titre,nature,gravite,etat').in('etat',etats).eq('nature','bug').eq('gravite','N1').order('cree_le',{ascending:true}).limit(PLAFOND_FILE),
  db.from('retours_utilisateurs').select('id,titre,nature,gravite,etat').in('etat',etats).or('nature.eq.idee,and(nature.eq.bug,gravite.eq.N2)').order('cree_le',{ascending:false}).limit(PLAFOND_FILE),
 ]);
 const error=bloquants.error??autres.error;
 if(error)return {data:null,error};
 // Un retour requalifié entre les deux lectures (parallèles) pourrait figurer dans les deux : une seule décision.
 const vus=new Set<string>();
 return {error:null,data:([...(bloquants.data??[]),...(autres.data??[])] as Attentes['retours']).filter(r=>!vus.has(r.id)&&Boolean(vus.add(r.id)))};
}
export async function lireAttentes(db:Lecteur,maintenant:Date=new Date()):Promise<{attentes:Attentes;indisponibles:string[]}>{
 const [dev,pub,art,ret,vei]=await Promise.all([
  db.from('development_proposals').select('id,titre,probleme,risque,statut,revision').eq('statut','autorisation').order('updated_at',{ascending:false}).limit(PLAFOND_FILE),
  db.from('publications').select('id,titre,statut,corps,programmee_pour,valide_le').in('statut',['proposition','brouillon','programmee']).order('propose_le',{ascending:false}).limit(30),
  lireArtisansEnAttente(db,maintenant),
  lireRetoursATraiter(db),
  db.from('regulatory_watch').select('id,titre,source_nom,etude').eq('statut','a_examiner').not('analyse_le','is',null).order('reperage_le',{ascending:false}).limit(30),
 ]);
 const indisponibles=[[dev,'évolutions'],[pub,'publications'],[art,'artisans'],[ret,'retours'],[vei,'veille']].filter(([r])=>(r as {error:unknown}).error).map(([r,n])=>{
  // Le code seul, jamais le message du fournisseur : de quoi distinguer un droit refusé d'une panne.
  console.error('[point du matin] lecture impossible :',n,((r as {error:{code?:string}}).error.code)??'sans code');
  return n as string;
 });
 return {indisponibles,attentes:{
  developpements:(dev.error?[]:dev.data??[]) as Attentes['developpements'],
  publications:(pub.error?[]:pub.data??[]) as Attentes['publications'],
  artisans:(art.error||!art.data?[]:art.data) as Attentes['artisans'],
  retours:(ret.error||!ret.data?[]:ret.data) as Attentes['retours'],
  veille:(vei.error?[]:vei.data??[]) as Attentes['veille'],
 }};
}
/** Le jour du point : la date de Paris. */
export function jourDuPoint(maintenant:Date=new Date()):string{return maintenant.toLocaleDateString('en-CA',{timeZone:'Europe/Paris'});}
/**
 * Génère (ou régénère) le point de chaque équipe pour le jour donné. Appelée à
 * la fin de chaque passage par le traitement, et par le superviseur à la demande.
 * Ne lève jamais : un point manquant ne doit pas faire échouer un passage.
 */
export async function genererPointsDuMatin(db:Lecteur,maintenant:Date=new Date()):Promise<{enregistres:number;erreur?:string}>{
 try{
  const [passages,journaux,{attentes,indisponibles}]=await Promise.all([
   db.from('agent_passages').select('id,mission,debut,fin,etat,compte,bilan').gte('debut',new Date(maintenant.getTime()-24*3_600_000).toISOString()).order('debut',{ascending:false}).limit(200),
   db.from('tech_log').select('evenement,details,created_at').like('evenement','tache_%').is('account_id',null).gte('created_at',new Date(maintenant.getTime()-25*3_600_000).toISOString()).order('created_at',{ascending:false}).limit(300),
   lireAttentes(db,maintenant),
  ]);
  // Une absence de données ne vaut pas une file vide : l'enregistrement
  // classerait sinon les décisions encore en attente comme « sans objet ».
  // Toutes les lectures précèdent les écritures, pour préserver le dernier point.
  const sourcesManquantes=[...(passages.error?['passages']:[]),...(journaux.error?['journal technique']:[]),...indisponibles];
  if(sourcesManquantes.length)return {enregistres:0,erreur:`Le point n’a pas été actualisé : données indisponibles (${sourcesManquantes.join(', ')}). Le dernier point connu est conservé. Réessayez lorsque les lectures seront rétablies.`};
  const points=assemblerPoints({passages:(passages.data??[]) as PassageLu[],journaux:(journaux.data??[]) as LigneJournal[],attentes,maintenant});
  const jour=jourDuPoint(maintenant);let enregistres=0;
  for(const p of points){
   const {error}=await db.rpc('enregistrer_point_du_matin',{p_jour:jour,p_equipe:p.equipe,p_contenu:p.contenu,p_decisions:p.decisions});
   if(error)console.error('[point du matin]',p.equipe,error.message);else enregistres++;
  }
  return {enregistres,erreur:enregistres<points.length?'Une partie des points n’a pas pu être enregistrée.':undefined};
 }catch(e){return {enregistres:0,erreur:e instanceof Error?e.message:'Le point n’a pas pu être préparé.'};}
}
