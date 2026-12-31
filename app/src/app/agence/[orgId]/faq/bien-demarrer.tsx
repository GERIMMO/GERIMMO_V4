import Link from "next/link";
import { Check } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LIBELLES_PROPRIETAIRE, lien, ORDRE_ETAPES, type Etape } from "@/components/parcours-demarrage";
import styles from "./aide.module.css";

/**
 * « Bien démarrer » (maquette du 30/12/2026) : les mêmes étapes que sur le tableau de bord, avec leur état. Tout est fait,
 * ou la lecture a échoué : la carte se tait, comme sur le tableau de bord.
 */
export async function BienDemarrer({ supabase, orgId, base }: { supabase: SupabaseClient; orgId: string; base: string }) {
  const { data, error } = await supabase.rpc("parcours_demarrage", { p_org: orgId });
  const etapes = ((data ?? []) as Etape[]).toSorted((a, b) => (ORDRE_ETAPES.get(a.etape) ?? ORDRE_ETAPES.size) - (ORDRE_ETAPES.get(b.etape) ?? ORDRE_ETAPES.size));
  const faites = etapes.filter(e => e.faite).length;
  if (error || etapes.length === 0 || faites === etapes.length) return null;
  return <section className={styles.demarrage} aria-labelledby="demarrage-titre">
    <h2 id="demarrage-titre">Bien démarrer</h2>
    <p>{faites} étape{faites > 1 ? "s" : ""} sur {etapes.length}, jusqu’au premier loyer reçu.</p>
    <ol>{etapes.map(e => <li key={e.etape}><Link href={lien(base, e)} data-faite={e.faite}>
      <span aria-hidden="true">{e.faite && <Check size={14} />}</span><strong>{LIBELLES_PROPRIETAIRE[e.etape]?.titre ?? e.etape}</strong><small>{e.faite ? "Fait" : "À faire"}</small>
    </Link></li>)}</ol>
  </section>;
}
