import { factureLisible } from "@/lib/reperes-intervention";
import { ApercuDocumentEspace } from "@/components/apercu-document-espace";
import { PrioriteIncident } from "@/components/navigation-incident";
import { createClient } from "@/lib/supabase/server";
import { eur, formaterDate, formaterDateHeure } from "@/lib/ged";
import { avantRendezVous } from "@/lib/rendez-vous-anticipe";
import {
  etatReglementFacture,
  imputationAuLocataire,
  LIBELLES_ETAT_REGLEMENT,
  MOYENS_REGLEMENT,
  phraseEtatReglement,
  type MoyenReglement,
  type NatureReglementFacture,
} from "@/lib/reglement-facture";
import { RefusFacture, ValidationFacture } from "./validation-facture";
import { FormulaireReglement, RetraitReglement } from "./reglement-facture";
import { EchecLecture } from "../documents/echec-lecture";
import { PartLocataireFacture } from "./part-locataire-facture";

type MissionFacturee = {
  id: string;
  debut_prevu: string | null;
  terminee_le: string | null;
};

type Reglement = {
  id: string;
  facture_id: string;
  montant_cents: number | string;
  date_reglement: string;
  moyen: string;
  reference: string | null;
  created_at: string;
  retire_le: string | null;
  retrait_motif: string | null;
  nature: NatureReglementFacture;
};

function FacturesIndisponibles({ quoi }: { quoi: string }) {
  return <><PrioriteIncident id="lecture-factures" action={{ titre: "Vérifier les factures indisponibles", cible: "factures", responsable: "Vous", priorite: 120, etat: "Suivi à vérifier" }}/><EchecLecture quoi={[quoi]}/></>;
}

const COULEUR_ETAT: Record<string, string> = {
  deposee: "puce puce-rouge",
  validee: "puce puce-prep",
  partiellement_reglee: "puce puce-encre",
  reglee: "puce puce-loue",
  refusee: "puce puce-grise",
};

