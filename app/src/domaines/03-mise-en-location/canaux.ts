import "server-only";
import { estUuid } from "@/lib/identifiants";
import { exporterAnnonce, type LectureExport } from "./export";
import type { Fiche } from "./fiche";

type Version = Pick<Fiche, "organisationId" | "lotId" | "evenementVacanceId" | "revision"> & { version: number };
export type Canal = {
  organisationId: string;
  destinationId: string;
  active: boolean;
  contratActif: boolean;
  sansDepenseNouvelle: boolean;
  deduplication: boolean;
  mentionsCompatibles: boolean;
};

type Intention = {
  destinationId: string;
  operation: "publier";
  version: number;
  cle: string;
};
type Issue =
  | { etat:"confirmee"; referenceDistante:string }
  | { etat:"a_reprendre"; erreur:"confirmation_absente" };

export type Suivi = Intention & Issue;
type EtatCanal = Suivi | { destinationId:string; etat:"export" | "incompatible" };

function preparer(version: Version, destinationId: string): Intention {
  const { organisationId, lotId, evenementVacanceId, revision } = version;
  const cle = ["03", organisationId, lotId, evenementVacanceId, revision, destinationId, "publier", version.version].join(":");
  return { destinationId, operation:"publier", version:version.version, cle };
}

// Simulation sur une version immuable. Le socle fournira les états relus sous
// verrou et réservera les intentions. Aucun appel réseau ni événement ici.
export async function simulerCanaux(
  offre: Version,
  origine: string,
  relire: () => Promise<(LectureExport & { version: number; canaux: readonly Canal[] }) | null>,
  precedents: readonly Suivi[],
  partenaireFictif: (intention: Readonly<Intention>, texte: string) => Promise<string>,
) {
  const lecture = await relire();
  const canaux: EtatCanal[] = [];
  if (!lecture || !Number.isSafeInteger(offre.version) || offre.version < 1 || offre.version !== lecture.version) {
    return { blocages:["Actualisez l’annonce avant la diffusion."], canaux };
  }
  // Même garde que pour l'export manuel, y compris si l'annonce a expiré
  // entre la première tentative et la reprise.
  const sortie = await exporterAnnonce(offre, "copier", origine, async () => lecture);
  if (sortie.type !== "copier") {
    return { blocages:sortie.type === "refus" ? sortie.motifs : ["Annonce indisponible."], canaux };
  }

  // Tout vérifier avant la première intention, même si le canal erroné est le dernier.
  const destinations = new Set<string>();
  for (const canal of lecture.canaux) {
    if (canal.organisationId !== offre.organisationId || !estUuid(canal.destinationId)
        || canal.destinationId !== canal.destinationId.toLowerCase() || destinations.has(canal.destinationId)) throw new Error("Vérifiez les destinations de cette organisation.");
    destinations.add(canal.destinationId);
  }
  const historique = new Map<string,Suivi>();
  for (const ancien of precedents) {
    if (!estUuid(ancien.destinationId) || ancien.operation !== "publier" || ancien.version !== offre.version
        || ancien.cle !== preparer(offre, ancien.destinationId).cle || historique.has(ancien.destinationId)
        || (ancien.etat !== "confirmee" && ancien.etat !== "a_reprendre")
        || (ancien.etat === "confirmee" && !estUuid(ancien.referenceDistante))) {
      throw new Error("Vérifiez le suivi de cette version de l’annonce.");
    }
    historique.set(ancien.destinationId, ancien);
  }

  for (const canal of lecture.canaux) {
    const { destinationId } = canal;
    const precedent = historique.get(destinationId);
    if (precedent?.etat === "confirmee") {
      canaux.push({ ...preparer(offre,destinationId), etat:"confirmee", referenceDistante:precedent.referenceDistante });
    } else if (canal.mentionsCompatibles !== true) {
      canaux.push({ destinationId, etat:"incompatible" });
    } else if (canal.active !== true || canal.contratActif !== true || canal.deduplication !== true
        || canal.sansDepenseNouvelle !== true) {
      canaux.push({ destinationId, etat:"export" });
    } else {
      const intention = preparer(offre, destinationId);
      try {
        const referenceDistante = await partenaireFictif(intention, sortie.texte);
        if (!estUuid(referenceDistante)) throw new Error();
        canaux.push({ ...intention, etat:"confirmee", referenceDistante });
      } catch {
        // La réponse peut s'être perdue après acceptation. Garder la même
        // clé et uniquement un code neutre, jamais la réponse du partenaire.
        canaux.push({ ...intention, etat:"a_reprendre", erreur:"confirmation_absente" });
      }
    }
  }
  return { blocages:[], canaux };
}
