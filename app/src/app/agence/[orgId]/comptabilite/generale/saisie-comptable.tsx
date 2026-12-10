"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enregistrerEcritureGenerale, enregistrerSortieComptable, extournerEcritureGenerale, type EtatLivre } from "@/app/actions/comptabilite-generale";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { JOURNAUX_COMPTABLES, montantComptable, type ExerciceComptable } from "@/lib/comptabilite-generale";
import { calculerSortie, euroComptable } from "@/lib/immobilisations-comptables";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";

const CHAMP = "min-h-11 w-full rounded-lg border border-input bg-background px-3";

function useValidation(action: (f: FormData) => Promise<EtatLivre>) {
  const cle = useRef("");
  const [etat, notifier] = useState<EtatLivre>({});
  const [version, renouveler] = useState(0);
  const [attente, demarrer] = useTransition();
  const routeur = useRouter();
  function envoyer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const f = new FormData(form);
    preparerSoumission(form, f);
    if (!cle.current) cle.current = nouvelleCleEnvoi();
    f.set("cle_envoi", cle.current);
    notifier({});
    demarrer(async () => {
      try {
        const resultat = await action(f);
        notifier(resultat);
        if (resultat.succes) {
          cle.current = "";
          if (confirmerSoumission(f)) renouveler(v => v + 1);
          routeur.refresh();
        }
      } catch {
        notifier({ erreur: "La confirmation n’a pas abouti. Réessayez avec les mêmes informations." });
      }
    });
  }
  return { envoyer, etat, attente, version };
}

function Retour({ etat }: { etat: EtatLivre }) {
  return <>{etat.erreur && <p className="err" role="alert">{etat.erreur}</p>}{etat.succes && <p role="status">{etat.succes}</p>}</>;
}

export function SaisieSortie({ orgId, exercice, aujourdHui, comptes, documents }: {
  orgId: string;
  exercice: ExerciceComptable;
  aujourdHui: string;
  comptes: { compte: string; intitule: string }[];
  documents: { id: string; titre: string | null }[];
}) {
  const { envoyer, etat, attente, version } = useValidation(enregistrerSortieComptable.bind(null, orgId, exercice.id));
  const max = exercice.fin < aujourdHui ? exercice.fin : aujourdHui;
  return <details className="loc-carte" id="sortie-immobilisation">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Enregistrer une sortie d’immobilisation</summary>
    <form key={version} data-saisie-confirmee className="space-y-3" onSubmit={envoyer}>
      <fieldset className="min-w-0 space-y-3" disabled={attente}>
        <p className="text-sm">Reprenez la référence d’inventaire et les soldes de l’immobilisation à sa sortie. Enregistrez d’abord sa dernière dotation aux amortissements si elle est due.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Référence d’inventaire<input className={CHAMP} name="actif" placeholder="IMMO-12" required maxLength={60} /></label>
          <label className="grid gap-1 text-sm">Description du bien sorti<input className={CHAMP} name="libelle" required maxLength={150} minLength={2} /></label>
          <label className="grid gap-1 text-sm">Date de sortie<input className={CHAMP} type="date" name="jour" min={exercice.debut} max={max} required /></label>
          <label className="grid gap-1 text-sm">Date du justificatif<input className={CHAMP} type="date" name="jour_piece" max={aujourdHui} required /></label>
          <label className="grid gap-1 text-sm">Référence du justificatif<input className={CHAMP} name="piece" maxLength={120} required /></label>
          {documents.length > 0 && <label className="grid min-w-0 gap-1 text-sm">Fichier justificatif
            <select className={CHAMP} name="document"><option value="">Conserver la référence seule</option>
              {documents.map(d => <option value={d.id} key={d.id}>{d.titre || "Pièce sans titre"}</option>)}
            </select></label>}
        </div>
        <ChampsSortie comptes={comptes} />
        <label className="flex items-start gap-2 text-sm"><input required type="checkbox" className="mt-1" name="confirme" value="oui" />
          <span>J’ai vérifié le justificatif, les comptes et les montants à la date de sortie.</span></label>
        <BoutonEnvoi className="btn-secondaire min-h-11">Valider la sortie au grand livre</BoutonEnvoi>
      </fieldset>
      <Retour etat={etat} />
    </form>
  </details>;
}

