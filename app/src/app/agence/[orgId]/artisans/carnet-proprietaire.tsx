import "../incidents/incidents.css";
import Link from "next/link";
import { TitreEcran } from "@/components/titre-ecran";
import { UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ANCRE_INVITER_ARTISAN, etatLigneCarnet, valableJusquAu, type LigneCarnetArtisan, type TonEtat } from "@/lib/invitations-artisan";
import { FicheCarnet, type ArtisanAffiche, type MissionCarnet as Mission } from "./fiche-carnet";
import { METIERS_ARTISAN } from "./referentiel";
import { FormulaireInvitationArtisan, GestesDuCarnet, GestesInvitationEnAttente, ReinviterArtisan } from "./invitations-artisan";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";
import styles from "./carnet.module.css";

const PUCES: Record<TonEtat, string> = {
  attente: "puce puce-prep",
  succes: "puce puce-loue",
  neutre: "puce puce-grise",
  alerte: "puce puce-rouge",
};

/**
 * Le carnet du PROPRIÉTAIRE DIRECT (décision du 15/10/2026). Deux parties :
 *  · « Mes artisans » : ceux qu'il a invités, et l'état de chacun (invitation envoyée, inscrit en attente de la
 *    validation de Gerimmo, validé). Il n'y voit la raison sociale et le téléphone d'un artisan qu'une fois
 *    l'invitation acceptée ; avant, seulement ce qu'il a lui-même saisi. Avec le formulaire « Inviter un artisan ».
 *  · la fiche de l'artisan choisi, avec les interventions qui lui ont été confiées (maquette du 30/12/2026).
 */
