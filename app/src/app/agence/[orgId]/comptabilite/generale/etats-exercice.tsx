import { euroComptable } from "@/lib/immobilisations-comptables";
import { type ExerciceComptable } from "@/lib/comptabilite-generale";
import { calculerPassageFiscal, preparerEtats, reperesLiasseSimplifiee, type Retraitements } from "@/lib/etats-comptables";
import type { preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import type { preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";
import { RetraitementsFiscaux } from "./retraitements-fiscaux";
import { BilanSimplifie, CompteResultatSimplifie } from "./bilan-simplifie";
import { noticeLiasse, type MillesimeLiasse } from "@/lib/millesimes-liasse";
import { dureeFiscaleIS } from "@/lib/impot-societes";
import { ImpotSocietes } from "./impot-societes";

const argent = euroComptable;

function LignesEtat({ lignes }: { lignes: { libelle: string; montant: bigint }[] }) {
  return <dl className="divide-y divide-border">{lignes.map(l => <div key={l.libelle} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
    <dt>{l.libelle}</dt><dd className="font-semibold">{argent(l.montant)}</dd>
  </div>)}</dl>;
}

export function EtatsExercice({ orgId, exercice, regime, debut, fin, etats, dossier, liasse, lien, lienAnnexes }: {
  orgId: string;
  exercice: string;
  regime: ExerciceComptable["regime"];
  debut: string;
  fin: string;
  etats: ReturnType<typeof preparerEtats>;
  dossier: { disponible: boolean; erreur: boolean; valeur: Retraitements | null; millesime: MillesimeLiasse | null };
  liasse: { bilan: ReturnType<typeof preparerBilanSimplifie>; resultat: ReturnType<typeof preparerCompteResultatSimplifie> } | null;
  lien: string;
  lienAnnexes: string;
}) {
  const reperes = dossier.valeur ? reperesLiasseSimplifiee(etats, dossier.valeur, regime) : null;
  const estIS = regime === "is";
  const dureeIS = estIS ? dureeFiscaleIS(debut, fin) : null;
  const baseIS = estIS && dossier.valeur ? calculerPassageFiscal(etats.resultatTotal, dossier.valeur).apresDeficits : null;
  const codeFormulaire = estIS ? "2065-SD" : "2031-SD";
  const numerotation = estIS ? { 2024: 4551, 2025: 4994, 2026: 5381 } : { 2024: 4571, 2025: 5028, 2026: 5396 };
  const formulaire = codeFormulaire.toLowerCase();
  const zero = BigInt(0);
  return (
    <section id="etats" className="loc-carte space-y-4" aria-labelledby="titre-etats">
      <h2 className="text-lg font-semibold" id="titre-etats">Bilan et compte de résultat préparatoires</h2>
      {!etats.controle && <div role="status" className="rounded-lg border border-border p-3 text-sm">
        <p>Certains comptes ou soldes demandent un classement. Vérifiez-les avant d’utiliser les totaux.</p>
        {!!etats.aAffecter.length && <ul>{etats.aAffecter.map(l => <li key={l.compte}>{l.compte} · {l.intitule} · {argent(l.debit - l.credit)}</li>)}</ul>}
        {etats.aVentiler !== zero && <p>Résultat à ventiler : {argent(etats.aVentiler)}.</p>}
      </div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><h3 className="font-medium">Actif</h3><LignesEtat lignes={[...etats.actif, { libelle: "Total actif préparé", montant: etats.totalActif }]} /></div>
        <div><h3 className="font-medium">Passif</h3><LignesEtat lignes={[...etats.passif, { libelle: "Total passif préparé", montant: etats.totalPassif }]} /></div>
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer content-center font-medium">Détail du compte de résultat</summary>
        <LignesEtat lignes={[...etats.resultat, { libelle: "Résultat comptable", montant: etats.resultatTotal }]} />
      </details>
      <a className="btn-secondaire inline-flex min-h-11 items-center" href={lien}>Exporter le dossier de préparation (CSV)</a>
      {dossier.erreur && <p className="err" role="alert">Impossible de lire la dernière version des retraitements.</p>}
      {dossier.disponible && !dossier.erreur && dossier.millesime && <>
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="font-medium">Passage du résultat comptable au résultat fiscal</h3>
          <p className="text-sm text-muted-foreground">Liasse simplifiée du millésime {dossier.millesime}. Vérifiez les cases, les arrondis et les annexes dans la notice.</p>
          {reperes && dossier.valeur && <>
            <p className="text-sm" role="status">Retraitements enregistrés · version {dossier.valeur.version}.</p>
            <h4 className="text-sm font-semibold">2033-B · Résultats</h4>
            <LignesEtat lignes={reperes.resultat} />
            {etats.controle && <>
              <h4 className="text-sm font-semibold">2033-A · Totaux du bilan</h4>
              <LignesEtat lignes={reperes.bilan} />
              <LignesEtat lignes={[reperes.report]} />
              {dureeIS && baseIS !== null && baseIS >= zero && <ImpotSocietes key={dossier.valeur.version}
                resultat={baseIS.toString()} duree={dureeIS} annee={fin.slice(0, 4)} />}
            </>}
          </>}
          {liasse && <><BilanSimplifie bilan={liasse.bilan} /><CompteResultatSimplifie etat={liasse.resultat} /></>}
          {etats.controle && <RetraitementsFiscaux key={dossier.valeur?.version ?? 0} orgId={orgId} exercice={exercice} donnees={dossier.valeur} estIS={estIS} />}
          <div className="flex flex-wrap gap-x-4">
            {dossier.valeur && <a className="lien-discret inline-flex min-h-11 items-center" href={lienAnnexes}>Préparer les annexes 2033-E, F et G</a>}
            <a className="lien-discret inline-flex min-h-11 items-center" href={noticeLiasse(dossier.millesime)}>Consulter la notice de la liasse simplifiée</a>
            <a className="lien-discret inline-flex min-h-11 items-center" href={`https://www.impots.gouv.fr/sites/default/files/formulaires/${formulaire}/${dossier.millesime}/${formulaire}_${numerotation[dossier.millesime]}.pdf`}>Consulter le formulaire {codeFormulaire}</a>
          </div>
        </div>
      </>}
    </section>
  );
}
