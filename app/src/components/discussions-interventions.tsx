import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { incidentDansPerimetre, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { EchangesIntervention } from "./echanges-intervention";
export async function DiscussionsInterventions({org,base,perimetre=null}:{org:string;base:string;perimetre?:PerimetreChoisi|null}){
 const db=await createClient();
 const r=await db.from("incident_interventions").select("id,statut,incident:incidents!incident_interventions_incident_meme_org_fk!inner(numero,categorie,lot_id,bien_id),artisan:artisans!incident_interventions_artisan_id_fkey(raison_sociale)",{count:"exact"}).eq("organization_id",org).order("created_at",{ascending:false}).order("id").limit(perimetre?500:50);
 if(r.error)return <p role="alert" className="err">Les discussions d’intervention n’ont pas pu être chargées.</p>;
 // Un détenteur choisi : ses dossiers seulement, les cinquante plus récents comme pour tout le patrimoine.
 const siens=(r.data??[]).filter(m=>incidentDansPerimetre((Array.isArray(m.incident)?m.incident[0]:m.incident)??{lot_id:null},perimetre));
 const total=perimetre?siens.length:r.count??0;
 if(perimetre&&!siens.length)return <p className="text-sm">Aucune discussion d’intervention pour {perimetre.nom}.</p>;
 if(!r.data?.length)return <div className="space-y-2 rounded-[var(--rayon-carte)] border border-[var(--filet)] bg-[var(--carte)] p-4 shadow-[var(--ombre-1)]"><p className="text-sm">Les discussions à trois apparaissent dès qu’un artisan accepte une intervention.</p><Link className="inline-flex min-h-11 items-center text-sm font-medium underline" href={`${base}/incidents`}>Ouvrir les incidents</Link></div>;
 return <div className="space-y-3">{total>50&&<p className="text-sm text-muted-foreground">Les 50 interventions les plus récentes.</p>}{siens.slice(0,50).map(m=>{const i=Array.isArray(m.incident)?m.incident[0]:m.incident;const a=Array.isArray(m.artisan)?m.artisan[0]:m.artisan;return <details key={m.id} className="rounded-[var(--rayon-carte)] border border-[var(--filet)] bg-[var(--carte)] p-4 shadow-[var(--ombre-1)] [&>section]:mt-2 [&>section]:border-0 [&>section]:p-0 [&>section]:shadow-none"><summary className="min-h-11 cursor-pointer text-sm font-semibold">{i?.numero??"Intervention"} · {a?.raison_sociale??"Artisan"}{!["acceptee","planifiee","en_cours"].includes(m.statut)?" · terminée":""}</summary><EchangesIntervention intervention={m.id}/></details>})}</div>;
}
