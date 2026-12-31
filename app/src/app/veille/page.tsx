import Link from 'next/link';
import { texteVeillePourPublic } from '@/lib/veille-public';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {ONGLETS_VEILLE,PUBLICS_VEILLE,sourceVeille} from '@/lib/veille-reglementaire';
import {TitreEcran} from '@/components/titre-ecran';
import {corrigerCalendrierFacturation,SOUS_TITRE_REGLES,type PublicVeille,type RegleAConnaitre} from '@/components/regles-a-connaitre';
import { MARQUE } from "../../lib/marque";
export const metadata={title:`Les règles à connaître — ${MARQUE.nom}`};
// 25/09 (A18) : l'artisan lit ses règles dans sa coquille (`/artisan/regles`) ;
// l'ancienne adresse y renvoie. Ici, plus de hero photo : un seul bandeau par
// écran, et cette page n'est l'accueil de personne — un en-tête standard
// (titre, mention, filet), comme les pages de second niveau des espaces.
// Audit visuel du 15/12/2026 (lot B) : trois retours se suivaient (le bandeau « Revenir à … », le lien du haut et, sur
// la liste vide, un bouton « Revenir à mon espace » fléché vers l’avant). Le bouton est retiré, et le bandeau s'efface
// devant le lien du haut (`data-retour-espace`, components/continuite-espace.tsx).
export default async function Page({searchParams}:{searchParams:Promise<{public?:string;page?:string;retour?:string}>}){
 const db=await createClient();const {data:{user}}=await db.auth.getUser();if(!user)redirect('/connexion?suite=%2Fveille');
 const p=await searchParams,publicChoisi=Object.hasOwn(PUBLICS_VEILLE,p.public??'')?p.public!:null,page=Math.max(1,Math.min(1000,Number.parseInt(p.page??'1')||1));
 if(publicChoisi==='artisan')redirect('/artisan/regles');
 // Phase 3, lot 61 (E138) : comme l'artisan, le locataire lit ses règles DANS son espace (/locataire/…/regles, avec son
 // menu). L'ancienne adresse y renvoie quand on sait de quel espace il s'agit : celui du paramètre `retour`, sinon son
 // seul espace. Autrement, la page reste servie comme avant.
 if(publicChoisi==='locataire'){
  const espaceRetour=/^\/locataire\/[0-9a-f-]{36}$/.test(p.retour??'')?p.retour!:null;
  if(espaceRetour)redirect(`${espaceRetour}/regles`);
  const {data:adhesions}=await db.from('memberships').select('role, organization_id').eq('account_id',user.id).eq('status','active');
  const liste=(adhesions??[]) as {role:string;organization_id:string}[];
  if(liste.length===1&&liste[0].role==='locataire')redirect(`/locataire/${liste[0].organization_id}/regles`);
 }
 const retour=p.retour&&/^\/(?:agence\/[0-9a-f-]{36}|espace\/[0-9a-f-]{36}|locataire\/[0-9a-f-]{36}|artisan(?:\/entreprise)?)$/.test(p.retour)?p.retour:'/espaces';
 const filtre=(publicCible:string,pageCible=1)=>`/veille?${new URLSearchParams({public:publicCible,page:String(pageCible),retour})}`;
 let q=db.from('regulatory_watch_published').select('id,titre,resume,action_conseillee,publics,source_nom,source_url,application_le,valide_le',{count:'exact'}).order('valide_le',{ascending:false}).order('id').range((page-1)*20,page*20-1);if(publicChoisi)q=q.contains('publics',[publicChoisi]);const {data,error,count}=await q;
 return <main className="experience-unifiee mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-7"><Link className="lien-discret inline-flex min-h-11 items-center" href={retour} data-retour-espace>← Revenir à mon espace</Link><header className="entete-page"><div><TitreEcran rubrique="regles">Les règles à connaître</TitreEcran><p className="mt-2 text-[length:var(--pas-corps)] text-[var(--texte-secondaire)]">{publicChoisi?SOUS_TITRE_REGLES[publicChoisi as PublicVeille]:"Ce qui change pour votre activité ou votre location, et les démarches à prévoir."}</p></div></header><nav className="flex flex-wrap gap-2" aria-label="Informations par public"><Link href={filtre('')} className={`filtre inline-flex min-h-11 items-center${!publicChoisi?' actif':''}`}>Tout voir</Link>{ONGLETS_VEILLE.map(k=><Link key={k} href={filtre(k)} className={`filtre inline-flex min-h-11 items-center${publicChoisi===k?' actif':''}`}>{PUBLICS_VEILLE[k]}</Link>)}</nav>{error?<p role="alert" className="err">Les informations sont momentanément indisponibles.</p>:(data as RegleAConnaitre[] | null)?.map(corrigerCalendrierFacturation).map(i=><article key={i.id} className="loc-carte"><div className="flex flex-wrap gap-2">{i.publics.map((x:string)=><span key={x} className="puce puce-prep">{PUBLICS_VEILLE[x as keyof typeof PUBLICS_VEILLE]}</span>)}</div><h2 className="mt-3 text-xl font-semibold">{i.titre}</h2><p className="mt-3 whitespace-pre-line">{texteVeillePourPublic(i.resume??'', i.publics, publicChoisi, false)}</p><div className="mt-4 rounded-[var(--rayon-bouton)] border border-[var(--or-filet)] bg-[var(--or-clair)] p-4"><h3 className="font-semibold">Ce que vous pouvez prévoir</h3><p className="mt-2 whitespace-pre-line">{texteVeillePourPublic(i.action_conseillee??'', i.publics, publicChoisi, true)}</p></div><p className="mt-3 text-sm">{i.application_le?`Application annoncée : ${new Date(i.application_le+'T12:00:00Z').toLocaleDateString('fr-FR')}.`:'Date d’application à vérifier dans la source selon votre situation.'}</p>{sourceVeille(i.source_url)&&<a className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4" href={sourceVeille(i.source_url)!} target="_blank" rel="noreferrer">Consulter {i.source_nom}<span className="sr-only"> (nouvel onglet)</span></a>}<p className="mt-3 text-sm text-muted-foreground">Information relue le {i.valide_le?new Date(i.valide_le).toLocaleDateString('fr-FR'):"à confirmer"}. Vérifiez les conditions et les règles locales dans la source avant d’agir.</p></article>)}{!error&&!data?.length&&<div className="vide-guide"><p className="titre">{publicChoisi?`Aucune nouvelle règle pour ${PUBLICS_VEILLE[publicChoisi as keyof typeof PUBLICS_VEILLE].toLowerCase()} pour l’instant.`:'Aucune nouvelle règle publiée pour l’instant.'}</p><p className="explication">Ce qui vous concerne apparaîtra ici, relu avant publication.</p></div>}{(page>1||page*20<(count??0))&&<nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm">{page>1?<Link className="btn-secondaire min-h-11" href={filtre(publicChoisi??'',page-1)}>← Précédente</Link>:<span/>}<span>Page {page} sur {Math.max(1,Math.ceil((count??0)/20))}</span>{page*20<(count??0)?<Link className="btn-secondaire min-h-11" href={filtre(publicChoisi??'',page+1)}>Suivante →</Link>:<span/>}</nav>}<p className="text-sm text-muted-foreground">Cette sélection aide à repérer les changements. Elle ne remplace pas l’examen de votre situation par un professionnel compétent.</p></main>;
}
