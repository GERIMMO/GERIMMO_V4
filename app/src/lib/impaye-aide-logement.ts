import { ajouterMois } from "@/lib/delai-conge-bailleur";

export const ENTREE_EN_VIGUEUR_IMPAYES = "2027-01-01";

type Solde = { jour: string; detteCentimes: number };

/** Soldes nets ordonnés par date. Un solde nul clôt l’épisode. */
function episodeDeDette(jour: string, soldes: readonly Solde[]) {
  const aujourdhui = soldes.filter(s => s.jour <= jour);
  return aujourdhui.slice(aujourdhui.findLastIndex(s => s.detteCentimes <= 0) + 1);
}

export function signalementAideLogement(jour: string, soldes: readonly Solde[], termeNetCentimes?: number) {
  const episode = episodeDeDette(jour, soldes);
  if (!episode.length) return null;

  const nouveauRegime = jour >= ENTREE_EN_VIGUEUR_IMPAYES;
  const seuil = nouveauRegime
    ? 45001
    : termeNetCentimes !== undefined && termeNetCentimes > 0 ? 2 * termeNetCentimes : Infinity;
  const seuilAtteint = episode.find((s) => s.detteCentimes >= seuil)?.jour;
  const troisMois = nouveauRegime ? ajouterMois(episode[0].jour, 3) : undefined;
  const constitution = [seuilAtteint, troisMois].sort()[0];
  return constitution && constitution <= jour
    ? { constitution, limite: ajouterMois(constitution, 2) }
    : null;
}

/** Un dossier déjà en cours au changement de régime reste à vérifier auprès de la caisse. */
export function verificationTransitionImpayes(
  jour: string,
  resultat: { constitution: string; limite: string } | null,
  soldes: readonly Solde[] = [],
) {
  return jour < ENTREE_EN_VIGUEUR_IMPAYES
    ? resultat !== null && resultat.limite >= ENTREE_EN_VIGUEUR_IMPAYES
    : (resultat !== null && resultat.constitution < ENTREE_EN_VIGUEUR_IMPAYES)
      || episodeDeDette(jour, soldes).some(solde => solde.jour < ENTREE_EN_VIGUEUR_IMPAYES);
}

/** Repères modifiables issus des échéances et versements réels, sans prévoir les aides futures. */
export function historiqueDettePropose(
  jour: string,
  termes: readonly { periode: string; date_echeance: string; montant_du: number }[],
  encaissements: readonly { mois_caf?: string | null; mode: string | null; montant: number; date_paiement: string }[],
): Solde[] {
  const variations = new Map<string, number>();
  const aides = new Map<string, number>();
  const ajouter = (date: string, delta: number) => variations.set(date, (variations.get(date) ?? 0) + delta);
  for (const e of encaissements) {
    if (e.date_paiement > jour) continue;
    const cents = Math.round(Number(e.montant) * 100);
    if (e.mode === "caf" && e.mois_caf) aides.set(e.mois_caf, (aides.get(e.mois_caf) ?? 0) + cents);
    else ajouter(e.date_paiement, -cents);
  }
  for (const t of termes) {
    if (t.date_echeance > jour) continue;
    const du = Math.round(Number(t.montant_du) * 100);
    ajouter(t.date_echeance, Math.max(0, du - (aides.get(t.periode) ?? 0)));
  }
  const soldes: Solde[] = [];
  let solde = 0;
  for (const [date, variation] of [...variations].sort(([a], [b]) => a.localeCompare(b))) {
    solde += variation;
    const reste = Math.max(0, solde);
    if (reste !== (soldes.at(-1)?.detteCentimes ?? 0)) soldes.push({ jour: date, detteCentimes: reste });
  }
  return soldes;
}