function ChampsSortie({ comptes }: { comptes: { compte: string; intitule: string }[] }) {
  const [nature, choisir] = useState("cession");
  const [valeurs, saisir] = useState<Record<string, string>>({});
  const champs = [
    { nom: "valeur_brute", libelle: "Valeur brute" },
    { nom: "amortissements", libelle: "Amortissements comptabilisés" },
    { nom: "depreciation", libelle: "Dépréciation restant au bilan" },
  ];
  if (nature === "cession") champs.push({ nom: "prix_ht", libelle: "Prix de cession hors TVA" }, { nom: "tva", libelle: "TVA sur la cession" });
  const montants = Object.fromEntries(champs.map(c => [c.nom, montantComptable(valeurs[c.nom] ?? "") ?? -1]));
  const calcul = calculerSortie({
    valeur_brute: montants.valeur_brute, amortissements: montants.amortissements, depreciation: montants.depreciation,
    prix_ht: montants.prix_ht ?? 0, tva: montants.tva ?? 0,
  });
  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Type de sortie<select className={CHAMP} name="nature" value={nature} onChange={event => choisir(event.target.value)}>
        <option value="cession">Vente</option><option value="rebut">Mise au rebut</option>
      </select></label>
      <label className="grid gap-1 text-sm">Compte de l’immobilisation<input className={CHAMP} name="compte" list="comptes-sortie" required maxLength={15} /></label>
      <label className="grid gap-1 text-sm">Compte des amortissements<input className={CHAMP} name="compte_amort" list="comptes-sortie" required={montants.amortissements > 0} maxLength={15} /></label>
      <label className="grid gap-1 text-sm">Compte de la dépréciation<input className={CHAMP} name="compte_depreciation" list="comptes-sortie" required={montants.depreciation > 0} maxLength={15} /></label>
      <datalist id="comptes-sortie">{comptes.filter(c => /^2/.test(c.compte)).map(c => <option key={c.compte} value={c.compte}>{c.intitule}</option>)}</datalist>
      {champs.map(c => <label className="grid gap-1 text-sm" key={c.nom}>{c.libelle} (€)
        <input className={CHAMP} type="text" inputMode="decimal" name={c.nom} value={valeurs[c.nom] ?? ""} placeholder="0,00"
          required={c.nom === "valeur_brute" || c.nom === "prix_ht"}
          onChange={event => saisir({ ...valeurs, [c.nom]: event.target.value })} />
      </label>)}
    </div>
    {calcul && <dl className="grid gap-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-3">
      <div><dt>Valeur nette comptable</dt><dd className="font-semibold">{euroComptable(calcul.nette)}</dd></div>
      <div><dt>Écart comptable</dt><dd className="font-semibold">{euroComptable(calcul.ecart)}</dd></div>
      {nature === "cession" && <div><dt>Créance à enregistrer</dt><dd className="font-semibold">{euroComptable(calcul.creance)}</dd></div>}
    </dl>}
  </>;
}

