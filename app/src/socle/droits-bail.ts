import "server-only";
import type { PoolClient } from "pg";
import { createClient } from "@/lib/supabase/server";
import { autoriseBail } from "@/domaines/01-location/acces";

export async function compteConnecte() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Accès refusé.");
  return user.id;
}

// L'identité vient de la session vérifiée. Le serveur verrouille le bail et
// les justificatifs du droit jusqu'à la fin de la transaction.
export async function verifierBail(
  db: PoolClient, compteId: string, c: { organisationId: string; bailId: string; datePaiement?: string },
) {
  const { rows: [droit] } = await db.query(
    `select m.account_id, m.organization_id, m.role, m.status, b.id as bail_id,
            public.aujourdhui_paris() >= coalesce($4::date,public.aujourdhui_paris()) as date_valide
     from public.accounts a
     join public.memberships m on m.account_id = a.id
     join public.organizations o on o.id = m.organization_id
     join public.baux b on b.organization_id = o.id
     join public.detentions d on d.organization_id = o.id and d.lot_id = b.lot_id
     join public.persons p on p.organization_id = o.id and p.id = d.person_id
     where a.id = $1 and a.efface_le is null and o.id = $2 and b.id = $3
       and o.type = 'proprietaire_direct' and public.org_ecriture_ouverte(o.id)
       and m.role = 'proprietaire_direct' and m.status = 'active'
       and b.etat in ('actif','preavis','termine')
       and p.account_id = a.id and p.archived_at is null
       and d.date_debut <= public.aujourdhui_paris()
       and (d.date_fin is null or d.date_fin >= public.aujourdhui_paris())
     for update of b for share of a, m, o, d, p`,
    [compteId, c.organisationId, c.bailId, c.datePaiement],
  );
  if (!droit) throw new Error("Accès refusé.");
  const identite = { compteId: droit.account_id, organisationId: droit.organization_id, role: droit.role };
  const contexte = {
    compteId,
    adhesion: { ...identite, statut: droit.status },
    lien: { ...identite, bailId: droit.bail_id },
  };
  if (!autoriseBail(contexte, c, "enregistrerPaiement")) throw new Error("Accès refusé.");
  if (!droit.date_valide) throw new RangeError("Le paiement ne peut pas être futur.");
  return contexte;
}
