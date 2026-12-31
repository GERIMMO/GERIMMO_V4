import Link from "next/link";
import { FileText, MessageCircle, Phone, Printer } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import commun from "@/components/liste-fiche.module.css";
import { etatAssuranceLocataire } from "@/lib/assurance-locataire";
import { ETATS_EDL } from "@/lib/baux";
import { jourLu, type Ton } from "@/lib/fiche-immeuble";
import { MOIS, loyersDeLAnnee, phraseDesLoyers, type TermeDuMois } from "@/lib/loyers-annee";
import { eurCourt } from "@/lib/montant-court";
import { initiales, nomComplet } from "@/lib/roles-personnes";
import type { PersonneListe } from "./liste-personnes";
import styles from "./annuaire-personnes.module.css";

/** La fiche en bref à droite du tableau : joindre la personne, son bail, ses loyers de l'année et les pièces de son dossier. */
export async function ApercuPersonne({ supabase, orgId, base, personne, bail, annee }: {
  supabase: SupabaseClient; orgId: string; base: string; personne: PersonneListe; annee: number;
  bail: { id: string; debut: string | null; fin: string | null; reconduit: boolean; loyer: number | null } | null;
}) {
  const [dossier, termes, garants, edl] = await Promise.all([
    supabase.rpc("dossier_personne", { p_person: personne.id }),
    bail ? supabase.rpc("etat_loyers_bail", { p_bail: bail.id }) : null,
    bail ? supabase.from("bail_personnes").select("id, date_depart, personne:persons!bail_personnes_person_meme_org_fk(nom, prenom)").eq("organization_id", orgId).eq("bail_id", bail.id).eq("role", "garant").order("id") : null,
    bail ? supabase.from("etats_des_lieux").select("id, etat").eq("organization_id", orgId).eq("bail_id", bail.id).eq("type", "entree").order("created_at", { ascending: false }).limit(1) : null,
  ]);
  const nom = nomComplet(personne), telephone = personne.telephone?.replace(/[^\d+]/g, "");
  const cases = termes && !termes.error ? loyersDeLAnnee((termes.data ?? []) as TermeDuMois[], annee) : null;
  const phrase = cases ? phraseDesLoyers(cases) : null;
  const pieces = dossier.error ? null : (dossier.data ?? []) as { type: string; expire_le: string | null; verifie_le: string | null; depose_le: string }[];
  const dernier = (type: string) => [...(pieces ?? [])].filter(p => p.type === type).sort((a, b) => b.depose_le.localeCompare(a.depose_le))[0];
  const nomsGarants = garants && !garants.error ? (garants.data ?? []).filter(g => !g.date_depart).map(g => nomComplet((Array.isArray(g.personne) ? g.personne[0] : g.personne) as { nom: string; prenom: string | null })) : null;
  const entree = edl && !edl.error ? edl.data?.[0] : null;
  const lignes: [string, string, Ton?][] = [["Téléphone", personne.telephone || "Non renseigné"], ["E-mail", personne.email || "Non renseigné"]];
  if (bail) lignes.push(
    ["Loyer", bail.loyer === null ? "Non lu" : `${eurCourt(bail.loyer)} par mois`],
    ["Bail", !bail.debut ? "Dates non renseignées" : bail.fin && !bail.reconduit ? `${jourLu(bail.debut)} au ${jourLu(bail.fin)}` : `Depuis le ${jourLu(bail.debut)}`],
    ...(bail.fin && bail.reconduit ? [["Terme du bail", `${jourLu(bail.fin)}, reconduit sauf congé`] as [string, string]] : []),
    ["Garant", nomsGarants === null ? "Non lu" : nomsGarants.join(", ") || "Aucun enregistré"],
  );
  return <section className={commun.carte} aria-labelledby="apercu-personne-titre">
    <header className={`${commun.enteteFiche} ${styles.tete}`}>
      <span aria-hidden="true">{initiales(personne.nom, personne.prenom)}</span>
      <div><h2 id="apercu-personne-titre"><Link href={`${base}/personnes/${personne.id}`}>{nom}</Link></h2>
        <p>{personne.location ? [personne.location.lot, personne.location.bien].filter(Boolean).join(", ") : personne.roles.map(r => r.libelle).join(", ") || "Sans bail en cours"}</p></div>
    </header>
    <div className={commun.gestes}>
      <Link href={`${base}/messages?personne=${personne.id}`} data-principal><MessageCircle size={17} aria-hidden="true" />Écrire</Link>
      {telephone && <a href={`tel:${telephone}`}><Phone size={17} aria-hidden="true" />Appeler</a>}
      {bail && <Link href={`${base}/baux/${bail.id}#loyers`}><Printer size={17} aria-hidden="true" />Quittances</Link>}
    </div>
    <dl className={commun.reperes}>{lignes.map(([libelle, valeur]) => <div key={libelle}><dt>{libelle}</dt><dd>{valeur}</dd></div>)}</dl>
    {bail && <><h3 className={styles.sousTitre}>Loyers de {annee}</h3>
      {cases ? <><ol className={styles.mois}>{cases.map((c, i) => <li key={MOIS[i]} data-etat={c.etat}><i aria-hidden="true" /><span aria-hidden="true">{MOIS[i][0]}</span><span className="sr-only">{MOIS[i]} : {c.texte}</span></li>)}</ol>
        <p className={styles.phrase} data-ton={phrase ? "urgent" : cases.some(c => c.etat === "recu") ? "bon" : undefined}>{phrase ?? (cases.some(c => c.etat === "recu") ? "Aucun retard" : "Aucune échéance suivie cette année")}</p></>
        : <p className={commun.vide}>Les loyers n’ont pas pu être lus.</p>}</>}
    <h3 className={styles.sousTitre}>Dossier</h3>
    {pieces ? <ul className={styles.pieces}>
      <Piece nom="Pièce d’identité" etat={dernier("piece_identite") ? "Reçue" : "À demander"} />
      <Piece nom="Justificatifs" etat={pieces.some(p => p.type === "justificatif") ? "Reçus" : "À demander"} />
      {bail && <Piece nom="Attestation d’assurance" etat={etatAssuranceLocataire(dernier("attestation_assurance")).libelle} />}
      {bail && <Piece nom="État des lieux d’entrée" etat={edl?.error ? "Non lu" : entree ? ETATS_EDL[entree.etat] ?? entree.etat : "À faire"} />}
    </ul> : <p className={commun.vide}>Le dossier n’a pas pu être lu.</p>}
    <div className={commun.gestes}><Link href={`${base}/personnes/${personne.id}`}>Ouvrir la fiche</Link>{bail && <Link href={`${base}/baux/${bail.id}`}>Voir le bail</Link>}</div>
  </section>;
}

function Piece({ nom, etat }: { nom: string; etat: string }) {
  return <li><span className="inline-flex items-center gap-3"><FileText size={18} aria-hidden="true" />{nom}</span><span>{etat}</span></li>;
}
