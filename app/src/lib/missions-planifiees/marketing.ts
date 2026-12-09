import { phaseValide, titresEditoriauxCandidats, prochainAngle, rendezVousEditorial, objectifEditorial, type Phase } from "@/lib/phases-marketing";
import {LIMITE_ARTICLES,sujetDansPerimetre} from "@/lib/cadre-editorial";
import { verifierAvantEffet, ArretSupervision } from "@/lib/controle-effets";
import {clientDeService} from '@/lib/supabase/service';
import {consignerTache,porteurDuSecret} from '@/lib/tache';
import {sujetMarketing,type SujetMarketing} from '@/lib/contenu-marketing';
import {prochainSujetHebdomadaire,titresHebdomadairesCandidats} from '@/lib/ligne-hebdomadaire';
import {evaluerPertinence} from '@/lib/pertinence-veille';
import {redigerArticleVeille} from '@/lib/redaction-veille';
import {couperAuMot} from '@/lib/utils';
import {lireSourceEtude} from '@/lib/analyse-veille';
import {creerVisuelMarketing} from '@/lib/visuel-marketing';
import {envoyerSurFacebook,RefusFacebookCertain,retrouverPostFacebook} from '@/lib/facebook';
import {alerterSuperviseurDuPost} from '@/lib/alerte-veto-marketing';
import {composantesParis,dateParis} from '@/lib/heure-paris-calcul';
import {IADesactivee,PlafondIAAtteint,reserverAppelIA} from '@/lib/plafond-ia';
import {iaDesactiveeParLeSuperviseur} from '@/lib/etat-ia';
import {santeFacebook} from '@/lib/marketing-meta';
import {etatPageFacebook,RAISON_DIFFUSION_MASQUEE,type EtatPageFacebook} from '@/lib/diffusion-facebook';

/** Interrupteur IA (22/11/2026) : ce que la mission consigne quand la préparation est suspendue faute d'IA. */
export const RAISON_IA_DESACTIVEE='L’IA est désactivée : la préparation automatique des posts est suspendue. Un article se crée et se publie à la main.';

// LA MISSION MARKETING EN DEUX TEMPS (06/10/2026).
//
// Jusqu'ici un seul passage, à 8 h UTC, préparait l'article, créait le visuel,
// le publiait et l'envoyait sur Facebook dans la même minute. Désormais :
//  - DIFFUSION : tout post « programmee » dont l'instant est venu paraît sur
//    le site puis sur Facebook (sauf refus, report, ou validation obligatoire
//    sans accord) ;
//  - PRÉPARATION : la veille au soir (réglage `heure_preparation_paris`), le
//    post du lendemain est rédigé, illustré, programmé à l'heure de Paris
//    choisie, et le superviseur est alerté (point du matin + e-mail).
// La base dit ce qui est dû (`cible_preparation_marketing`,
// `publications_marketing_echues`) ; cette route ne calcule plus d'heure.
// Elle est appelée toutes les cinq minutes par pg_cron (jeton généré en base)
// et reste idempotente : rien n'est préparé deux fois, rien n'est envoyé deux
// fois (réservations SQL).


/** Conservé pour les écrans et tests qui le lisent : la date et le jour ISO de Paris. */
export function maintenantParis(date=new Date()){
 const c=composantesParis(date);
 return {date:dateParis(date),jour:c.isodow,objet:new Date(`${dateParis(date)}T12:00:00Z`)};
}
const CHAMPS='id,titre,slug,chapo,statut,facebook_texte,facebook_image_url,facebook_post_id,facebook_envoi_demarre_le,image_empreinte,image_essais,image_en_cours_le,updated_at,programmee_pour,veille_source_id,marketing_jour,origine';
type Article={id:string;titre:string;slug:string;chapo:string|null;statut:string;facebook_texte:string|null;facebook_image_url:string|null;facebook_post_id:string|null;facebook_envoi_demarre_le:string|null;image_empreinte:string|null;image_essais:number;image_en_cours_le:string|null;updated_at:string;programmee_pour:string|null;veille_source_id:string|null;marketing_jour:string|null;origine:'ia'|'manuel'};
type Reglages={phase_editoriale?:Phase;actif:boolean;publication_automatique:boolean;diffusion_version:number;jours_semaine:number[];heure_paris:number;heure_preparation_paris:number;validation_obligatoire:boolean;veille_mots_inclus:string[];veille_mots_exclus:string[]};
type Db=NonNullable<ReturnType<typeof clientDeService>>;

