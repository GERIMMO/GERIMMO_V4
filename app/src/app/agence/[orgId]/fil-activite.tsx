import { deElide } from "@/lib/elision";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { eur } from "@/lib/ged";
import { nomComplet } from "@/lib/roles-personnes";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import { Card, CardContent } from "@/components/ui/card";
import { IndicateurLien } from "@/components/ui/indicateur-lien";

// « Ce qui vient de se passer » (maquette v3) : les derniers événements du
// portefeuille, tirés des tables métier elles-mêmes — un encaissement, un
// état des lieux signé, un rapport envoyé, un incident déclaré.

type Evenement = {
  cle: string;
  ts: string;
  titre: string;
  detail: string;
  initiales: string;
  href: string;
};

type PersonneCourte = { nom: string; prenom: string | null };
type BailEmbed = UnOuPlusieurs<{
  id: string;
  locataire: UnOuPlusieurs<PersonneCourte>;
  lot: UnOuPlusieurs<{ id: string; nom: string }>;
}>;

const initialesDe = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]!.toUpperCase())
    .join("") || "◇";

// Moins de 24 h : l'événement porte la pastille « Nouveau »
const estRecent = (ts: string) => Date.now() - new Date(ts).getTime() < 24 * 3600000;

function tempsRelatif(ts: string): string {
  const h = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 3600000));
  if (h < 1) return "à l’instant";
  if (h < 24) return `il y a ${h} h`;
  if (h < 48) return "hier";
  return `il y a ${Math.round(h / 24)} j`;
}

// La couleur de la pastille dit la nature du fait : vert pour l'argent
// encaissé, orange pour un incident qui attend, turquoise pour le reste (un
// état des lieux signé, un rapport envoyé). Lue sur la clé — pas de champ à ajouter.
function tonDe(cle: string): string {
  if (cle.startsWith("enc-")) return "ton-ok";
  if (cle.startsWith("inc-")) return "ton-attention";
  return "ton-info";
}

