import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerActionsDuJour } from "@/lib/actions-du-jour";
import { aujourdhuiParis } from "@/lib/ged";
import { RACINE_PROPRIETAIRE } from "@/lib/racine-espace";
import { alerteDansPerimetre, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import { enrichirRappelsLoyers, lireRappelsLoyers } from "@/lib/rappels-loyers";
import { preparerVerificationsProprietaire } from "@/lib/verifications-proprietaire";

/** Accueil, navigation et À faire partagent les mêmes lectures mémorisées et le même dédoublonnage. */
export async function chargerVerificationsProprietaire(
  supabase: SupabaseClient,
  orgId: string,
  options: { userId: string; portefeuille: Set<string> | null; avecPaliers?: boolean; perimetre?: PerimetreChoisi | null },
) {
  const aujourdHui = aujourdhuiParis();
  // Un détenteur choisi : ses lots bornent les actions des baux, ses baux les loyers, et chaque alerte suit son lien.
  const { userId, perimetre = null } = options, portefeuille = perimetre ? perimetre.lots : options.portefeuille;
  const [lecturePlan, lectureLoyers] = await Promise.all([
    chargerActionsDuJour(supabase, orgId, { userId, portefeuille, racine: RACINE_PROPRIETAIRE }),
    lireRappelsLoyers(supabase, orgId),
  ]);
  const { plan } = lecturePlan;
  const verifications = preparerVerificationsProprietaire({
    actions: [...plan.surLesBaux, ...plan.enRetard, ...plan.aVenir]
      .filter(a => a.source !== "alerte" || alerteDansPerimetre(a.alerte.details, perimetre)),
    lignesLoyers: perimetre ? lectureLoyers.lignes.filter(l => perimetre.baux.has(l.bail_id)) : lectureLoyers.lignes,
    aujourdHui,
    loyersIndisponibles: Boolean(lectureLoyers.error),
  });
  if (options.avecPaliers) verifications.rappels.dus = await enrichirRappelsLoyers(supabase, orgId, verifications.rappels.dus, aujourdHui);
  return { ...lecturePlan, lectureLoyers, verifications, aujourdHui };
}