// Reprise d'un visuel bloqué (audit 25/09, R2) : deux essais, puis une heure de pause.
const DELAI_REPRISE_MS=3600000;
export function visuelReprenable(a:{image_empreinte:string|null;image_essais:number;image_en_cours_le:string|null;updated_at:string},maintenant=Date.now()){
 if(a.image_empreinte||a.image_essais<2)return false;
 const dernier=Math.max(new Date(a.updated_at).getTime()||0,a.image_en_cours_le?new Date(a.image_en_cours_le).getTime()||0:0);
 return maintenant-dernier>DELAI_REPRISE_MS;
}

/** L'appel vient du cron Vercel (CRON_SECRET) ou de pg_cron (jeton généré en base). */
export async function appelAutorise(request:Request,db:Db){
 // Audit palier 1 du 22/11/2026 (P1-17) : sans jeton présenté, rien à comparer — la base n'est pas lue.
 if(!(request.headers.get('authorization')??'').startsWith('Bearer '))return false;
 if(porteurDuSecret(request,process.env.CRON_SECRET))return true;
 const {data}=await db.rpc('jeton_declencheur_marketing');
 return typeof data==='string'&&data.length===64&&porteurDuSecret(request,data);
}

// ── Diffusion ──────────────────────────────────────────────────────────────
class ReservationFacebookRefusee extends Error {}

