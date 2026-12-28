import { lireCopieFichiers, modifierCopieFichiers } from "@/lib/brouillon-fichiers";
import type { OuvertureVisite, SaisieVisite } from "./visite";

// Seule une ouverture autorisée fournit la clé éphémère au navigateur.
// Les données du brouillon restent dans le stockage privé des copies de
// l'application, avec sa purge par compte, à la déconnexion et à expiration.
export async function reprendreCopie({ cle, cleCopie, saisie }: OuvertureVisite) {
  const materiel = Uint8Array.from(atob(cleCopie), c => c.charCodeAt(0));
  const secret = await crypto.subtle.importKey("raw", materiel, "AES-GCM", false, ["encrypt", "decrypt"]);
  const parametres = { name: "AES-GCM", additionalData: new TextEncoder().encode(cle) };
  const copie = await lireCopieFichiers(cle);
  let attendue = copie?.revision ?? null;
  let locale: SaisieVisite | null = null;
  if (copie) {
    const { iv, contenu } = copie.donnees as { iv: Uint8Array<ArrayBuffer>; contenu: ArrayBuffer };
    const clair = await crypto.subtle.decrypt({ ...parametres, iv }, secret, contenu);
    const ancienne: SaisieVisite = JSON.parse(new TextDecoder().decode(clair));
    if (ancienne.visiteId !== saisie.visiteId) throw new Error("Visite différente.");
    if (ancienne.revision === saisie.revision) {
      // La réponse s'est perdue après la sauvegarde. La version serveur prévaut.
      await modifierCopieFichiers(cle, attendue, null);
      attendue = null;
    } else {
      if (ancienne.precedente !== saisie.revision) throw new Error("Versions à rapprocher.");
      locale = ancienne;
    }
  }

  // Les frappes rapprochées ne doivent pas inverser l'ordre des écritures.
  let chaine = Promise.resolve();
  function conserver(valeur: SaisieVisite | null) {
    chaine = chaine.catch(() => {}).then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const donnees = valeur && {
        iv, contenu: await crypto.subtle.encrypt({ ...parametres, iv }, secret,
          new TextEncoder().encode(JSON.stringify(valeur))),
      };
      const suivante = await modifierCopieFichiers(cle, attendue, donnees);
      attendue = suivante?.revision ?? null;
    });
    return chaine;
  }
  return { locale, conserver };
}

// Le canevas réencode la photo, sans son nom, ses métadonnées ni sa position.
export async function photoVisite(fichier: File) {
  if (!["image/jpeg", "image/png"].includes(fichier.type) || fichier.size > 20 * 1024 * 1024) {
    throw new Error("Format refusé.");
  }
  const image = await createImageBitmap(fichier);
  try {
    const echelle = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * echelle));
    canvas.height = Math.max(1, Math.round(image.height * echelle));
    const pinceau = canvas.getContext("2d");
    if (!pinceau) throw new Error("Image illisible.");
    pinceau.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally { image.close(); }
}
