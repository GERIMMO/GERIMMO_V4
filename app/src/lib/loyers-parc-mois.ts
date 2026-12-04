export type MontantsLoyer = {
  attendu: number;
  recu: number;
  compense: number;
  resteDu: number;
};

export type MontantsLoyerMensuels = MontantsLoyer & { aEncaisser: number; reprisAuDecompte: number };

type MontantsTerme = {
  montant_du: number | string;
  montant_couvert: number | string;
  montant_compense?: number | string;
  statut?: string | null;
};

function centimes(montant: number | string): number {
  if (typeof montant === "string" && !montant.trim()) return NaN;
  const valeur = Number(montant);
  return valeur >= 0 ? Math.round(valeur * 100) : NaN;
}

/** Le SQL impute les encaissements par terme. Une compensation ne peut venir que d'une imputation distincte déjà enregistrée. */
export function ventilerLoyersMensuels(lignes: ReadonlyArray<MontantsTerme>): MontantsLoyerMensuels | null {
  let attendu = 0;
  let recu = 0;
  let compense = 0;
  let repris = 0;
  for (const ligne of lignes) {
    const du = centimes(ligne.montant_du);
    const verse = centimes(ligne.montant_couvert);
    const credit = centimes(ligne.montant_compense ?? 0);
    if (![du, verse, credit].every(Number.isSafeInteger)) return null;
    const partRecue = Math.min(du, verse);
    // Une échéance ne peut être couverte au-delà de son dû ni absorber le découvert d'une autre.
    attendu += du;
    recu += partRecue;
    const partCompensee = Math.min(du - partRecue, credit);
    compense += partCompensee;
    if (estReprisAuDecompte(ligne)) repris += du - partRecue - partCompensee;
    if (!Number.isSafeInteger(attendu)) return null;
  }
  const reste = attendu - recu - compense;
  return { attendu: attendu / 100, recu: recu / 100, compense: compense / 100,
    resteDu: reste / 100, aEncaisser: (reste - repris) / 100, reprisAuDecompte: repris / 100 };
}

/** Projection historique du bail : le reste brut peut comprendre ce qui est repris au décompte. */
export function ventilerLoyers(lignes: ReadonlyArray<MontantsTerme>): MontantsLoyer | null {
  const mois = ventilerLoyersMensuels(lignes);
  if (!mois) return null;
  const { attendu, recu, compense, resteDu } = mois;
  return { attendu, recu, compense, resteDu };
}

/**
 * Terme resté dû sur un bail dont le décompte de départ est finalisé (`quittancement_mois` rend `au_decompte`).
 * Le terme garde son montant historique et reste exclu des gestes d’encaissement et de relance.
 */
export function estReprisAuDecompte(ligne: { statut?: string | null }): boolean {
  return ligne.statut === "au_decompte";
}

/** Le reste dû des termes repris au décompte, en euros ; `null` si un montant est illisible (jamais converti en zéro). */
export function resteReprisAuDecompte(lignes: ReadonlyArray<MontantsTerme & { statut?: string | null }>): number | null {
  const ventilation = ventilerLoyers(lignes.filter(estReprisAuDecompte));
  return ventilation && ventilation.resteDu;
}

/** Projection gardée pour les tuiles historiques de l'agence et du parc. */
export function resumerLoyersParcMois(lignes: ReadonlyArray<MontantsTerme>) {
  const ventilation = ventilerLoyers(lignes);
  return ventilation && { attendu: ventilation.attendu, encaisse: ventilation.recu };
}

/** Un montant illisible n'est jamais converti en zéro ni présenté comme un total fiable. */
export function totalEncaissements(lignes: { montant: number | string }[]): number | null {
  let centimes = 0;
  for (const ligne of lignes) {
    const montant = typeof ligne.montant === "string" && !ligne.montant.trim() ? NaN : Number(ligne.montant);
    if (!Number.isFinite(montant) || montant <= 0) return null;
    const ajout = Math.round(montant * 100);
    if (Math.abs(montant - ajout / 100) > Number.EPSILON * Math.max(1, Math.abs(montant)) * 4) return null;
    if (!Number.isSafeInteger(ajout) || !Number.isSafeInteger(centimes + ajout)) return null;
    centimes += ajout;
  }
  return centimes / 100;
}
