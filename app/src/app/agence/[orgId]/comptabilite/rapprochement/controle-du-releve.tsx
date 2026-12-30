"use client";

import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { ChampFichier } from "@/components/champ-fichier";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmerRapprochement } from "@/app/actions/rapprochement-bancaire";
import { confirmerRapprochementFonds } from "@/app/actions/fonds-mandants";
import { eur } from "@/lib/ged";
import { confirmerSoumission, preparerSoumission } from "@/lib/protection-saisie";
import { decoderReleve, lireMontantReleve, lireReleveComplet, TAILLE_MAX_RELEVE, type LigneReleve } from "@/lib/releve-bancaire";
import {
  MOTIFS_HORS_JOURNAL, proposerRapprochements, verifierRapprochement,
  type DecisionBancaire, type EcritureArapprocher, type MotifHorsJournal,
} from "@/lib/rapprochement-bancaire";

const CHAMP = "min-h-11 w-full rounded-lg border border-input bg-background px-3";
const argent = (centimes: number) => eur(centimes / 100);
const jour = (date: string) => date.split("-").reverse().join("/");

export function ControleDuReleve({ orgId, mois, version, ecritures, compteFonds }: {
  orgId: string;
  mois: string;
  version: number;
  ecritures: EcritureArapprocher[];
  compteFonds?: string;
}) {
  const router = useRouter();
  const numeroLecture = useRef(0);
  const [attente, demarrer] = useTransition();
  const [lignes, lignesLues] = useState<LigneReleve[] | null>(null);
  const [decisions, modifierDecisions] = useState<Record<number, DecisionBancaire>>({});
  const [horsReleve, modifierHorsReleve] = useState<string[]>([]);
  const [ouverture, modifierOuverture] = useState("");
  const [cloture, modifierCloture] = useState("");
  const [confirme, modifierConfirmation] = useState(false);
  const [erreur, afficherErreur] = useState("");
  const [succes, afficherSucces] = useState(false);
  const [active, afficherLigne] = useState<number | null>(null);
  const bilan = lignes ? verifierRapprochement(lignes, ecritures, decisions, new Set(horsReleve)) : null;
  const ops = lignes?.reduce((total, ligne) => total + ligne.centimes, 0) ?? 0;
  const soldeDebut = lireMontantReleve(ouverture);
  const soldeFin = lireMontantReleve(cloture);
  const ecart = soldeDebut !== null && soldeFin !== null ? soldeFin - soldeDebut - ops : null;
  const enregistrable = bilan && !bilan.aRevoir && !bilan.doublon && !bilan.nonTraitees.length && ecart === 0;

  async function lireFichier(fichier: File | undefined) {
    const lecture = ++numeroLecture.current;
    afficherErreur("");
    afficherSucces(false);
    afficherLigne(null);
    modifierHorsReleve([]);
    modifierConfirmation(false);
    lignesLues(null);
    modifierDecisions({});
    if (!fichier) return;
    if (fichier.size > TAILLE_MAX_RELEVE) {
      afficherErreur("Exportez seulement les opérations du mois choisi (fichier de 2 Mo maximum).");
      return;
    }
    try {
      const octets = await fichier.arrayBuffer();
      if (lecture !== numeroLecture.current) return;
      const lu = lireReleveComplet(decoderReleve(octets));
      if ("erreur" in lu) { afficherErreur(lu.erreur); return; }
      if (lu.tronque || lu.illisibles) {
        afficherErreur("Certaines opérations sont illisibles ou le fichier est trop long. Exportez de nouveau le mois en CSV ou OFX.");
        return;
      }
      if (lu.lignes.some(l => l.date.slice(0, 7) !== mois.slice(0, 7))) {
        afficherErreur("Le relevé contient des opérations d’un autre mois. Exportez uniquement le mois affiché.");
        return;
      }
      modifierDecisions(proposerRapprochements(lu.lignes, ecritures));
      lignesLues(lu.lignes);
    } catch {
      if (lecture === numeroLecture.current) afficherErreur("Impossible de lire ce fichier. Essayez un nouvel export.");
    }
  }

  function modifier(id: number, decision: DecisionBancaire) {
    modifierConfirmation(false);
    modifierDecisions(previous => ({ ...previous, [id]: decision }));
  }

  function enregistrer(formulaire: HTMLFormElement) {
    if (!enregistrable || !confirme || soldeDebut === null || soldeFin === null) return;
    const saisie = new FormData(formulaire);
    preparerSoumission(formulaire, saisie);
    afficherErreur("");
    demarrer(async () => {
      try {
        const demande = {
          mois, version, ouverture: soldeDebut, cloture: soldeFin, mouvements: bilan.mouvements, horsReleve,
        };
        const resultat = await (compteFonds ? confirmerRapprochementFonds(orgId, compteFonds, demande) : confirmerRapprochement(orgId, demande));
        if ("erreur" in resultat) { afficherErreur(resultat.erreur); return; }
        confirmerSoumission(saisie);
        afficherSucces(true);
        modifierConfirmation(false);
        router.refresh();
      } catch {
        afficherErreur("La confirmation n’a pas abouti. Réessayez avec les mêmes informations.");
      }
    });
  }

  return (
    <form data-saisie-confirmee className="loc-carte space-y-4" onSubmit={event => { event.preventDefault(); enregistrer(event.currentTarget); }}>
      <h2 className="text-lg font-semibold">Contrôler le relevé</h2>
      <fieldset disabled={attente} className="min-w-0 space-y-4">
        {/* Lot D du visuel (17/12) : le champ de fichier en français, comme ailleurs. */}
        <div className="grid gap-2 text-sm"><label htmlFor="releve-local">Relevé bancaire du mois (CSV ou OFX)</label>
          <ChampFichier id="releve-local" name="releve_local" accept=".csv,.ofx,text/csv,application/x-ofx"
            aria-describedby="aide-releve" onChange={e => void lireFichier(e.target.files?.[0])} />
        </div>
        <div id="aide-releve" className="space-y-1 text-sm text-muted-foreground">
          <p>Le fichier et ses libellés bancaires restent sur cet appareil. À la confirmation, les dates, montants et décisions sont enregistrés.</p>
          <p>Pour un mois sans mouvement, importez le fichier CSV avec ses en-têtes et renseignez le même solde dans les deux champs.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Solde de début sur le relevé (€)
            <input name="ouverture" inputMode="decimal" value={ouverture} placeholder="0,00" className={CHAMP}
              onChange={e => { modifierOuverture(e.target.value); modifierConfirmation(false); }} />
          </label>
          <label className="grid gap-1 text-sm">Solde de fin sur le relevé (€)
            <input name="cloture" inputMode="decimal" value={cloture} placeholder="0,00" className={CHAMP}
              onChange={e => { modifierCloture(e.target.value); modifierConfirmation(false); }} />
          </label>
        </div>
        {lignes && <div className="space-y-4">
          <div className="rounded-lg border border-border p-3 text-sm" role="status">
            <p>{lignes.length} mouvement{lignes.length === 1 ? "" : "s"} · variation du mois {argent(ops)}</p>
            <p>{ecart === null ? "Renseignez les deux soldes." : ecart === 0 ? "Les soldes concordent." : `Écart à résoudre : ${argent(ecart)}.`}</p>
            <p>{bilan?.aRevoir ?? 0} mouvement(s) du relevé à vérifier · {bilan?.nonTraitees.length ?? 0} ligne(s) du livre de comptes à expliquer</p>
            {bilan?.doublon && <p className="err">Chaque ligne du livre de comptes ne peut être utilisée qu’une fois.</p>}
          </div>
          {lignes.length > 0 && <ul className="divide-y divide-border" aria-label="Opérations du relevé">
            {lignes.map(ligne => {
              const decision = decisions[ligne.position];
              return <li key={ligne.position} className="space-y-2 py-2">
                <button type="button" className="flex min-h-11 w-full flex-wrap justify-between gap-x-4 text-left text-sm"
                  aria-expanded={active === ligne.position} onClick={() => afficherLigne(active === ligne.position ? null : ligne.position)}>
                  <span className="break-all sm:break-normal">{jour(ligne.date)} · {ligne.libelle || "Sans libellé"} · <strong>{argent(ligne.centimes)}</strong></span>
                  <span className="lien-discret">{decision?.motif ? MOTIFS_HORS_JOURNAL[decision.motif] : decision?.ecritures.length ? `${decision.ecritures.length} ligne(s) du livre` : "Associer"}</span>
                </button>
                {active === ligne.position && <div className="space-y-2 rounded-lg border border-border p-3">
                  {!compteFonds && <label className="grid gap-1 text-sm">Traitement de l’opération
                    <select className={CHAMP} value={decision?.motif ?? ""}
                      onChange={e => modifier(ligne.position, { ecritures: [], motif: (e.target.value || null) as MotifHorsJournal | null })}>
                      <option value="">Associer au livre de gestion</option>
                      {Object.entries(MOTIFS_HORS_JOURNAL).map(([id, libelle]) => <option value={id} key={id}>{libelle}</option>)}
                    </select>
                  </label>}
                  {!decision?.motif && <fieldset className="min-w-0 space-y-1">
                    <legend className="text-sm">Lignes du livre de comptes à associer à ce mouvement</legend>
                    <p className="text-xs text-muted-foreground">Cochez plusieurs lignes si le débit ou le crédit a été réparti entre elles.</p>
                    {ecritures.filter(e => decision?.ecritures.includes(e.id) || (!bilan?.liees.has(e.id) && !horsReleve.includes(e.id))).map(e => (
                      <label key={e.id} className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" checked={decision?.ecritures.includes(e.id) ?? false} onChange={event => {
                          const liste = decision?.ecritures ?? [];
                          modifier(ligne.position, { ecritures: event.target.checked ? [...liste, e.id] : liste.filter(id => id !== e.id), motif: null });
                        }} />
                        <span>{jour(e.jour)} · {e.libelle ?? e.categorie} · {argent(e.centimes)}</span>
                      </label>
                    ))}
                  </fieldset>}
                </div>}
              </li>;
            })}
          </ul>}
          {!compteFonds && bilan && (bilan.nonTraitees.length > 0 || horsReleve.length > 0) && <fieldset className="min-w-0 space-y-1">
            <legend className="text-sm font-semibold">Lignes du livre sans opération sur ce relevé</legend>
            <p className="text-sm text-muted-foreground">Cochez les lignes qui figurent sur un autre compte ou relevé, ou qui correspondent à une correction sans mouvement d’argent.</p>
            {ecritures.filter(e => !bilan.liees.has(e.id)).map(e => <label key={e.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={horsReleve.includes(e.id)} onChange={event => {
                modifierHorsReleve(event.target.checked ? [...horsReleve, e.id] : horsReleve.filter(id => id !== e.id));
                modifierConfirmation(false);
              }} />
              <span>{jour(e.jour)} · {e.libelle ?? e.categorie} · {argent(e.centimes)}</span>
            </label>)}
          </fieldset>}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" disabled={!enregistrable} checked={confirme} onChange={e => modifierConfirmation(e.target.checked)} />
            <span>{compteFonds ? "J’ai vérifié le relevé complet et le rapprochement de chaque mouvement de fonds mandants." : "J’ai vérifié le relevé complet, les rapprochements proposés et les opérations écartées."}</span>
          </label>
          <BoutonEnvoi className="btn-or min-h-11" disabled={!enregistrable || !confirme} enCours={attente} enCoursTexte="Enregistrement…">
            Enregistrer le contrôle
          </BoutonEnvoi>
        </div>}
      </fieldset>
      {erreur && <p className="err" role="alert">{erreur}</p>}
      {succes && <p role="status">Le contrôle du mois a été enregistré.</p>}
    </form>
  );
}
