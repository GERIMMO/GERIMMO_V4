import { notFound } from "next/navigation";
import { verifierAccesEspace } from "@/lib/espace";
import { LANCEMENT_GRATUIT } from "@/lib/lancement";
import { baseEspace, racineEspace } from "@/lib/racine-espace";
import { PageAbonnement2026 } from "./abonnement-2026";
import { PageAbonnementHistorique } from "./abonnement-historique";
import { PageAbonnementLancement } from "./abonnement-lancement";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Mon abonnement — ${MARQUE.nom}` };

// Seconde relecture adverse du 23/10 (A02) : les actions serveur de cette page (hausse, périodicité, résiliation)
// héritent de cette durée maximale. Le bail du verrou des gestes de facturation la dépasse
// (DUREE_VERROU_FACTURATION_SECONDES, lib/verrou-facturation.ts) : une action coupée par l'hébergeur ne survit pas à
// son verrou. Valeur littérale : Next la lit sans exécuter le fichier (tests/verrou-facturation.test.ts la relit).
export const maxDuration = 300;

// Deux grilles coexistent le temps de la migration (28/09/2026) : l'écran suit
// celle de l'organisation. Les organisations créées depuis le 28/09 relèvent
// de la nouvelle ; les autres gardent la leur tant que la procédure de
// migration ne les a pas basculées.
//
// Mission Thira, phase 5 (07/12/2026) : pendant la période de lancement gratuite, un espace SANS abonnement en cours
// voit le texte du lancement, sans prix ni bouton de paiement (lib/lancement.ts). Un espace abonné garde l'écran
// complet. Abonnement illisible : l'écran complet, qui sait le dire sans rien affirmer.
export default async function PageAbonnement(props: PageProps<"/agence/[orgId]/abonnement">) {
  const { orgId } = await props.params;
  const { supabase, role, estProprietaire } = await verifierAccesEspace(orgId);
  if (LANCEMENT_GRATUIT) {
    if (!["admin_agence", "proprietaire_direct"].includes(role)) notFound();
    const { data: paiementBrut, error } = await supabase.rpc("mon_abonnement", { p_org: orgId });
    const paiement = ((paiementBrut ?? []) as { souscrit?: unknown }[])[0];
    if (!error && paiement && paiement.souscrit === false) {
      const base = baseEspace(orgId, estProprietaire);
      const ecran = encodeURIComponent(`${racineEspace(estProprietaire)}/[dossier]/abonnement`);
      return <PageAbonnementLancement assistance={`/assistance?ecran=${ecran}&action=lien&retour=${encodeURIComponent(`${base}/abonnement`)}`} />;
    }
  }
  const { data } = await supabase.from("organizations").select("grille_tarifaire").eq("id", orgId).maybeSingle();
  return (data as { grille_tarifaire?: string } | null)?.grille_tarifaire === "historique" ? (
    <PageAbonnementHistorique {...props} />
  ) : (
    <PageAbonnement2026 {...props} />
  );
}