export async function CarnetProprietaire({ orgId, sel = null }: { orgId: string; sel?: string | null }) {
  // Décision D27 : le carnet n'existe que chez le propriétaire direct (/espace/<id>).
  const base = baseEspace(orgId, true);
  const supabase = await createClient();
  const missions: Mission[] = [];
  let erreur = false;
  // Lire tout l'historique, y compris au-delà de la limite PostgREST.
  for (let debut = 0; ; debut += 500) {
    const { data, error } = await supabase.from("incident_interventions")
      .select("id,artisan_id,incident_id,statut,confiee_le,terminee_le")
      .eq("organization_id", orgId).order("confiee_le", { ascending: false }).order("id")
      .range(debut, debut + 499);
    if (error) { erreur = true; break; }
    missions.push(...(data ?? []) as Mission[]);
    if ((data?.length ?? 0) < 500) break;
  }
  const { data: carnetBrut, error: erreurCarnet } = await supabase.rpc("carnet_artisans_proprietaire", { p_org: orgId });
  const carnet = (carnetBrut ?? []) as LigneCarnetArtisan[];
  const groupes = new Map<string, Mission[]>();
  for (const mission of missions) groupes.set(mission.artisan_id, [...(groupes.get(mission.artisan_id) ?? []), mission]);
  const ids = [...groupes.keys()];
  const profils = new Map<string, { raison_sociale: string; telephone: string | null; email: string | null }>();
  let erreurProfils = false;
  for (let debut = 0; debut < ids.length; debut += 100) {
    const { data, error } = await supabase.from("artisans").select("id,raison_sociale,telephone,email").in("id", ids.slice(debut, debut + 100));
    if (error) erreurProfils = true;
    for (const profil of data ?? []) profils.set(profil.id, profil);
  }
  // Un artisan qui a travaillé ici sans être au carnet garde sa fiche et son historique.
  const horsCarnet = ids.filter(id => !carnet.some(l => l.artisan_id === id));
  const affiches: ArtisanAffiche[] = [
    ...carnet.flatMap(l => l.artisan_id ? [{ id: l.artisan_id, nom: l.raison_sociale ?? l.nom_memo ?? l.email ?? "Artisan", telephone: l.telephone, email: profils.get(l.artisan_id)?.email ?? l.email,
      metiers: (l.metiers ?? []).map(m => METIERS_ARTISAN[m] ?? m), zone: l.codes_postaux ?? [], etat: etatLigneCarnet(l) }] : []),
    ...horsCarnet.map(id => ({ id, nom: profils.get(id)?.raison_sociale ?? "Artisan, fiche indisponible", telephone: profils.get(id)?.telephone ?? null, email: profils.get(id)?.email ?? null, metiers: [], zone: null, etat: null })),
  ];
  const choisi = affiches.find(a => a.id === sel) ?? affiches[0] ?? null;
  const lienFiche = (id: string) => `${base}/artisans?sel=${id}#fiche-artisan`;
  return <main data-parcours-intervention className="mx-auto w-full max-w-5xl flex-1 space-y-5 p-4 sm:p-7">
    <div className="entete-page"><div><TitreEcran rubrique="artisans">Carnet d’artisans</TitreEcran><p className="mt-2 text-sm text-muted-foreground">Les artisans que vous avez invités, et le suivi de leurs interventions.</p></div><div className="flex flex-wrap gap-2"><Link href={`#${ANCRE_INVITER_ARTISAN}`} className="btn-or">+ Inviter un artisan</Link><Link href={`${base}/reseau`} className="btn-secondaire">Consulter le réseau</Link></div></div>

    <div className={styles.colonnes}>
    <section aria-labelledby="mes-artisans" className="loc-carte space-y-4">
      <div>
        <h2 id="mes-artisans" className="font-heading text-xl">Mes artisans</h2>
        <details className="mt-1 text-sm text-muted-foreground"><summary className="min-h-11 cursor-pointer content-center">Quand puis-je solliciter un artisan ?</summary><p>Une fois l’invitation acceptée et l’inscription validée par {MARQUE.nom}, vous pouvez solliciter l’artisan depuis la fiche d’un incident, même s’il n’est pas proposé par le réseau {MARQUE.nom} (profil privé). Il n’est proposé que pour les biens situés dans sa zone d’intervention et, quand les travaux l’exigent, s’il a une garantie décennale valide ; la fiche de l’incident dit pourquoi un artisan n’y est pas proposé. Sa zone et ses attestations, il les met à jour depuis son espace.</p></details>
      </div>
      {/* Les gestes des lignes et leur message : au niveau de la liste, hors des lignes qui changent sous le bouton. */}
      <GestesDuCarnet orgId={orgId}>
      {erreurCarnet ? <p role="alert" className="err">La liste de vos artisans n’a pas pu être chargée. Rechargez la page.</p>
        : carnet.length === 0 ? <p className="text-sm text-muted-foreground">Aucun artisan enregistré. Invitez votre artisan ou consultez le réseau.</p>
        : <ul className={`divide-y divide-[var(--filet)] ${styles.liste}`}>{carnet.map((ligne) => {
          const etat = etatLigneCarnet(ligne);
          const titre = ligne.raison_sociale ?? ligne.nom_memo ?? ligne.email ?? "Artisan";
          const detail = ligne.artisan_id
            ? [ligne.telephone, (ligne.metiers ?? []).map((m) => METIERS_ARTISAN[m] ?? m).join(", ")].filter(Boolean).join(" · ")
            : [ligne.email, ligne.metier_memo ? METIERS_ARTISAN[ligne.metier_memo] ?? ligne.metier_memo : null].filter(Boolean).join(" · ");
          // Au téléphone, l'état et les gestes passent sous le nom (en ligne, ils débordaient de la carte).
          return <li key={ligne.artisan_id ?? ligne.invitation_id} data-choisi={Boolean(choisi && ligne.artisan_id === choisi.id)} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3">
            <div className="min-w-0 flex-1">
              {ligne.artisan_id ? <Link href={lienFiche(ligne.artisan_id)} aria-current={ligne.artisan_id === choisi?.id ? "true" : undefined} className={`${styles.nom} break-words`}>{titre}</Link> : <p className="break-words font-medium">{titre}</p>}
              {detail && <p className="mt-1 break-words text-xs text-muted-foreground">{detail}</p>}
              {ligne.artisan_id && <p className="mt-1 text-xs text-muted-foreground">{ligne.codes_postaux?.length ? `Zone d’intervention : ${ligne.codes_postaux.join(", ")}` : "Zone d’intervention non renseignée"}</p>}
              {ligne.etat_invitation === "en_attente" && ligne.expire_le && <p className="mt-1 text-xs text-muted-foreground">Valable jusqu’au {valableJusquAu(ligne.expire_le)} inclus</p>}
            </div>
            <div className="flex min-w-0 max-w-full flex-col items-start gap-2 sm:items-end">
              <span className={`${PUCES[etat.ton]} max-w-full whitespace-normal`}>{etat.libelle}</span>
              {etat.renvoyer && ligne.invitation_id && <GestesInvitationEnAttente invitationId={ligne.invitation_id} email={ligne.email} dernierEnvoi={ligne.envoye_le} />}
              {etat.reinviter && ligne.email && <ReinviterArtisan email={ligne.email} nom={ligne.nom_memo} metier={ligne.metier_memo} />}
            </div>
          </li>;
        })}</ul>}
      </GestesDuCarnet>
      {horsCarnet.length > 0 && <div><h3 className="font-heading text-lg">Ont aussi travaillé pour vous</h3>
        <ul className={`divide-y divide-[var(--filet)] ${styles.liste}`}>{affiches.filter(a => horsCarnet.includes(a.id)).map(a => <li key={a.id} data-choisi={a.id === choisi?.id} className="py-2 text-sm">
          <Link href={lienFiche(a.id)} aria-current={a.id === choisi?.id ? "true" : undefined} className={`${styles.nom} break-words`}>{a.nom}</Link></li>)}</ul></div>}
      {erreur && <p role="alert" className="err">Votre historique n’a pas pu être chargé. Rechargez la page.</p>}
      {erreurProfils && <p role="alert" className="err">Certaines coordonnées sont indisponibles. L’historique reste consultable.</p>}
    </section>

    <div className={styles.cote}>
    {choisi && !erreur && <FicheCarnet key={choisi.id} supabase={supabase} orgId={orgId} base={base} artisan={choisi} missions={groupes.get(choisi.id) ?? []} />}
    <section id={ANCRE_INVITER_ARTISAN} aria-labelledby="titre-inviter-artisan" className="loc-carte scroll-mt-20 space-y-3">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-[var(--marque-clair)] p-3 text-[var(--marque-sombre)]"><UserPlus size={20} aria-hidden="true" /></span><div><h2 id="titre-inviter-artisan" className="font-heading text-xl">Inviter un artisan</h2><p className="mt-1 text-sm text-muted-foreground">Son e-mail suffit. Il complète son profil ; {MARQUE.nom} vérifie son inscription avant toute intervention.</p></div></div>
      <FormulaireInvitationArtisan orgId={orgId} />
    </section>
    </div>
    </div>
  </main>;
}
