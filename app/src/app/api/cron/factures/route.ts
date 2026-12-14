import {maintenanceLivraison,MESSAGE_TRANSITION} from "@/lib/transition-livraison";
import {reprendreNotificationsCapturees} from "@/lib/notifications-transactionnelles";
import { exigerContexteCourriel, reprendreFinalisationsCourriels } from "@/lib/finalisation-courriels";
import { transporterContact } from "@/lib/courriel-contact-durable";
import { reprendreCourriels } from "@/lib/reprise-courriels";
import { envoyerEmail, envoyerEmailTransport } from "@/lib/email";
import { reprendreCourrielsPlafond } from "@/lib/plafond-courriels";
import { verifierCourrielsAcceptes } from "@/lib/rapprochement-courriels";
import { consignerTache, porteurDuSecret } from "@/lib/tache";
import { clientDeService } from "@/lib/supabase/service";
import { traiterFileFactures } from "@/lib/automatisation-factures";
import { ArretSupervision, verifierAvantEffet } from "@/lib/controle-effets";
export const runtime="nodejs";
export const maxDuration=60;
let enCours=false;
// Audit du 10/12 (CON-08) : la tâche de chaque minute ne laissait aucune trace, ni de ses échecs partiels ni de son arrêt.
// Elle consigne maintenant `tache_factures` (lue par Santé, « Factures de fourniture et reprise des e-mails ») :
//  - un ÉCHEC : le premier d'une série, puis un rappel par quart d'heure (minute UTC multiple de 15) tant qu'il dure ;
//  - une RÉUSSITE : un battement par heure (minute 0 UTC), et la première réussite après un échec, pour que Santé
//    repasse au vert sans attendre l'heure suivante.
// Un battement par minute (1 440 lignes par jour) noierait le journal : Santé n'en lit que 2 000 lignes, et la porte de
// santé du territoire et /api/sante n'en lisent que les 50 dernières, où les missions du jour doivent rester visibles.
// La série est retenue par ce serveur seulement (comme `enCours`) : un démarrage à froid l'oublie, au pire une ligne de
// plus. Un arrêt d'urgence (« rappels » ou global) n'est pas un échec : rien n'est consigné, comme pour une mission.
let dernierEchec:boolean|null=null;
function aConsigner(echec:boolean,maintenant:Date):boolean {
 const minute=maintenant.getUTCMinutes();
 const utile=echec?dernierEchec!==true||minute%15===0:dernierEchec===true||minute===0;
 dernierEchec=echec;
 return utile;
}
export async function GET(request:Request) {
 if(maintenanceLivraison())return Response.json({erreur:MESSAGE_TRANSITION},{status:503});

 if(!porteurDuSecret(request,process.env.CRON_SECRET))return Response.json({erreur:"Non autorisé"},{status:401});
 if(enCours)return Response.json({enCours:true});
 const db=clientDeService();if(!db)return Response.json({erreur:"Service indisponible"},{status:503});
 enCours=true;
 try{
  await verifierAvantEffet(db,"rappels");
  let notifications={traitees:0,erreurs:0};
  try{notifications=await reprendreNotificationsCapturees(db);}catch{notifications.erreurs++;}
  let suiviCourriels=true;
  try {await verifierCourrielsAcceptes(db);} catch {suiviCourriels=false;}
  let reprises={traites:0},reprisesDisponibles=true;
  try {reprises=await reprendreCourriels(db,(p,reference)=>p.canal==='contact'?transporterContact(p,reference):envoyerEmailTransport({...p,referenceInterne:reference,cleIdempotence:p.cleIdempotence??reference,organisation:p.organisationId?{db,id:p.organisationId}:undefined,delaiMaxMs:2000,avantEnvoi:async()=>{await verifierAvantEffet(db,"rappels");await exigerContexteCourriel(db,reference);}}),()=>verifierAvantEffet(db,"rappels"));} catch {reprisesDisponibles=false;}
  // Mission Thira, phase 3 : les e-mails retenus au-delà du plafond du jour repartent, du plus ancien, dès que leur espace
  // repasse sous son plafond. Ils reprennent le point d'entrée unique : la base revérifie la preuve et l'adresse.
  let retenus={traites:0},retenusDisponibles=true;
  try {retenus=await reprendreCourrielsPlafond(db,p=>envoyerEmail({circuit:"reprise-plafond-courriels",to:p.to,subject:p.subject,html:p.html,piecesJointes:p.piecesJointes,cleIdempotence:p.cleIdempotence,contexteMetier:p.contexteMetier,organisation:p.organisationId?{db,id:p.organisationId}:undefined,delaiMaxMs:2000,avantEnvoi:()=>verifierAvantEffet(db,"rappels")}),()=>verifierAvantEffet(db,"rappels"),8_000);} catch {retenusDisponibles=false;}
  let finalisationsDisponibles=true;
  try {await reprendreFinalisationsCourriels(db);}catch{finalisationsDisponibles=false;}
  const bilan=await traiterFileFactures(db,()=>verifierAvantEffet(db,"rappels"),15_000);
  // Des comptes et des noms d'étapes, jamais un texte d'erreur (il peut porter une adresse ou un secret).
  const indisponibles=[!suiviCourriels&&"suivi_courriels",!reprisesDisponibles&&"reprises_courriels",!retenusDisponibles&&"courriels_retenus",!finalisationsDisponibles&&"finalisations"].filter((e):e is string=>!!e);
  const echecs=notifications.erreurs+indisponibles.length;
  if(echecs>0)console.error("[cron factures] échecs partiels :",[...indisponibles,...(notifications.erreurs?[`notifications (${notifications.erreurs})`]:[])].join(", "));
  if(aConsigner(echecs>0,new Date()))await consignerTache(db,"factures",{traitees:bilan.traitees,a_verifier:bilan.a_verifier,echecs,notifications_en_echec:notifications.erreurs,...(indisponibles.length?{etapes_indisponibles:indisponibles}:{})});
  return Response.json({...bilan,notifications,suivi_courriels:suiviCourriels,finalisations_disponibles:finalisationsDisponibles,reprises_courriels:reprises.traites,reprises_disponibles:reprisesDisponibles,courriels_retenus_repris:retenus.traites,courriels_retenus_disponibles:retenusDisponibles});
 }
 catch(e){
  if(!(e instanceof ArretSupervision&&e.raison==="arret")){
   console.error("[cron factures] passe interrompue :",e instanceof Error?e.message.slice(0,200):"incident");
   if(aConsigner(true,new Date()))await consignerTache(db,"factures",{erreur:e instanceof ArretSupervision?"Contrôle des arrêts indisponible":"Traitement des factures et des e-mails interrompu",echecs:1});
  }
  return Response.json({erreur:"Traitement suspendu. Aucun encaissement automatique."},{status:503});
 }
 finally{enCours=false;}
}
