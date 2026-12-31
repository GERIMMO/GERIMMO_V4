import { Suspense } from "react";
import { lireLogementsLocataires } from "@/lib/contexte-messages";
import { aujourdhuiParis } from "@/lib/ged";
import { ContexteConversation } from "./contexte-conversation";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { AssistantPrive } from "@/components/assistant-prive";
import { lireContactsMessages } from "@/lib/contacts-messages";
import { DiscussionsInterventions } from "@/components/discussions-interventions";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, detenteurDemande, lirePerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { verifierAccesEspace } from "@/lib/espace";
import { formaterDateHeure } from "@/lib/ged";
import { initiales } from "@/lib/roles-personnes";
import { buttonVariants } from "@/components/ui/button";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import { EchecLecture } from "../documents/echec-lecture";
import { MessagerieProprietaire, type FilConversation } from "./messagerie-proprietaire";
import { ConversationProprietaire } from "./conversation-proprietaire";
import type { MessagePersonne } from "../personnes/[personId]/carte-messages";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Messages — ${MARQUE.nom}` };

// Messages (maquette v6) : toutes les conversations en un endroit — une
// personne, son dernier message, ses non-lus. La conversation se lit et se
// répond sur la fiche de la personne (c'est là que la lecture marque « lu » et
// ferme l'alerte). À l'écran, un seul mot : « conversation » (24/09) — « fil »
// était un mot d'outil, dit à côté de « conversation » pour la même chose.
// Le périmètre portefeuille (RM-18.1.3) est appliqué EN SQL par la RPC :
// l'agent ne voit que les fils des locataires de ses mandats.
export default async function PageMessages(props: PageProps<"/agence/[orgId]/messages">) {
  const { orgId } = await props.params;
  const { supabase, role, user, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  const estProprietaire = role === "proprietaire_direct";
  const recherche = await props.searchParams;
  const perimetre = estProprietaire ? await lirePerimetreDetenteur(supabase, orgId, detenteurDemande(recherche.detenteur)) : null;
  const choisi = perimetre?.choisi ?? null;
  if(estProprietaire && recherche.vue === "interventions") {
    const base=baseEspace(orgId,estProprietaire);
    return <main className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-7"><header className="entete-page"><div><TitreEcran rubrique="messages">Messages</TitreEcran>{perimetre && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/messages?vue=interventions`, id ? { id } : null)} />}</div></header><nav aria-label="Types de discussions" className="dossier-nav"><Link className="inline-flex items-center font-semibold" href={avecDetenteur(`${base}/messages`, choisi)}>Locataires</Link><Link className="agenda-onglet-actif inline-flex items-center font-semibold" aria-current="page" href={avecDetenteur(`${base}/messages?vue=interventions`, choisi)}>Interventions</Link></nav><DiscussionsInterventions org={orgId} base={base} perimetre={choisi}/></main>;
  }


  const { data, error } = await supabase.rpc("fils_messages_gerant", { p_org: orgId });
  if (error) {
    // `.vide` disait « rien à afficher » pour un échec de lecture : un
    // gestionnaire y lisait « aucun locataire ne m'écrit ». C'est l'encart
    // d'échec de la zone qui parle, comme partout ailleurs.
    return (
      <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
        <div className="entete-page">
          <TitreEcran rubrique="messages">Messages</TitreEcran>
        </div>
        <EchecLecture quoi={["les conversations"]} />
      </main>
    );
  }
  const fils = (data ?? []) as FilConversation[];
  const nonLus = fils.reduce((s, f) => s + f.non_lus, 0);
  // Le propriétaire en gestion directe n'a pas d'entrée « Personnes » : son
  // menu dit « Personnes » (même adaptation que personnes/page.tsx).
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);

  if (estProprietaire) {
    const selection = recherche.personne;
    // La sélection doit appartenir à la liste autorisée par la RPC. Aucune
    // conversation n'est lue automatiquement en ouvrant la messagerie.
    const [contacts,logements]=await Promise.all([lireContactsMessages(supabase,orgId),lireLogementsLocataires(supabase,orgId,aujourdhuiParis())]);
    const connus=new Set(fils.map(f=>f.person_id));
    const conversations=[...fils,...contacts.contacts.filter(p=>!connus.has(p.id)).sort((a,b)=>a.nom.localeCompare(b.nom,"fr")).map(p=>({person_id:p.id,nom:p.nom,prenom:p.prenom,dernier:null,dernier_le:null,dernier_auteur:null,non_lus:0} satisfies FilConversation))]
      // Un détenteur choisi : les conversations des personnes de ses baux.
      .filter(f=>!choisi||choisi.personnes.has(f.person_id));
    const conversation = conversations.find((fil) => fil.person_id === selection);
    const { data: messages, error: erreurLecture } = conversation
      ? await supabase.rpc("messages_personne", { p_org: orgId, p_person: conversation.person_id })
      : { data: null, error: null };
    return <MessagerieProprietaire orgId={orgId} detenteur={choisi && { id: choisi.id, nom: choisi.nom }}
      filtre={perimetre && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/messages`, id ? { id } : null)} />}
      assistant={<AssistantPrive key={`${orgId}:${user.id}`} orgId={orgId} compteId={user.id} lectureSeule={traverseeLectureSeule}
        aides={[{ href: `${base}/faq`, libelle: "Aide et questions fréquentes" }, { href: `${base}/regles`, libelle: "Les règles à connaître" }]} />}
      erreurContacts={contacts.erreur}
      fils={conversations.map((fil) => conversation?.person_id === fil.person_id && !erreurLecture ? { ...fil, non_lus: 0 } : fil)}
      selection={conversation?.person_id}
      logements={Object.fromEntries([...logements].map(([id, l]) => [id, l.texte]))}
      contexte={conversation ? <Suspense fallback={null}><ContexteConversation supabase={supabase} orgId={orgId} base={base}
        logement={logements.get(conversation.person_id) ?? null} detenteur={choisi && { id: choisi.id }} aujourdHui={aujourdhuiParis()} /></Suspense> : undefined}
      conversation={conversation ? erreurLecture
        ? <EchecLecture quoi={["cette conversation"]} />
        : <ConversationProprietaire key={conversation.person_id} orgId={orgId} personId={conversation.person_id} prenom={conversation.prenom} messages={(messages ?? []) as MessagePersonne[]} />
        : undefined}
    />;
  }

  return (
    // max-w-5xl comme les autres écrans de premier niveau : Messages était
    // visiblement plus étroite (tour du 24/09).
    <main className="mx-auto w-full max-w-5xl p-4 sm:p-7">
      {/* L'écart sous le filet est celui de .entete-page (24/09). « Tout est
          lu » sans aucune conversation rassurait sur du vide : la mention dit
          l'absence, comme « rien à traiter » sur les pages voisines. */}
      <div className="entete-page">
        <TitreEcran rubrique="messages">Messages</TitreEcran>
        <span className="mono-discret">
          {role === "agent" ? "Mon portefeuille · " : ""}
          {fils.length === 0
            ? "aucune conversation"
            : nonLus > 0
              ? `${nonLus} non lu${nonLus > 1 ? "s" : ""}`
              : "tout est lu"}
        </span>
      </div>

      {fils.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">Aucune conversation pour l’instant</p>
          {/* « Mon gestionnaire » est une page de l'espace locataire, que le
              gestionnaire n'a jamais vue : on dit « son espace ». */}
          <p className="explication">
            Un locataire vous écrit depuis son espace locataire et sa
            conversation apparaît ici. Vous pouvez aussi ouvrir la
            conversation vous-même, depuis sa fiche.
          </p>
          {/* Un bouton, comme les autres états vides de l'espace — le lien
              texte de 12 px était le seul geste de l'écran (24/09). */}
          <span className="geste">
            <Link
              href={`${base}/personnes`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {estProprietaire ? "Voir mes locataires" : "Ouvrir les personnes"}
              <IndicateurLien />
            </Link>
          </span>
        </div>
      ) : (
        <>
          <div className="colonne-liste">
            {/* Même tête de colonne que les trois autres listes de la zone :
                ce que contient la liste, et combien. */}
            <div className="tete-liste">
              <span className="mono-discret">Toutes les conversations</span>
              <div className="flex flex-wrap items-center gap-x-1">
                <span className="mono-discret">{fils.length}</span>
                <InfoContextuelle libelle="Comment suivre une conversation ?">
                  La conversation s’ouvre sur la fiche du locataire. Les messages y sont marqués comme lus, et votre réponse ferme l’alerte correspondante.
                </InfoContextuelle>
              </div>
            </div>
            {fils.map((f) => (
              <Link
                key={f.person_id}
                href={`${base}/personnes/${f.person_id}#messages`}
                className="rang"
              >
                <span aria-hidden className="avatar">
                  {initiales(f.nom, f.prenom)}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate">
                    {[f.prenom, f.nom].filter(Boolean).join(" ")}
                  </b>
                  <span className="block truncate text-xs text-muted-foreground">
                    {f.dernier_auteur === "gerant" ? "Vous : " : ""}
                    {f.dernier ?? ""}
                  </span>
                </span>
                {/* Puce et date empilées (même motif que la liste incidents) :
                    côte à côte, elles ne laissaient que ~65px au nom sur 390px */}
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {f.non_lus > 0 && (
                    /* « non lu(s) » : même compteur, même mot que l'en-tête
                       ci-dessus et que la liste des personnes. */
                    <span className="puce puce-encre">
                      {f.non_lus} non lu{f.non_lus > 1 ? "s" : ""}
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {f.dernier_le ? formaterDateHeure(f.dernier_le) : ""}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