export function SaisieComptable({ orgId, exercice, aujourdHui, ouverture, comptes, documents, dotation }: {
  orgId: string;
  exercice: ExerciceComptable;
  aujourdHui: string;
  ouverture: boolean;
  comptes: { compte: string; intitule: string }[];
  documents: { id: string; titre: string | null }[];
  dotation?: { reference: string; lignes: string };
}) {
  const { envoyer, etat, attente, version } = useValidation(enregistrerEcritureGenerale.bind(null, orgId, exercice.id));
  const [coller, choisirCollage] = useState(Boolean(dotation));
  const [nb, lignes] = useState(2);
  const derniereDate = exercice.fin < aujourdHui ? exercice.fin : aujourdHui;
  return (
    <details className="loc-carte" id="saisie" open={dotation ? true : undefined}>
      <summary className="min-h-11 cursor-pointer content-center font-semibold">{ouverture ? "Reprendre la balance d’ouverture" : "Saisir une écriture"}</summary>
      <form key={version} data-saisie-confirmee className="space-y-4" onSubmit={envoyer}>
        <fieldset className="min-w-0 space-y-3" disabled={attente}>
          {ouverture
            ? <><input type="hidden" name="journal" value="AN" /><input type="hidden" name="jour" value={exercice.debut} />
              <p className="text-sm">Reprenez les comptes de bilan de la comptabilité précédente, à la date d’ouverture. Les charges et les produits de l’exercice précédent restent dans son livre.</p></>
            : <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Journal<select className={CHAMP} name="journal" defaultValue={dotation ? "OD" : "BQ"}>
                {Object.entries(JOURNAUX_COMPTABLES).filter(([code]) => code !== "AN").map(([code, nom]) => <option key={code} value={code}>{nom}</option>)}
              </select></label>
              <label className="grid gap-1 text-sm">Date d’écriture<input className={CHAMP} type="date" name="jour" min={exercice.debut} max={derniereDate}
                defaultValue={dotation ? exercice.fin : undefined} required /></label>
            </div>}
          <label className="grid gap-1 text-sm">Libellé de l’écriture<input className={CHAMP} name="libelle" minLength={2} maxLength={200}
            defaultValue={dotation ? "Dotation du registre LMNP" : undefined} required /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Référence de la pièce<input className={CHAMP} name="reference" maxLength={120}
              defaultValue={dotation?.reference} required /></label>
            <label className="grid gap-1 text-sm">Date de la pièce<input className={CHAMP} type="date" name="jour_piece" max={aujourdHui}
              defaultValue={dotation ? exercice.fin : undefined} required /></label>
          </div>
          {documents.length > 0 && <label className="grid min-w-0 gap-1 text-sm">Fichier justificatif
            <select className={CHAMP} name="document"><option value="">Conserver la référence seule</option>
              {documents.map(d => <option value={d.id} key={d.id}>{d.titre || "Pièce sans titre"}</option>)}
            </select></label>}
          <button type="button" className="lien-discret min-h-11" onClick={() => choisirCollage(!coller)}>
            {coller ? "Saisir les lignes à l’écran" : "Coller les lignes d’un tableur"}
          </button>
          {coller ? <label className="grid gap-1 text-sm">Compte, intitulé, débit, crédit
            <textarea name="collage" className={`${CHAMP} py-2 font-mono`} rows={4} maxLength={160000} defaultValue={dotation?.lignes} required
              placeholder={"Compte;Intitulé;Débit;Crédit\n512;Banque;100,00;\n101;Capital;;100,00"} />
          </label> : <>
            <datalist id="comptes-utilises">{comptes.map(c => <option key={c.compte} value={c.compte}>{c.intitule}</option>)}</datalist>
            {Array.from({ length: nb }, (_, i) => <fieldset key={i} className="min-w-0 rounded-lg border border-border p-3">
              <legend className="px-1 text-sm">Ligne {i + 1}</legend>
              <div className="grid gap-2 sm:grid-cols-[1fr_2fr_1fr_1fr]">
                <label className="grid min-w-0 gap-1 text-sm">Compte<input className={CHAMP} name="compte" list="comptes-utilises" maxLength={15} /></label>
                <label className="grid min-w-0 gap-1 text-sm">Intitulé<input className={CHAMP} name="intitule" maxLength={100} /></label>
                <label className="grid min-w-0 gap-1 text-sm">Débit (€)<input className={CHAMP} name="debit" inputMode="decimal" /></label>
                <label className="grid min-w-0 gap-1 text-sm">Crédit (€)<input className={CHAMP} name="credit" inputMode="decimal" /></label>
              </div>
            </fieldset>)}
            <button type="button" className="btn-secondaire min-h-11" onClick={() => lignes(nb + 1)} disabled={nb >= 30}>Ajouter une ligne</button>
          </>}
          <label className="flex items-start gap-2 text-sm"><input required type="checkbox" className="mt-1" name="confirme" value="oui" />
            <span>J’ai vérifié la pièce et le détail des comptes. Une correction se passe par contre-écriture après validation.</span></label>
          <BoutonEnvoi className="btn-or min-h-11" enCours={attente} enCoursTexte="Validation…">Valider l’écriture</BoutonEnvoi>
        </fieldset>
        <Retour etat={etat} />
      </form>
    </details>
  );
}

export function ContreEcriture({ orgId, exercice, ecriture, dateMin, dateMax }: {
  orgId: string; exercice: string; ecriture: string; dateMin: string; dateMax: string;
}) {
  const { envoyer, etat, attente } = useValidation(extournerEcritureGenerale.bind(null, orgId, exercice, ecriture));
  return (
    <details className="mt-2">
      <summary className="min-h-11 cursor-pointer content-center text-sm">Passer une contre-écriture</summary>
      <form data-saisie-confirmee className="space-y-2" onSubmit={envoyer}>
        <fieldset className="min-w-0 space-y-2" disabled={attente || Boolean(etat.succes)}>
          <label className="grid gap-1 text-sm">Date de correction<input className={CHAMP} type="date" required name="jour" min={dateMin} max={dateMax} /></label>
          <label className="grid gap-1 text-sm">Motif de correction<input className={CHAMP} required name="motif" minLength={3} maxLength={160} /></label>
          <BoutonEnvoi className="btn-secondaire min-h-11">Valider la contre-écriture</BoutonEnvoi>
        </fieldset>
        <Retour etat={etat} />
      </form>
    </details>
  );
}