export async function diffuserPostsEchus(db:Db,r:Reglages,options:{manuel?:boolean}={}){
 const {data:ids,error}=await db.rpc('publications_marketing_echues');
 if(error)return {erreur:'Les posts à diffuser ne peuvent pas être lus.',diffuses:[] as string[],attentes:[] as string[],erreurs:[] as string[]};
 const diffuses:string[]=[],attentes:string[]=[],erreurs:string[]=[];
 // Décision du dirigeant du 25/11/2026 : « la diffusion Facebook est masquée tant que la Page n'est pas vérifiée ».
 // L'écran masque la diffusion hors Page « Relié » ; la mission la refuse aussi, avec la même lecture que l'écran
 // (etatPageFacebook de santeFacebook), même si la publication automatique est activée en base : le post échu ne
 // paraît pas sur le site, rien n'est réservé ni envoyé, il reste programmé (en attente) et le bilan dit pourquoi.
 // La Page n'est lue qu'une fois par passage, et seulement s'il y a un post à diffuser.
 let page:EtatPageFacebook|null=null,diffusionSuspendue:string|undefined;
 for(const id of (ids??[]) as string[]){
  const {data:article}=await db.from('publications').select(CHAMPS).eq('id',id).maybeSingle();
  if(!article)continue;
  const a=article as Article;
  if(a.facebook_envoi_demarre_le){
   const preuve=await retrouverPostFacebook({id:a.id,titre:a.titre,chapo:a.chapo,slug:a.slug,facebookTexte:a.facebook_texte,facebookImageUrl:a.facebook_image_url,origine:a.origine},a.facebook_envoi_demarre_le).catch(()=>null);
   if(preuve){
    const trace=await db.from('publications').update({facebook_post_id:preuve,facebook_publie_le:new Date().toISOString(),facebook_erreur:null}).eq('id',a.id).is('facebook_post_id',null).select('id').maybeSingle();
    if(!trace.error && trace.data){diffuses.push(a.id);continue;}
   }
   erreurs.push(`${a.id} : un envoi a déjà été engagé, à vérifier sur Facebook.`);continue;}
  if(a.veille_source_id){
   const source=await db.from('regulatory_watch').select('titre').eq('id',a.veille_source_id).maybeSingle();
   if(source.error||!source.data){erreurs.push(`${a.id} : source de veille impossible à vérifier, diffusion suspendue.`);continue;}
   if(!sujetDansPerimetre(source.data.titre)){attentes.push(a.id);continue;}
  }
  // Avant toute parution, réservation ou envoi (un envoi déjà engagé, plus haut, reste signalé comme tel).
  page??=etatPageFacebook(await santeFacebook());
  if(page!=='relie'){diffusionSuspendue=RAISON_DIFFUSION_MASQUEE[page];attentes.push(a.id);continue;}
  // Parution sur le site : la base relit tout (accord, validation, texte complet, veille écartée).
  await verifierAvantEffet(db,'marketing');
  if(a.statut!=='publiee'){
   const parution=await db.rpc('publier_article_automatique',{p_id:a.id,p_manuel:options.manuel===true});
   if(parution.error){erreurs.push(`${a.id} : ${parution.error.message}`);continue;}
   if(parution.data!==true){attentes.push(a.id);continue;}
  }
  const campagne=await db.from('marketing_campagnes').upsert({publication_id:a.id,nom:a.titre.slice(0,160),description:a.facebook_texte,canal:'facebook',nature:'organique',objectif:objectifEditorial(a.titre),statut:'idee',publication_prevue_le:null,budget_cents:0},{onConflict:'publication_id',ignoreDuplicates:true});
  if(campagne.error){erreurs.push(`${a.id} : fiche de suivi indisponible, Facebook non tenté.`);continue;}
  let reserve=false;
  const reserverAvantPublication=async()=>{
   await verifierAvantEffet(db,'marketing');
   const reservation=await db.rpc('reserver_diffusion_facebook',{p_id:a.id,p_automatique:true});
   if(reservation.error)throw new Error('Réservation Facebook indisponible.');
   if(reservation.data!==true)throw new ReservationFacebookRefusee();
   reserve=true;
  };
  try{
   const resultat=await envoyerSurFacebook({id:a.id,titre:a.titre,chapo:a.chapo,slug:a.slug,facebookTexte:a.facebook_texte,facebookImageUrl:a.facebook_image_url,origine:a.origine,afficheMarketing:{empreinte:a.image_empreinte}},reserverAvantPublication);
   const trace=await db.from('publications').update({facebook_post_id:resultat.post_id,facebook_publie_le:new Date().toISOString(),facebook_erreur:null}).eq('id',a.id);
   if(trace.error){erreurs.push(`${a.id} : Facebook a répondu, confirmation non conservée. Ne pas renvoyer.`);continue;}
   diffuses.push(a.id);
  }catch(e){
   if(e instanceof ArretSupervision)throw e;
   if(e instanceof ReservationFacebookRefusee){attentes.push(a.id);continue;}
   if(e instanceof RefusFacebookCertain){
    if(!reserve){erreurs.push(a.id+" : "+e.message);continue;}
    const reprise=await db.from('publications').update({facebook_envoi_demarre_le:null,facebook_erreur:'Refus confirmé. Reprise au prochain passage autorisé.'}).eq('id',a.id).is('facebook_post_id',null).select('id').maybeSingle();
    erreurs.push(reprise.error ? a.id+' : refus confirmé, suivi à vérifier.' : a.id+' : Facebook a refusé la publication.');
    continue;
   }
   if (!reserve){erreurs.push(a.id+' : préparation interrompue avant la réservation.');continue;}
   await db.from('publications').update({facebook_erreur:'La confirmation Facebook manque. Vérifiez la Page avant de renvoyer pour éviter un doublon.'}).eq('id',a.id);
   erreurs.push(`${a.id} : confirmation Facebook manquante.`);
  }
 }
 return {erreur:undefined as string|undefined,diffuses,attentes,erreurs,...(diffusionSuspendue?{diffusion_suspendue:diffusionSuspendue}:{})};
}

// ── Préparation ────────────────────────────────────────────────────────────
type Cible={jour:string;rang:number;parution:string;rattrapage:boolean};

