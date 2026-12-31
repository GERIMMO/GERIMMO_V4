import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Building2, CalendarDays, ChevronRight, KeyRound, MessageCircle, Wrench } from "lucide-react";
import type { LigneQuittancement } from "@/app/agence/[orgId]/comptabilite/quittancement-mois";
import { chargerEcheancesAgenda } from "@/lib/echeances-agenda-lecture";
import { ETATS_INCIDENT, titreIncidentProprietaire } from "@/lib/incidents";
import { eurCourt } from "@/lib/montant-court";
import { avecDetenteur, filtreIncidents, type PerimetreChoisi } from "@/lib/perimetre-detenteur";
import type { LotPilotage } from "@/lib/pilotage-proprietaire";
import { lireBiensAccueil, lireFinancesAnnee, prochainesEcheances, resumerImmeubles } from "@/lib/tableau-bord-proprietaire";
import { CeQuiReste } from "./ce-qui-reste";
import styles from "./tableau-bord.module.css";

/** `choisi` : le détenteur choisi en haut de la page. Chaque carte ne montre que ce qui lui revient, et ses liens le gardent. */
type Contexte = { supabase: SupabaseClient; orgId: string; base: string; aujourdHui: string; choisi?: PerimetreChoisi | null };

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourCourt = (jour: string) => new Date(`${jour}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });

function Titre({ icone: Icone, id, children, href, lien }: { icone: typeof Wrench; id: string; children: string; href?: string; lien?: string }) {
  return <header className={styles.entete}>
    <h2 id={id}><Icone size={24} aria-hidden="true" />{children}</h2>
    {href && <Link href={href} className={styles.suite}><ChevronRight size={22} aria-hidden="true" /><span className="sr-only">{lien}</span></Link>}
  </header>;
}
const Illisible = ({ quoi }: { quoi: string }) => <p className="err" role="alert">Impossible de lire {quoi}. Rechargez la page dans un instant.</p>;

/** « En poche ce mois » : ce que le livre a reçu moins ce qu'il a payé. */
export async function NetDuMois({ supabase, orgId, aujourdHui, choisi }: Omit<Contexte, "base">) {
  const finances = await lireFinancesAnnee(supabase, orgId, aujourdHui, choisi?.id ?? null);
  if (!finances) return <><b>Indisponible</b><small>dépenses du mois illisibles</small></>;
  return <><b>{eurCourt(Math.round((finances.mois.recettes - finances.mois.depenses) * 100) / 100)}</b><small>en poche ce mois, dépenses payées</small></>;
}

export async function CarteReste({ supabase, orgId, aujourdHui, aEncaisser, choisi }: Omit<Contexte, "base"> & { aEncaisser: number }) {
  const finances = await lireFinancesAnnee(supabase, orgId, aujourdHui, choisi?.id ?? null);
  if (!finances) return <section className={styles.carte}><Illisible quoi="vos encaissements et vos dépenses" /></section>;
  const mois = new Date(`${aujourdHui}T12:00:00Z`).toLocaleDateString("fr-FR", { month: "long", timeZone: "Europe/Paris" });
  return <CeQuiReste finances={finances} nomMois={majuscule(mois)} annee={aujourdHui.slice(0, 4)} aEncaisser={aEncaisser} />;
}

export async function CarteIncidents({ supabase, orgId, base, lots, choisi }: Omit<Contexte, "aujourdHui"> & { lots: LotPilotage[] }) {
  const ouverts = supabase.from("incidents").select("id,titre,categorie,description,urgence,etat,lot_id").eq("organization_id", orgId).neq("etat", "clos");
  const [{ data, error }, biens] = await Promise.all([
    (choisi ? ouverts.or(filtreIncidents(choisi)) : ouverts)
      .order("urgence", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    lireBiensAccueil(supabase, orgId),
  ]);
  const parLot = new Map(lots.map(l => [l.id, l]));
  const noms = new Map((biens ?? []).map(b => [b.id, b.nom]));
  return <section className={styles.carte} aria-labelledby="incidents-titre">
    <Titre icone={Wrench} id="incidents-titre" href={avecDetenteur(`${base}/incidents`, choisi)} lien="Voir tous les incidents">Incidents en cours</Titre>
    {error ? <Illisible quoi="vos incidents" /> : !data?.length ? <p className={styles.vide}>Aucun incident en cours.</p>
      : <ul className={styles.liste}>{data.map(i => {
        const lot = parLot.get(i.lot_id);
        const lieu = lot ? [lot.nom, noms.get(lot.bien_id)].filter((n, k, t) => n && t.indexOf(n) === k).join(", ") : null;
        const aQualifier = i.etat === "declare" || i.etat === "rouvert";
        return <li key={i.id} className={styles.ligne}>
          <div><b>{titreIncidentProprietaire(i)}</b>{lieu && <small>{lieu}</small>}
            <small className={styles.etat} data-ton={aQualifier ? i.urgence === "urgente" ? "urgent" : "attente" : i.etat === "en_cours" ? "bon" : "suite"}>{i.urgence === "urgente" ? "Urgent, " + (ETATS_INCIDENT[i.etat] ?? "").toLowerCase() : ETATS_INCIDENT[i.etat] ?? "État à vérifier"}</small></div>
          <Link href={avecDetenteur(`${base}/incidents?sel=${i.id}`, choisi)} className={styles.bouton}>{aQualifier ? "Traiter" : "Suivre"}<span className="sr-only"> : {titreIncidentProprietaire(i)}</span></Link>
        </li>;
      })}</ul>}
  </section>;
}

export async function CarteImmeubles({ supabase, orgId, base, lots, occupes, echeances, mois, choisi }: Omit<Contexte, "aujourdHui"> & {
  lots: LotPilotage[]; occupes: string[]; echeances: LigneQuittancement[] | null; mois: string;
}) {
  const biens = await lireBiensAccueil(supabase, orgId);
  if (!biens) return <section className={styles.carte}><Illisible quoi="vos immeubles" /></section>;
  const lignes = resumerImmeubles(biens.filter(b => !choisi || choisi.biens.has(b.id)), lots, new Set(occupes), echeances);
  const visibles = lignes.slice(0, 8);
  const somme = (c: "lots" | "loues" | "encaisse" | "reste") => lignes.reduce((s, l) => s + Math.round((l[c] ?? 0) * 100), 0) / 100;
  const montant = (n: number | null) => n === null ? "—" : eurCourt(n);
  return <section className={styles.carte} aria-labelledby="immeubles-titre">
    <Titre icone={Building2} id="immeubles-titre" href={avecDetenteur(`${base}/parc`, choisi)} lien="Voir tous mes biens">Mes biens</Titre>
    <table className={styles.immeubles}>
      <thead><tr><th scope="col">Bien</th><th scope="col">Lots loués</th><th scope="col">Encaissé en {mois}</th><th scope="col">Reste</th></tr></thead>
      <tbody>{visibles.map(l => <tr key={l.id}>
        <th scope="row"><Link href={avecDetenteur(`${base}/parc?sel=bien:${l.id}`, choisi)}>{l.nom}</Link>{l.city && <small>{l.city}</small>}</th>
        <td><span className={styles.occupation}><span>{l.loues} / {l.lots}</span><i aria-hidden="true"><i style={{ width: `${l.lots ? Math.round((l.loues / l.lots) * 100) : 0}%` }} /></i></span></td>
        <td>{montant(l.encaisse)}</td>
        <td data-ton={l.reste ? "attente" : undefined}>{montant(l.reste)}</td>
      </tr>)}</tbody>
      {lignes.length > 1 && <tfoot><tr><th scope="row">Tous les biens</th><td>{somme("loues")} / {somme("lots")}</td><td>{echeances ? eurCourt(somme("encaisse")) : "—"}</td><td>{echeances ? eurCourt(somme("reste")) : "—"}</td></tr></tfoot>}
    </table>
    {lignes.length > visibles.length && <Link href={avecDetenteur(`${base}/parc`, choisi)} className={styles.lienPied}>{lignes.length - visibles.length === 1 ? "Voir l’autre bien" : `Voir les ${lignes.length - visibles.length} autres biens`}</Link>}
  </section>;
}

export async function CarteLotsLibres({ supabase, orgId, base, libres, choisi }: Omit<Contexte, "aujourdHui"> & { libres: LotPilotage[] }) {
  const noms = new Map((await lireBiensAccueil(supabase, orgId) ?? []).map(b => [b.id, b.nom]));
  return <section className={styles.carte} aria-labelledby="libres-titre">
    <Titre icone={KeyRound} id="libres-titre" href={avecDetenteur(`${base}/parc`, choisi)} lien="Voir tous mes lots">Lots libres</Titre>
    {libres.length === 0 ? <p className={styles.vide}>Aucun lot à louer.</p>
      : <ul className={styles.liste}>{libres.slice(0, 3).map(l => <li key={l.id} className={styles.ligne}>
        <div><b>{l.nom}</b>{noms.get(l.bien_id) !== l.nom && <small>{noms.get(l.bien_id)}</small>}</div>
        <Link href={`${base}/parc/${l.bien_id}/lots/${l.id}`} className={styles.bouton}>Louer<span className="sr-only"> {l.nom}</span></Link>
      </li>)}</ul>}
    {libres.length > 3 && <Link href={avecDetenteur(`${base}/parc`, choisi)} className={styles.lienPied}>Voir les {libres.length - 3} autres</Link>}
  </section>;
}

export async function CarteMessages({ supabase, orgId, base, choisi }: Omit<Contexte, "aujourdHui">) {
  // La même lecture que l'écran Messages : le périmètre du gérant est appliqué par la base.
  const { data: fils, error } = await supabase.rpc("fils_messages_gerant", { p_org: orgId });
  const nonLus = ((fils ?? []) as { person_id: string; nom: string; prenom: string | null; dernier: string; non_lus: number }[]).filter(f => f.non_lus > 0 && (!choisi || choisi.personnes.has(f.person_id)));
  return <section className={styles.carte} aria-labelledby="messages-titre">
    <Titre icone={MessageCircle} id="messages-titre" href={avecDetenteur(`${base}/messages`, choisi)} lien="Voir tous mes messages">Messages non lus</Titre>
    {error ? <Illisible quoi="vos messages" /> : !nonLus.length ? <p className={styles.vide}>Tout est lu.</p>
      : <ul className={styles.liste}>{nonLus.slice(0, 3).map(f => <li key={f.person_id} className={styles.ligne}>
        <Link href={avecDetenteur(`${base}/messages?personne=${f.person_id}`, choisi)} className={styles.message}><b>« {f.dernier.length > 80 ? `${f.dernier.slice(0, 77).trimEnd()}…` : f.dernier} »</b>
          <small>{[f.prenom, f.nom].filter(Boolean).join(" ")}{f.non_lus > 1 && `, ${f.non_lus} messages`}</small></Link>
      </li>)}</ul>}
  </section>;
}

export async function CarteEcheances({ supabase, orgId, base, aujourdHui, choisi }: Contexte) {
  const [a, m] = aujourdHui.split("-").map(Number);
  const suivant = new Date(Date.UTC(a, m + 1, 1)).toISOString().slice(0, 10);
  const { liste, erreur } = await chargerEcheancesAgenda(supabase, orgId, { premier: aujourdHui, suivant }, base, aujourdHui, choisi?.lots ?? null);
  const prochaines = prochainesEcheances(liste, aujourdHui, base);
  return <section className={styles.carte} aria-labelledby="echeances-titre">
    <Titre icone={CalendarDays} id="echeances-titre" href={avecDetenteur(`${base}/agenda`, choisi)} lien="Ouvrir mon agenda">Prochaines échéances</Titre>
    {erreur ? <Illisible quoi="vos échéances" /> : !prochaines.length ? <p className={styles.vide}>Aucune date à venir d’ici la fin du mois prochain.</p>
      : <ol className={styles.echeances}>{prochaines.map(e => <li key={e.cle} data-ton={e.aFaire ? "urgent" : undefined}>
        <Link href={e.href}><time dateTime={e.jour}>{jourCourt(e.jour)}</time><b>{e.titre}</b><small>{e.detail}</small></Link>
      </li>)}</ol>}
  </section>;
}