// `base` : « /espace/<id> » chez le propriétaire direct, « /agence/<id> » chez une agence (décision D27) ; la fiche
// d'incident le transmet, avec l'imputation qui oriente le règlement (D23).
export async function FacturesIncident({orgId,incidentId,imputation,suiviLocataire=false,base}:{
  orgId:string; incidentId:string; imputation?:string|null; suiviLocataire?:boolean; base:string;
}) {
  const supabase = await createClient();
  // D20 (ART-21) : le rendez-vous prévu et la date de fin se lisent à côté de la facture, pour que le gérant voie
  // si le travail a été déclaré fait avant le rendez-vous confirmé avec le locataire.
  const {data: missions,error:em} = await supabase.from("incident_interventions").select("id,debut_prevu,terminee_le").eq("organization_id",orgId).eq("incident_id",incidentId);
  if(em) return <FacturesIndisponibles quoi="les factures de cette intervention"/>;
  if(!missions?.length) return null;
  const missionDe = new Map((missions as MissionFacturee[]).map(m=>[m.id,m]));
  const {data: factures,error} = await supabase.from("intervention_factures").select("id,intervention_id,numero,montant_ttc_cents,montant_reference_cents,ecart_justification,document_id,validee_le,decision_motif,imputation_validee,reglee_le,refusee_le,refus_motif,deposee_le,relancee_le,relances").eq("organization_id",orgId).in("intervention_id",missions.map(m=>m.id)).order("deposee_le",{ascending:false});
  if(error) return <FacturesIndisponibles quoi="les factures de cette intervention"/>;
  if(!factures?.length) return null;
  // D23 : les règlements déclarés (lus par la politique de l'organisation ; l'écriture ne passe que par fonction).
  const ids = factures.map(f => f.id);
  const [{ data: reglements, error: er }, { data: parts, error: ep }] = await Promise.all([
    supabase.from("intervention_facture_reglements").select("id,facture_id,montant_cents,date_reglement,moyen,reference,created_at,retire_le,retrait_motif,nature")
      .eq("organization_id",orgId).in("facture_id",ids).order("date_reglement",{ascending:true}).order("created_at",{ascending:true}),
    supabase.from("intervention_facture_parts_locataires").select("facture_id,montant_cents,justification,version")
      .eq("organization_id",orgId).in("facture_id",ids),
  ]);
  if(er) return <FacturesIndisponibles quoi="les factures de cette intervention et leurs règlements"/>;
  const partsDe = new Map((parts ?? []).map(p => [p.facture_id, p]));
  const reglementsDe = (factureId:string) => ((reglements ?? []) as Reglement[]).filter(r=>r.facture_id===factureId);
  // Audit palier 1 (P1-03) : la facture en vigueur d'abord ; une facture refusée reste lisible en dessous, sans geste.
  const ordonnees = [...factures.filter(f=>!f.refusee_le), ...factures.filter(f=>f.refusee_le)];
  const totaux = { aRecevoir: 0, enValidation: 0 };
  for (const facture of ordonnees) {
    const { etat, resteCents } = etatReglementFacture(facture, reglementsDe(facture.id));
    if (etat === "deposee") totaux.enValidation += Number(facture.montant_ttc_cents);
    if (etat === "validee" || etat === "partiellement_reglee") totaux.aRecevoir += resteCents;
  }
  return <><dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-[var(--filet)] p-3 text-sm">
    <div><dt>À recevoir par l’artisan</dt><dd className="font-semibold">{eur(totaux.aRecevoir / 100)}</dd></div>
    <div><dt>En attente de validation</dt><dd className="font-semibold">{eur(totaux.enValidation / 100)}</dd></div>
  </dl>{ordonnees.map(f=>{
    const titre = factureLisible(f.numero, f.deposee_le, "Facture");
    const mission = missionDe.get(f.intervention_id);
    const termineLe = mission?.terminee_le ?? null;
    const termineAvant = termineLe !== null && avantRendezVous(mission?.debut_prevu, new Date(termineLe));
    const lignes = reglementsDe(f.id);
    const { etat, resteCents } = etatReglementFacture(f, lignes);
    const total = (nature: Reglement["nature"]) => lignes.filter(r => (r.nature ?? "bailleur") === nature && !r.retire_le)
      .reduce((somme, r) => somme + Number(r.montant_cents), 0);
    const partage = partsDe.get(f.id);
    return <section id={`facture-${f.id}`} key={f.id} className={`incident-facture${f.refusee_le ? " incident-facture-refusee" : ""} rounded-xl border border-[var(--filet)] bg-[var(--carte)] p-4 space-y-3`}>
    {etat !== "reglee" && etat !== "refusee" && <PrioriteIncident id={`facture-${f.id}`} action={{ titre: etat === "deposee" ? "Vérifier la facture avant règlement" : "Déclarer un règlement déjà effectué", cible: `facture-${f.id}`, responsable: "Vous", priorite: etat === "deposee" ? 80 : 70, etat: "Facture à traiter" }}/>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{titre} — {eur(f.montant_ttc_cents / 100)} TTC</h3>
      <span className={COULEUR_ETAT[etat] ?? "puce puce-grise"}>{LIBELLES_ETAT_REGLEMENT[etat]}</span>
    </div>
    {(mission?.debut_prevu || termineLe) && <p className="text-sm text-muted-foreground">
      {mission?.debut_prevu && <>Rendez-vous prévu le {formaterDateHeure(mission.debut_prevu)}</>}
      {mission?.debut_prevu && termineLe && " · "}
      {termineLe && <>Intervention terminée le {formaterDateHeure(termineLe)}</>}
    </p>}
    {/* Audit du 10/12 (INC-16, P-49) : le conseil ne vaut qu'avant la décision ; il disparaît d'une facture validée,
        réglée ou refusée. */}
    {termineAvant && etat === "deposee" && <p role="note" className="rounded-lg border-l-4 border-[var(--warning)] bg-[var(--warning-soft)] px-3.5 py-3 text-sm text-[var(--warning-soft-foreground)]">
      L’artisan a déclaré l’intervention terminée avant le rendez-vous confirmé avec le locataire : contrôlez le travail avant de valider.
    </p>}
    {/* P2-04 : l'artisan a relancé pour cette facture (la relance vit tant que la facture n'est ni réglée ni refusée). */}
    {f.relancee_le && etat !== "reglee" && etat !== "refusee" && <p role="note" data-facture-relancee className="rounded-lg border-l-4 border-[var(--warning)] bg-[var(--warning-soft)] px-3.5 py-3 text-sm text-[var(--warning-soft-foreground)]">
      L’artisan vous a relancé le {formaterDate(f.relancee_le)} pour cette facture{Number(f.relances) > 1 ? ` (${f.relances} relances)` : ""}, déposée le {formaterDate(f.deposee_le)}.
    </p>}
    <ApercuDocumentEspace fichier={`${base}/documents/${f.document_id}/fichier`} titre={titre}
      libelleAction={f.refusee_le ? "Consulter la facture refusée" : f.validee_le ? "Consulter la facture" : "Consulter la facture avant de décider"} />
    {f.montant_reference_cents != null && f.montant_ttc_cents !== f.montant_reference_cents && <p>Écart avec le montant autorisé de {eur(f.montant_reference_cents / 100)} : {f.ecart_justification}</p>}
    {f.refusee_le ? <p data-facture-refusee>
      Refusée le {formaterDateHeure(f.refusee_le)} : « {f.refus_motif} » Elle reste au dossier, sans être modifiée ; l’artisan peut déposer une autre facture.
    </p> : f.validee_le ? <>
      <p>Validée le {formaterDateHeure(f.validee_le)}. {f.decision_motif}</p>
      {/* D23 : le règlement se déclare ici, sur la facture validée ; il n'est jamais exécuté par Gerimmo. */}
      <div className="space-y-3" aria-label={`Règlement de la ${titre.replace(/^Facture/, "facture")}`}>
        <p className="font-medium">{phraseEtatReglement(etat, resteCents, f.reglee_le)}</p>
        {lignes.length > 0 && <ul className="space-y-2 text-sm">
          {lignes.map(r => {
            const moyen = MOYENS_REGLEMENT[r.moyen as MoyenReglement] ?? r.moyen;
            return <li key={r.id} className={`rounded-lg border border-[var(--filet)] px-3 py-2 ${r.retire_le ? "text-muted-foreground" : ""}`}>
              <span className={r.retire_le ? "line-through" : ""}>{formaterDate(r.date_reglement)} · {moyen} · {eur(Number(r.montant_cents) / 100)}{r.reference ? ` · réf. ${r.reference}` : ""}
                {r.nature === "locataire" ? " · Locataire vers artisan" : r.nature === "remboursement" ? " · Locataire vers bailleur" : ""}</span>
              {/* Toujours monté, retiré ou non : son message de succès et le focus survivent à la revalidation. */}
              <RetraitReglement orgId={orgId} reglementId={r.id} auJournal={r.nature !== "locataire"}
                retrait={r.retire_le ? `Retiré le ${formaterDate(r.retire_le)} : « ${r.retrait_motif ?? ""} »${r.nature === "locataire" ? "." : " (contre-écriture passée au journal)."}` : null}/>
            </li>;
          })}
        </ul>}
        {/* Toujours monté, soldée ou non : sur un règlement total, le message de succès ne disparaît pas avec le formulaire. */}
        <FormulaireReglement orgId={orgId} factureId={f.id} resteCents={resteCents}
          imputationLocataire={!suiviLocataire && imputationAuLocataire(imputation ?? f.imputation_validee)}/>
        {ep && suiviLocataire && <p className="err" role="alert">La part du locataire est indisponible. Rechargez la facture.</p>}
        {!ep && (suiviLocataire || partage) && <PartLocataireFacture orgId={orgId} factureId={f.id} part={partage ? Number(partage.montant_cents) : null}
          version={partage?.version ?? 0} justification={partage?.justification ?? ""} avance={total("bailleur")}
          direct={total("locataire")} rembourse={total("remboursement")} resteArtisan={resteCents} actif={suiviLocataire} />}
      </div>
    </> : <><ValidationFacture orgId={orgId} factureId={f.id}/><RefusFacture orgId={orgId} factureId={f.id}/></>}
  </section>;})}</>;
}