async function choisirSujet(db:Db,r:Reglages,cible:Cible):Promise<{sujet:SujetMarketing;source:string|null;motifs:string[]}|{erreur:string}>{
 if (r.phase_editoriale === 'lancement') {
  const candidats = titresHebdomadairesCandidats(cible.rang, cible.jour);
  if (!candidats.length) return {erreur:'Le créneau pratique ou alerte est introuvable.'};
  const historique = await db.rpc('titres_editoriaux_utilises', {p_titres:candidats});
  if (historique.error) return {erreur:'Impossible de vérifier les sujets déjà proposés.'};
  const sujet = prochainSujetHebdomadaire(cible.rang, new Set<string>(historique.data ?? []), cible.jour);
  if (!sujet) return {erreur:'Tous les sujets de ce créneau ont déjà été proposés.'};
  return {sujet,source:null,motifs:[]};
 }
 if (r.phase_editoriale !== undefined && !(cible.rang === 0 && ['communaute','fidelisation'].includes(r.phase_editoriale))) {
  if (!phaseValide(r.phase_editoriale)) return {erreur:"Phase éditoriale inconnue : vérifiez les réglages."};
  const historique = await db.rpc("titres_editoriaux_utilises", {p_titres:titresEditoriauxCandidats(r.phase_editoriale,cible.jour)});
  if (historique.error) return {erreur:"Impossible de vérifier les sujets déjà proposés."};
  const titres = new Set<string>(historique.data ?? []);
  let angle = prochainAngle(r.phase_editoriale, titres);
  if (!angle) {
   // Les mesures organiques uniquement : aucune dépense publicitaire, aucun résultat inventé.
   const mesures = await db.from('marketing_mesures').select('clics,impressions,marketing_campagnes!inner(objectif,nature,canal)').eq('marketing_campagnes.nature','organique').eq('marketing_campagnes.canal','facebook').gt('impressions',0).gte('mesure_le',new Date(Date.parse(cible.jour)-90*86400000).toISOString()).order('mesure_le',{ascending:false}).limit(100);
   if(mesures.error)return {erreur:"Impossible de lire les résultats éditoriaux."};
   const campagne = [...(mesures.data??[])].filter(m=>m.clics>0).sort((a,b)=>b.clics/b.impressions-a.clics/a.impressions)[0]?.marketing_campagnes;
   const meilleur = (Array.isArray(campagne)?campagne[0]:campagne as {objectif?:string}|undefined)?.objectif;
   angle = rendezVousEditorial(r.phase_editoriale,cible.jour,titres,meilleur==="trafic"||meilleur==="conversion"||meilleur==="notoriete"?meilleur:undefined);
  }
  if (!angle) return {erreur:"Les sujets de cette phase ont déjà été proposés. Préparez un nouvel angle dans Marketing et contenus."};
  const sujet:SujetMarketing = {cle:angle.cle,audience:'particuliers',titre:angle.titre,chapo:angle.texte,
   corps:angle.texte+'\n\n'+angle.action,facebook:angle.texte+'\n\n'+angle.action};
  return {sujet,source:null,motifs:[]};
 }
 const objet=new Date(`${cible.jour}T12:00:00Z`);
 const editorial=sujetMarketing(objet,Math.max(0,cible.rang));
 const motifs:string[]=[];
 // Une des deux prises de parole peut relayer une actualité récente étudiée.
 if(cible.rang!==0)return {sujet:editorial,source:null,motifs};
 const {data:infos,error}=await db.from('regulatory_watch').select('id,titre,source_url,source_nom,publie_source_le,etude').not('analyse_le','is',null).neq('statut','ecarte').gte('publie_source_le',new Date(Date.now()-30*86400000).toISOString()).order('publie_source_le',{ascending:false}).limit(10);
 if(error)return {erreur:'Les sources de veille ne peuvent pas être vérifiées.'};
 if(!infos?.length)return {sujet:editorial,source:null,motifs:['aucune veille récente']};
 const utilises=await db.from('publications').select('veille_source_id').in('veille_source_id',infos.map(i=>i.id));
 if(utilises.error)return {erreur:'L’historique des sujets est indisponible.'};
 const mots={inclus:r.veille_mots_inclus??[],exclus:r.veille_mots_exclus??[]};
 for(const info of infos){
  if(utilises.data?.some(p=>p.veille_source_id===info.id))continue;
  const etude=(info.etude??null) as {resume?:string;publics?:string[]}|null;
  const verdict=evaluerPertinence({titre:info.titre,resume:etude?.resume,publics:etude?.publics},mots);
  if(!verdict.pertinent){motifs.push(`${info.titre.slice(0,60)} : ${verdict.motif}`);continue;}
  // Rédaction ancrée dans la page officielle, lue maintenant. Échec = sujet éditorial.
  try{
   const texte=await lireSourceEtude(info.source_url);
   await verifierAvantEffet(db,'marketing');
   const sujet=await redigerArticleVeille({id:info.id,titre:info.titre,source_url:info.source_url,source_nom:info.source_nom,publie_source_le:info.publie_source_le},texte,()=>reserverAppelIA(db,'redaction_veille'));
   return {sujet,source:info.id,motifs};
  }catch(e){if(e instanceof ArretSupervision)throw e;motifs.push(`${info.titre.slice(0,60)} : ${e instanceof Error?e.message:'rédaction impossible'}`);
   // X19 (SA-10) : limite du jour atteinte, aucune autre actualité ne sera rédigée aujourd'hui : sujet éditorial.
   // Interrupteur IA (22/11/2026) : IA désactivée, aucune autre actualité ne sera rédigée non plus.
   if(e instanceof PlafondIAAtteint||e instanceof IADesactivee)break;}
 }
 return {sujet:editorial,source:null,motifs};
}

