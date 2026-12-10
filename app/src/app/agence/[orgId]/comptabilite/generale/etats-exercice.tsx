import { chiffreComptable, type ExerciceComptable } from "@/lib/comptabilite-generale";
import { preparerEtats, reperesLiasseSimplifiee, type Retraitements } from "@/lib/etats-comptables";
import type { preparerBilanSimplifie } from "@/lib/bilan-simplifie";
import type { preparerCompteResultatSimplifie } from "@/lib/compte-resultat-simplifie";
import { RetraitementsFiscaux } from "./retraitements-fiscaux";
import { BilanSimplifie, CompteResultatSimplifie } from "./bilan-simplifie";

const argent = (v: bigint) => `${chiffreComptable(v)} €`;

function LignesEtat({ lignes }: { lignes: { libelle: string; montant: bigint }[] }) {
  return <dl className="divide-y divide-border">{lignes.map(l => <div key={l.libelle} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
    <dt>{l.libelle}</dt><dd className="font-semibold">{argent(l.montant)}</dd>
  </div>)}</dl>;
}

export function EtatsExercice({ orgId, exercice, regime, etats, dossier, liasse, lien, lienAnnexes }: {
  orgId: string;
  exercice: string;
  regime: ExerciceComptable["regime"];
  etats: ReturnType<typeof preparerEtats>;
  dossier: { disponible: boolean; erreur: boolean; valeur: Retraitements | null };
  liasse: { bilan: ReturnType<typeof preparerBilanSimplifie>; resultat: ReturnType<typeof preparerCompteResultatSimplifie> } | null;
  lien: string;
  lienAnnexes: string;
}) {
  const reperes = dossier.valeur ? reperesLiasseSimplifiee(etats, dossier.valeur, regime) : null;
  const estIS = regime === "is";
  const formulaire = estIS ? {
    code: "2065-SD", lien: "https://www.impots.gouv.fr/sites/default/files/formulaires/2065-sd/2026/2065-sd_5381.pdf",
  } : {
    code: "2031-SD", lien: "https://www.impots.gouv.fr/sites/default/files/formulaires/2031-sd/2026/2031-sd_5396.pdf",
  };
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
      {dossier.disponible && !dossier.erreur && <>
        <div className="space-y-2 border-t border-border pt-3">
          <h3 className="font-medium">Passage du résultat comptable au résultat fiscal</h3>
          <p className="text-sm text-muted-foreground">Repères de la liasse simplifiée du millésime 2026 pour les exercices clos en 2025. Vérifiez les cases, les arrondis et les annexes dans la notice.</p>
          {reperes && dossier.valeur && <>
            <p className="text-sm" role="status">Retraitements enregistrés · version {dossier.valeur.version}.</p>
            <h4 className="text-sm font-semibold">2033-B · Résultats</h4>
            <LignesEtat lignes={reperes.resultat} />
            {etats.controle && <>
              <h4 className="text-sm font-semibold">2033-A · Totaux du bilan</h4>
              <LignesEtat lignes={reperes.bilan} />
              <LignesEtat lignes={[reperes.report]} />
            </>}
          </>}
          {liasse && <><BilanSimplifie bilan={liasse.bilan} /><CompteResultatSimplifie etat={liasse.resultat} /></>}
          {etats.controle && <RetraitementsFiscaux key={dossier.valeur?.version ?? 0} orgId={orgId} exercice={exercice} donnees={dossier.valeur} estIS={estIS} />}
          <div className="flex flex-wrap gap-x-4">
            {dossier.valeur && <a className="lien-discret inline-flex min-h-11 items-center" href={lienAnnexes}>Préparer les annexes 2033-E, F et G</a>}
            <a className="lien-discret inline-flex min-h-11 items-center" href="https://www.impots.gouv.fr/formulaire/2033-sd/liasse-bicsi-regime-rsi-tableaux-ndeg-2033-sd-2033-g-sd">Consulter la liasse simplifiée et sa notice</a>
            <a className="lien-discret inline-flex min-h-11 items-center" href={formulaire.lien}>Consulter le formulaire {formulaire.code}</a>
          </div>
        </div>
      </>}
    </section>
  );
}
