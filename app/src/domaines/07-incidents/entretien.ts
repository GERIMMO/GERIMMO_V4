// Essai 07-06. Le locataire confirme une commande personnelle et une date
// convenue avec son artisan. Ce n'est pas une mission du réseau du bailleur.
export type NaturePreuve = "photo" | "facture";
export type GesteEntretien =
  | { geste: "choisir"; artisan: string; enMonNom: true }
  | { geste: "dater"; rendezVous: string }
  | { geste: "diagnostic" }
  | { geste: "clore"; fichier: File; partager: true };

export type Entretien = {
  artisan: string;
  rendezVous: string | null;
  diagnostic: boolean;
  preuve: NaturePreuve | null;
};

export type VueEntretien =
  | { etape: "choix" }
  | { etape: "date"; artisan: string }
  | { etape: "travaux"; artisan: string; rendezVous: string; diagnostic: boolean; signaler: boolean }
  | { etape: "resolu"; preuve: NaturePreuve }
  | { etape: "transmis" };

export function nomArtisan(nom: string) {
  if (typeof nom !== "string" || !nom.trim() || nom.trim().length > 100 || /[\r\n\0]/.test(nom)) {
    throw new Error("Indiquez le nom de votre artisan.");
  }
  return nom.trim();
}

// Date locale convenue, éventuellement déjà passée au moment de la saisie.
export function dateConvenue(date: string) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date)
    || !Number.isFinite(Date.parse(date + "Z"))
    || new Date(date + "Z").toISOString().slice(0,16) !== date) {
    throw new Error("Vérifiez la date et l’heure convenues.");
  }
  return date;
}

// Le serveur contrôle d'abord le bail et l'identité. Même après rechargement,
// aucun détail de la commande personnelle ne doit parvenir au bailleur.
export function vueEntretien(dossier: Entretien | null, role: "locataire" | "bailleur",
  revision: boolean, transmis: boolean): VueEntretien | null {
  if (transmis) return { etape: "transmis" };
  if (dossier?.preuve) return { etape: "resolu", preuve: dossier.preuve };
  if (role !== "locataire") return null;
  if (!dossier) return { etape: "choix" };
  const { artisan, rendezVous, diagnostic } = dossier;
  if (!rendezVous) return { etape: "date", artisan };
  return { etape: "travaux", artisan, rendezVous, diagnostic, signaler: !revision && !diagnostic };
}

// Un doublon strict est sans effet. Une autre saisie ne remplace jamais
// un choix déjà confirmé. Seul le serveur compare la pièce reçue à l'original.
export function verifierEntretien(dossier: Entretien | null, action: GesteEntretien, revision: boolean) {
  if (action.geste === "choisir" && action.enMonNom === true) {
    const artisan = nomArtisan(action.artisan);
    if (!dossier) return { geste: "choisir", artisan } as const;
    if (artisan === dossier.artisan) return null;
  }
  if (action.geste === "dater" && dossier) {
    const rendezVous = dateConvenue(action.rendezVous);
    if (!dossier.rendezVous) return { geste: "dater", rendezVous } as const;
    if (rendezVous === dossier.rendezVous) return null;
  }
  if (action.geste === "diagnostic" && dossier?.rendezVous) {
    if (dossier.diagnostic) return null;
    if (!revision && !dossier.preuve) return { geste: "diagnostic" } as const;
  }
  if (action.geste === "clore" && action.partager === true && dossier?.rendezVous
    && action.fichier instanceof File && action.fichier.size > 0 && action.fichier.size <= 4_194_304) {
    return { geste: "clore", fichier: action.fichier } as const;
  }
  throw new Error("Vérifiez la dernière étape et votre saisie.");
}
