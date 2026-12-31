type Champ = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * Ce qu'il manque dans un champ, en français et avec son nom. Le message du navigateur suit la langue de l'appareil et ne
 * dit pas de quel champ il parle (« Please select an item in the list. », 31/12/2026).
 */
export function messageDuChamp(champ: Champ): string {
  const nom = (champ.labels?.[0]?.textContent ?? champ.getAttribute("aria-label") ?? "").replace(/\s+/g, " ").replace(/\s*\*.*$/, "").trim();
  if (!champ.validity.valueMissing) return nom ? `« ${nom} » : ${champ.validationMessage}` : champ.validationMessage;
  return nom ? `À compléter : « ${nom} ».` : "Complétez les champs obligatoires.";
}