export async function preparerPostDu(db:Db,r:Reglages,cible:Cible){
 const existant=await db.from('publications').select(CHAMPS).eq('marketing_jour',cible.jour).maybeSingle();
 if(existant.error)return {erreur:'Impossible de vérifier les publications existantes.'};
 let article=existant.data as Article|null;const motifs:string[]=[];
 if(article&&!['brouillon','planifiee'].includes(article.statut))return {agi:false,raison:'Le créneau est déjà tenu.',article:article.id};
 // Interrupteur IA (22/11/2026) : un post exige une image nouvelle, que seule l'IA produit ici. IA désactivée et pas
 // d'image déjà prête : rien n'est créé (ni brouillon, ni réservation de visuel), rien n'est compté en échec. Un
 // article déjà illustré, lui, se programme normalement.
 if(!article?.image_empreinte&&await iaDesactiveeParLeSuperviseur(db))return {agi:false,ia_desactivee:true,raison:RAISON_IA_DESACTIVEE,...(article?{article:article.id}:{})};
 if(!article){
  // Avant toute rédaction ou image payante ; tous les brouillons comptent,
  // même ceux hors périmètre, pour arrêter réellement l'accumulation.
  const file=await db.from('publications').select('id',{count:'exact',head:true}).in('statut',['proposition','brouillon','planifiee','programmee']);
  if(file.error||file.count==null)return {erreur:'Impossible de vérifier la file des articles. Aucun nouveau post préparé.'};
  if(file.count>=LIMITE_ARTICLES)return {agi:false,file_pleine:true,raison:`La file atteint la limite de ${LIMITE_ARTICLES} articles. La préparation reprendra après leur traitement.`};
  const choix=await choisirSujet(db,r,cible);
  if('erreur'in choix)return {erreur:choix.erreur};
  motifs.push(...choix.motifs);
  const {sujet,source}=choix;
  // Le catalogue éditorial peut proposer le même sujet deux jours de suite.
  // Une nouvelle date ne suffit pas à en faire un nouvel article : vérifier
  // le contenu avant de créer un brouillon, un visuel payant ou une alerte.
  const historique=await db.from('publications').select('id,corps').eq('titre',sujet.titre).in('statut',['publiee','programmee','refusee']).order('updated_at',{ascending:false}).limit(50);
  if(historique.error)return {erreur:'L’historique des articles ne peut pas être vérifié. Aucun nouveau post préparé.'};
  const identique=historique.data?.find(p=>p.corps?.trim()===sujet.corps.trim());
  if(identique)return {agi:false,raison:'Ce contenu a déjà été publié, programmé ou refusé. Aucun doublon préparé.',article:identique.id};
  const creation=await db.from('publications').insert({marketing_jour:cible.jour,veille_source_id:source,periode:`marketing-auto-${cible.jour}`,statut:'brouillon',titre:sujet.titre,slug:`${cible.jour}-${sujet.cle}`,chapo:sujet.chapo,corps:sujet.corps,sources:[`audience:${sujet.audience}`,source?'veille-officielle-gerimmo':'contenu-editorial-gerimmo'],seo_description:couperAuMot(sujet.chapo,160),facebook_texte:sujet.facebook,publie_le:null}).select(CHAMPS).single();
  if(creation.error||!creation.data)return {erreur:'La préparation n’a pas été enregistrée. Aucun envoi effectué.'};
  article=creation.data as Article;
 }
 const campagne=await db.from('marketing_campagnes').upsert({publication_id:article.id,nom:article.titre.slice(0,160),description:article.facebook_texte,canal:'facebook',nature:'organique',objectif:objectifEditorial(article.titre),statut:'idee',publication_prevue_le:cible.parution,budget_cents:0},{onConflict:'publication_id'});
 if(campagne.error)return {erreur:'La fiche de suivi n’a pas pu être préparée.',article:article.id};
 if(!article.image_empreinte){
  let reprise=false;
  if(visuelReprenable(article)){
   const remise=await db.from('publications').update({image_essais:0,image_en_cours_le:null}).eq('id',article.id).eq('image_essais',article.image_essais).select(CHAMPS).maybeSingle();
   if(remise.data){article=remise.data as Article;reprise=true;}
  }
  const reservation=await db.rpc('reserver_visuel_marketing',{p_id:article.id});
  if(reservation.error||reservation.data!==true)return {erreur:article.image_essais>=2?'Les deux essais de visuel sont épuisés ; la mission réessaiera d’elle-même après une heure. Aucun post sans image nouvelle.':'Le visuel est en préparation. Aucun post sans image nouvelle.',article:article.id,essais:article.image_essais,reprise};
  let appelIAEngage=false;
  try{
   const apres=await db.from('publications').select(CHAMPS).eq('id',article.id).single();
   if(apres.error||!apres.data||!['brouillon','planifiee'].includes(apres.data.statut))throw new Error('Le sujet a changé.');
   article=apres.data as Article;
   await verifierAvantEffet(db,'marketing');
   const visuel=await creerVisuelMarketing(article.id,article.titre,async()=>{await reserverAppelIA(db,'visuel_marketing');appelIAEngage=true;});
   const chemin=`${article.id}/${visuel.empreinte}.jpg`;
   await verifierAvantEffet(db,'marketing');
   const depot=await db.storage.from('marketing-visuels').upload(chemin,visuel.octets,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});
   if(depot.error)throw new Error('Le visuel n’a pas pu être conservé.');
   const url=db.storage.from('marketing-visuels').getPublicUrl(chemin).data.publicUrl;
   if(!url.startsWith('https://'))throw new Error('Le visuel doit disposer d’une adresse publique sécurisée.');
   const sauvegarde=await db.from('publications').update({facebook_image_url:url,image_empreinte:visuel.empreinte,image_en_cours_le:null,facebook_erreur:null}).eq('id',article.id).eq('updated_at',article.updated_at).select(CHAMPS).maybeSingle();
   if(sauvegarde.error||!sauvegarde.data)throw new Error('Le sujet a changé ou le visuel existe déjà. La diffusion attend une vérification.');
   article=sauvegarde.data as Article;
  }catch(e){
   const message=e instanceof Error?e.message:'Le visuel doit être repris.';
   // Un refus avant l'appel payant n'est pas un essai d'image. Le témoin de réservation
   // et le compteur empêchent d'annuler une autre tentative démarrée entre-temps.
   const sansEssai=!appelIAEngage&&(e instanceof PlafondIAAtteint||e instanceof ArretSupervision||e instanceof IADesactivee);
   const essais=sansEssai?Math.max(0,article.image_essais-1):article.image_essais;
   // IA désactivée entre la lecture de l'état et l'appel : ce n'est pas une erreur du post.
   const iaCoupee=e instanceof IADesactivee;
   const miseAJour=db.from('publications').update({image_en_cours_le:null,facebook_erreur:iaCoupee?null:message,...(sansEssai?{image_essais:essais}:{})}).eq('id',article.id);
   if(article.image_en_cours_le)await miseAJour.eq('image_en_cours_le',article.image_en_cours_le).eq('image_essais',article.image_essais);
   if(e instanceof ArretSupervision)throw e;
   if(iaCoupee)return {agi:false,ia_desactivee:true,raison:RAISON_IA_DESACTIVEE,article:article.id};
   return {erreur:message,article:article.id,essais,reprise};
  }
 }
 // Programmation : la base refuse un texte à trous.
 const programmation=await db.rpc('programmer_publication_marketing',{p_id:article.id,p_pour:cible.parution});
 if(programmation.error)return {erreur:programmation.error.message,article:article.id};
 if(programmation.data!==true)return {erreur:'Le post n’a pas pu être programmé (agent en pause ou visuel manquant).',article:article.id};
 const alerte=await alerterSuperviseurDuPost(db,{id:article.id,titre:article.titre,chapo:article.chapo,slug:article.slug,origine:article.origine,facebook_texte:article.facebook_texte,facebook_image_url:article.facebook_image_url,programmee_pour:cible.parution,veille:Boolean(article.veille_source_id),rattrapage:cible.rattrapage,validation_obligatoire:r.validation_obligatoire},()=>verifierAvantEffet(db,'marketing'));
 return {agi:true,preparees:1,article:article.id,parution:cible.parution,rattrapage:cible.rattrapage,alerte:alerte.envoye,...(alerte.motif?{alerte_motif:alerte.motif}:{}),...(motifs.length?{ecartes:motifs}:{})};
}

