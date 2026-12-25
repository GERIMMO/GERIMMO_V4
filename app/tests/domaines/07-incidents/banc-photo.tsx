import { createRoot } from "react-dom/client";
import { BotIncident, type PhotoBot } from "@/domaines/07-incidents/bot";

// Les deux modes utilisent le même dessin. Seul le mode annoncé doit
// déterminer les messages, jamais le nom du logement ou le type d’image.
declare function situation(): Promise<{ temporaire: boolean; avecPhoto: boolean }>;
declare function confirmer(cle: string): Promise<void>;

void situation().then(({ temporaire, avecPhoto }) => {
  const contexte = {
    organisationId: crypto.randomUUID(), lotId: crypto.randomUUID(),
    bailId: crypto.randomUUID(), cle: crypto.randomUUID(),
  };
  const photo = (cle: string): PhotoBot => ({
    cle, photoId: crypto.randomUUID(),
    apercu: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12'/%3E",
  });
  createRoot(document.querySelector("main")!).render(
    <BotIncident contexte={contexte} nom="le studio" reprise={avecPhoto ? photo(contexte.cle) : null}
      essaiTemporaire={temporaire || undefined}
      deposerAction={async (image, cle) => {
        if (image.type !== "image/png") throw new Error("Image refusée sur le banc");
        return { ...photo(cle), apercu: URL.createObjectURL(image) };
      }}
      declarerAction={saisie => confirmer(saisie.cle)} />
  );
});