export async function FilActivite({
  supabase,
  orgId,
  portefeuille = null,
  agentId = null,
}: {
  supabase: SupabaseClient;
  orgId: string;
  // « Mon portefeuille » (RM-18.1.3) : lots suivis par l'agent — null : tout
  portefeuille?: Set<string> | null;
  // Le compte de l'agent, pour rattacher les rapports de ses mandats
  agentId?: string | null;
}) {
  const dansPortefeuille = (lotId: string | null | undefined) =>
    !portefeuille || (lotId != null && portefeuille.has(lotId));
  const [{ data: encaissements }, { data: edls }, { data: rapports }, { data: incidents }] =
    await Promise.all([
      supabase
        .from("encaissements")
        .select(
          "id, montant, mode, created_at, bail:baux!encaissements_bail_id_fkey(id, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom))"
        )
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(4),
      supabase
        .from("etats_des_lieux")
        .select(
          "id, type, signe_le, bail:baux!edl_bail_meme_org_fk(id, locataire:persons!baux_locataire_meme_org_fk(nom, prenom), lot:lots!baux_lot_meme_org_fk(id, nom))"
        )
        .eq("organization_id", orgId)
        .not("signe_le", "is", null)
        .order("signe_le", { ascending: false })
        .limit(3),
      supabase
        .from("rapports_gestion")
        .select("id, mois, envoye_le, net, mandat:mandats(agent_account_id, person:persons(nom, prenom))")
        .eq("organization_id", orgId)
        .not("envoye_le", "is", null)
        .order("envoye_le", { ascending: false })
        .limit(3),
      supabase
        .from("incidents")
        .select("id, numero, categorie, description, created_at, lot:lots!incidents_lot_meme_org_fk(id, nom)")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(3),
    ]);

  const evenements: Evenement[] = [];

  for (const e of (encaissements ?? []) as {
    id: string;
    montant: number;
    mode: string | null;
    created_at: string;
    bail: BailEmbed;
  }[]) {
    const bail = premier(e.bail);
    const loc = bail ? premier(bail.locataire) : null;
    const lot = bail ? premier(bail.lot) : null;
    if (!dansPortefeuille(lot?.id)) continue;
    const nom = loc ? nomComplet(loc) : "Un locataire";
    evenements.push({
      cle: `enc-${e.id}`,
      ts: e.created_at,
      titre: e.mode === "caf" ? `Aide CAF ou MSA reçue · ${eur(Number(e.montant))}` : `${nom} a réglé ${eur(Number(e.montant))}`,
      detail: `${lot?.nom ?? "Lot"} · encaissement imputé, quittance au solde`,
      initiales: initialesDe(nom),
      href: bail ? `/agence/${orgId}/baux/${bail.id}` : `/agence/${orgId}/comptabilite`,
    });
  }

  for (const e of (edls ?? []) as {
    id: string;
    type: string;
    signe_le: string;
    bail: BailEmbed;
  }[]) {
    const bail = premier(e.bail);
    const loc = bail ? premier(bail.locataire) : null;
    const lot = bail ? premier(bail.lot) : null;
    if (!dansPortefeuille(lot?.id)) continue;
    const nom = loc ? nomComplet(loc) : "—";
    evenements.push({
      cle: `edl-${e.id}`,
      ts: e.signe_le,
      titre: `État des lieux ${e.type === "sortie" ? "de sortie" : "d'entrée"} signé — ${nom}`,
      detail:
        e.type === "sortie"
          ? `${lot?.nom ?? "Lot"} · le décompte de restitution peut se préparer`
          : `${lot?.nom ?? "Lot"} · grille figée, annexée au bail`,
      initiales: initialesDe(nom),
      href: bail ? `/agence/${orgId}/baux/${bail.id}/edl/${e.id}` : `/agence/${orgId}/parc`,
    });
  }

  for (const r of (rapports ?? []) as {
    id: string;
    mois: string;
    envoye_le: string;
    net: number | null;
    mandat: UnOuPlusieurs<{ agent_account_id: string | null; person: UnOuPlusieurs<PersonneCourte> }>;
  }[]) {
    const mandat = premier(r.mandat);
    // Portefeuille : les rapports d'un mandat confié à un autre agent sortent
    // du fil ; un mandat sans titulaire reste l'affaire de tous.
    if (portefeuille && mandat?.agent_account_id && mandat.agent_account_id !== agentId) continue;
    const mandant = mandat ? premier(mandat.person) : null;
    const nom = mandant ? nomComplet(mandant) : "un mandant";
    const mois = new Date(r.mois).toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    evenements.push({
      cle: `rap-${r.id}`,
      ts: r.envoye_le,
      titre: `Rapport de gestion ${deElide(mois)} validé pour ${nom}`,
      detail:
        r.net != null ? `Versement de ${eur(Number(r.net))} à enregistrer` : "Versement à suivre",
      initiales: initialesDe(nom),
      href: `/agence/${orgId}/comptabilite`,
    });
  }

  for (const i of (incidents ?? []) as {
    id: string;
    numero: string;
    categorie: string;
    // Nullable depuis l'assouplissement RM-19.2.2 (la photo seule suffit au
    // locataire) : le type doit le dire, sinon le prochain lecteur écrira
    // description.trim() et le fil d'activité tombera sur la première
    // déclaration muette.
    description: string | null;
    created_at: string;
    lot: UnOuPlusieurs<{ id: string; nom: string }>;
  }[]) {
    const lot = premier(i.lot);
    if (!dansPortefeuille(lot?.id)) continue;
    // Une déclaration peut arriver sans description (RM-19.2.2 : la photo
    // suffit) — la catégorie prend alors le relais.
    const resume = i.description?.trim() || i.categorie;
    evenements.push({
      cle: `inc-${i.id}`,
      ts: i.created_at,
      titre: `Incident déclaré — ${resume.length > 60 ? `${resume.slice(0, 57)}…` : resume}`,
      detail: `${i.numero} · ${lot?.nom ?? "lot"}`,
      initiales: "⚠",
      href: `/agence/${orgId}/incidents/${i.id}`,
    });
  }

  const recents = evenements
    .sort((a, b) => (a.ts < b.ts ? 1 : -1))
    .slice(0, 5);
  if (recents.length === 0) return null;
  // « Nouveau » ne s'écrit que s'il DISTINGUE (24/09) : posé sur chaque rang,
  // il ne disait rien que « il y a 3 h » ne dise déjà — et en rouge, il
  // alarmait jusque sur un loyer reçu. Ton encre, jamais le ton critique.
  const nbRecents = recents.filter((e) => estRecent(e.ts)).length;
  const nouveauDistingue = nbRecents > 0 && nbRecents < recents.length;

  return (
    <Card>
      <CardContent>
        <div className="entete-carte">
          {/* Un seul gabarit de titre de carte sur l'accueil (24/09) */}
          <h2 className="text-[length:var(--pas-sous-titre)]">Ce qui vient de se passer</h2>
          <span className="mono-discret en-direct">En direct</span>
        </div>
        <div className="divide-y divide-border">
          {recents.map((e) => (
            <Link key={e.cle} href={e.href} className="rang !border-l-0 !px-0">
              <span className={`avatar shrink-0 ${tonDe(e.cle)}`}>{e.initiales}</span>
              {/* Deux lignes à toutes les largeurs (24/09) : sur bureau, la
                  coupe à une ligne amputait le titre que le téléphone
                  affichait en entier. */}
              <span className="min-w-0 flex-1">
                <b className="line-clamp-2 text-[length:var(--pas-appui)] font-medium">{e.titre}</b>
                <span className="line-clamp-2 text-xs text-muted-foreground sm:line-clamp-1">{e.detail}</span>
              </span>
              {nouveauDistingue && estRecent(e.ts) && (
                <>
                  <span className="puce puce-encre shrink-0 max-sm:hidden">Nouveau</span>
                  <span className="size-2 shrink-0 rounded-full bg-[var(--encre)] sm:hidden">
                    <span className="sr-only">Nouveau</span>
                  </span>
                </>
              )}
              {/* Horodatage sous le titre en étroit (le .rang wrappe ≤ 640 px) ;
                  46 px = avatar 34 px + écart 12 px, pour l'aligner sur le texte */}
              <time
                dateTime={e.ts}
                className="mono-discret shrink-0 whitespace-nowrap max-sm:order-last max-sm:basis-full max-sm:pl-[46px]"
              >
                {tempsRelatif(e.ts).toUpperCase()}
              </time>
              <IndicateurLien />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