export async function traiterMarketing(request:Request){
 const db=clientDeService();if(!db)return Response.json({erreur:'Configuration serveur incomplète.'},{status:503});
 if(!(await appelAutorise(request,db)))return Response.json({erreur:'Non autorisé.'},{status:401});
 const bilan=async(resultat:Record<string,unknown>,status=200)=>{await consignerTache(db,'marketing',resultat);return Response.json(resultat,{status});};
 const {data:r,error:reglage}=await db.from('marketing_reglages').select('*').eq('singleton',true).single();
 if(reglage||!r)return bilan({erreur:'Réglages marketing indisponibles.'},503);
 const reglages=r as Reglages;
 if(!reglages.actif)return bilan({agi:false,raison:'Agent en pause.'});
 // 1. Ce qui est échu part.
 const diffusion=await diffuserPostsEchus(db,reglages);
 // 2. Ce qui est dû se prépare.
 const {data:cibles,error:erreurCible}=await db.rpc('cible_preparation_marketing');
 if(erreurCible)return bilan({...diffusion,erreur:'La préparation ne peut pas être planifiée.'},503);
 const cible=(Array.isArray(cibles)?cibles[0]:null) as Cible|null;
 const preparation=cible?await preparerPostDu(db,reglages,cible):null;
 const erreur=diffusion.erreur||diffusion.erreurs.length||(preparation&&'erreur'in preparation);
 const resultat:Record<string,unknown>={agi:diffusion.diffuses.length>0||Boolean(preparation&&'agi'in preparation&&preparation.agi),publiees:diffusion.diffuses.length,facebook:diffusion.diffuses.length>0,
  ...(diffusion.diffuses.length?{diffusees:diffusion.diffuses}:{}),...(diffusion.attentes.length?{en_attente:diffusion.attentes}:{}),...('diffusion_suspendue' in diffusion?{diffusion_suspendue:diffusion.diffusion_suspendue}:{}),...(diffusion.erreurs.length||diffusion.erreur?{erreurs:[...(diffusion.erreur?[diffusion.erreur]:[]),...diffusion.erreurs]}:{}),
  ...(preparation?{preparation}:{raison_preparation:'Rien à préparer pour l’instant.'})};
 if(preparation && 'erreur' in preparation)resultat.erreur=preparation.erreur;
 if(preparation && 'file_pleine' in preparation)resultat.action_marketing='traiter_file';
 else if(diffusion.attentes.length)resultat.action_marketing='examiner_publications';
 if(!resultat.agi&&!erreur&&!cible&&!diffusion.attentes.length)resultat.raison='Rien d’échu, rien à préparer.';
 return bilan(resultat,erreur?503:200);
}
