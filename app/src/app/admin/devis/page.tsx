import { InfoContextuelle } from "@/components/info-contextuelle";
import { OrienterDemande } from "./orienter-demande";
import { TitreEcran } from "@/components/titre-ecran";
import { formaterDateHeure } from "@/lib/ged";
import { createClient } from "@/lib/supabase/server";
import { BoutonDevisTraite } from "./bouton-traite";
import { estDemandeRappel, lienAppel } from "@/lib/demande-rappel";
import { OngletsRubrique } from "@/app/admin/nav-admin";

export const metadata = { title: "Demandes de contact" };

// Les demandes de devis déposées sur le site vitrine (agences). La vitrine
// promet une réponse sous 48 h ouvrées : cette page est l'endroit où la
// promesse se tient — le contact se fait par email, hors plateforme.
export default async function PageDevisAdmin() {
  const supabase = await createClient();
  // Le layout /admin a déjà vérifié is_super_admin ; la RLS reste la garde de fond
  const { data, error } = await supabase
    .from("demandes_devis")
    .select("id, nom, email, agence, telephone, nb_lots, message, created_at, traitee_le")
    .order("created_at", { ascending: false });
  // Un échec de lecture ne doit pas se déguiser en liste vide (audit 09/09)
  if (error) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-7">
        <div className="entete-page"><TitreEcran rubrique="commercial">Demandes de contact</TitreEcran></div>
        <OngletsRubrique />
        <p role="alert" className="err">
          Impossible de charger la page pour l&apos;instant — rechargez dans un
          instant.
        </p>
      </main>
    );
  }
  const demandes = (data ?? []) as {
    id: string;
    nom: string;
    email: string;
    agence: string | null;
    telephone: string | null;
    nb_lots: string | null;
    message: string | null;
    created_at: string;
    traitee_le: string | null;
  }[];
  const enAttente = demandes.filter((d) => !d.traitee_le);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-7">
      <div className="entete-page">
        <div className="flex flex-wrap items-center gap-x-1">
          <TitreEcran rubrique="commercial">Demandes de contact</TitreEcran>
          <InfoContextuelle libelle="Quelles demandes arrivent ici ?">Les messages du formulaire public peuvent concerner une question, une demande de rappel ou un droit sur les données. Les devis des artisans se trouvent dans les dossiers d’incident.</InfoContextuelle>
        </div>
        {/* « 0 en attente / 0 » se lisait comme une fraction (24/09). */}
        <span className={`puce ${enAttente.length > 0 ? "puce-prep" : "puce-grise"}`}>
          {demandes.length === 0
            ? "Aucune demande reçue"
            : `${enAttente.length} en attente · ${demandes.length} reçue${demandes.length > 1 ? "s" : ""}`}
        </span>
      </div>
      <OngletsRubrique />

      {/* Un état vide qui guide, comme les autres de la console (24/09), et
          des rangs communs : sans `.rang`, aucun filet ne séparait deux
          demandes.
          Défauts d'écran E069 = E179 : le bouton « Voir le formulaire sur le site » menait à /#contact, que le proxy
          renvoie vers « Mes espaces » pour tout compte connecté (proxy.ts) ; le superviseur ne voyait jamais le
          formulaire. L'état vide dit où il se trouve et comment le voir, sans geste qui ne peut pas aboutir. */}
      {demandes.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">Aucune demande de contact</p>
          <p className="explication">
            Les demandes arrivent depuis le formulaire de contact de l&apos;accueil
            du site vitrine. Ce formulaire ne s&apos;affiche que hors connexion :
            pour le voir comme un visiteur, ouvrez l&apos;accueil du site dans une
            fenêtre de navigation privée.
          </p>
        </div>
      ) : (
        <div className="colonne-liste">
          {demandes.map((d) => (
            <div id={`demande-${d.id}`} key={d.id} className={`scroll-mt-24 rang flex-col items-stretch gap-0 ${d.traitee_le ? "bg-[var(--filet-leger)]" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-sm">{d.nom}</b>
                {d.agence && <span className="text-sm text-muted-foreground">— {d.agence}</span>}
                {/* « Être rappelé » (20/11) : la personne attend un appel, pas une réponse écrite. */}
                {estDemandeRappel(d.message) && <span className="puce puce-prep">Rappel demandé</span>}
                {d.nb_lots && <span className="puce puce-encre">{d.nb_lots} lots</span>}
                <span className="ml-auto text-xs text-muted-foreground">
                  {formaterDateHeure(d.created_at)}
                </span>
              </div>
              <p className="mt-1 text-sm">
                <a href={`mailto:${d.email}`} className="lien-discret">
                  {d.email}
                </a>
                {d.telephone && (estDemandeRappel(d.message)
                  // Sur le téléphone du dirigeant, un appui lance l'appel.
                  ? <> · <a href={lienAppel(d.telephone)} className="lien-discret font-semibold">Appeler le <span className="whitespace-nowrap">{d.telephone}</span></a></>
                  : <span className="text-muted-foreground"> · {d.telephone}</span>)}
              </p>
              {d.message && (
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-muted-foreground">
                  {d.message}
                </p>
              )}
              <div className="mt-2">
                {d.traitee_le ? (
                  <span className="puce puce-loue">
                    Traitée le {formaterDateHeure(d.traitee_le)}
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <OrienterDemande id={d.id} />
                    <BoutonDevisTraite id={d.id} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
