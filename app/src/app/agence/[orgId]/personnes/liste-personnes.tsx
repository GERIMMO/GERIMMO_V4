"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EchecLecture } from "../documents/echec-lecture";
import { correspondFichePersonne, initiales, roleEnPreparation, type RolePersonne } from "@/lib/roles-personnes";
import type { Ton } from "@/lib/fiche-immeuble";
import { AnnuaireProprietaire } from "./annuaire-proprietaire";
import { useBaseEspace } from "@/components/racine-espace-contexte";

export type PersonneListe = {
  id: string;
  nom: string;
  prenom: string | null;
  email: string | null;
  telephone: string | null;
  roles: RolePersonne[];
  bailEnPreparation?: boolean;
  // Messages du locataire pas encore lus par un gestionnaire (chantier D1)
  messagesNonLus?: number;
  /** Chez le propriétaire : le logement loué, son loyer du mois et le terme du bail (`finProche` : il finit vraiment). Absent : pas locataire en ce moment. */
  location?: { lot: string; bien: string | null; loyer: { texte: string; ton: Ton }; attendu: boolean; fin: string | null; finProche: boolean };
};

// Le champ FILTRE la liste déjà chargée : à l'échelle d'une agence (quelques
// centaines de fiches au plus), c'est instantané et sans aller-retour serveur.
// Rendu maquette (charte v2) : une seule colonne bordée, des rangs à avatar —
// pas un îlot Card par personne.
export function ListePersonnes({
  orgId,
  personnes,
  // La lecture des fiches a échoué : ni liste ni état vide — proposer « créez
  // la première fiche » à une agence qui en a trois cents serait un mensonge.
  listeIllisible = false,
  rolesIllisibles = false,
  // Espace propriétaire direct : ni mandat ni détention à déduire, seulement
  // des baux (24/09).
  estBailleurDirect = false,
  apercu, choisie = null, moisCourt = "", detenteur = null,
}: {
  orgId: string;
  personnes: PersonneListe[];
  listeIllisible?: boolean;
  rolesIllisibles?: boolean;
  estBailleurDirect?: boolean;
  /** Chez le propriétaire : la fiche ouverte à droite du tableau (`?fiche=…`). */
  apercu?: ReactNode; choisie?: string | null; moisCourt?: string; detenteur?: { id: string; nom: string } | null;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [recherche, setRecherche] = useState("");
  const idRecherche = useId();
  if (estBailleurDirect) {
    return <AnnuaireProprietaire orgId={orgId} personnes={personnes} listeIllisible={listeIllisible} rolesIllisibles={rolesIllisibles} apercu={apercu} choisie={choisie} moisCourt={moisCourt} detenteur={detenteur} />;
  }
  // 24/09 : une fiche sans rôle n'avait AUCUNE puce — le rang ne disait ni ce
  // qu'était la personne ni ce qu'il lui manquait. Même libellé que la fiche.
  const sansRole = "Sans rôle en cours";
  const visibles = personnes.filter((p) => correspondFichePersonne(recherche, p, sansRole));

  return (
    <div className="space-y-3">
      {/* Le libellé enveloppé avec le champ : posé en frère direct, il
          décalerait le champ d'un cran de space-y-3.
          24/09 : « Filtrer », pas « Chercher » — la barre du haut porte déjà
          « Rechercher » (tout l'espace) ; ce champ-ci ne fait que trier la
          liste affichée, deux verbes voisins pour deux portées le cachaient. */}
      <div className="recherche-personnes">
        <Label htmlFor={idRecherche} className="sr-only">
          Filtrer les fiches
        </Label>
        <Input
          id={idRecherche}
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          disabled={listeIllisible}
          placeholder="Nom, e-mail, téléphone ou rôle…"
        />
      </div>

      <div className="colonne-liste">
        <div className="tete-liste">
          <span className="mono-discret">
            {recherche.trim() ? "Fiches filtrées" : "Toutes les fiches"}
          </span>
          <span className="mono-discret" role="status">
            {listeIllisible
              ? "—"
              : visibles.length === personnes.length
                ? `${personnes.length}`
                : `${visibles.length} / ${personnes.length}`}
          </span>
        </div>
        {listeIllisible ? (
          /* L'échec se dit LÀ où la liste aurait été : un cadre vide sous une
             tête de colonne se lit comme une agence sans personne. */
          <div className="p-3.5">
            <EchecLecture quoi={["les fiches de l’agence"]} />
          </div>
        ) : visibles.length === 0 ? (
          <div className="vide-guide" data-ton="violet">
            {personnes.length === 0 ? (
              <>
                <p className="titre">Aucune personne</p>
                <p className="explication">
                  {estBailleurDirect
                    ? "Locataire ou garant : la fiche est la même, et le rôle se déduit tout seul des baux."
                    : "Propriétaire, locataire ou garant : la fiche est la même, et le rôle se déduit tout seul des baux, mandats et détentions."}
                </p>
                <span className="geste">
                  <a href="#creer-fiche" className="btn-or">
                    + Créer une fiche
                  </a>
                </span>
              </>
            ) : (
              <>
                <p className="titre">Personne ne correspond</p>
                <p className="explication">
                  Aucune des {personnes.length} fiches ne répond à «{" "}
                  {recherche} ». Le filtre accepte aussi un rôle —
                  « garant », « propriétaire ».
                </p>
                <span className="geste">
                  <button
                    type="button"
                    onClick={() => setRecherche("")}
                    className="lien-discret"
                  >
                    Effacer le filtre
                  </button>
                </span>
              </>
            )}
          </div>
        ) : (
          visibles.map((p) => (
            <Link
              key={p.id}
              href={`${base}/personnes/${p.id}`}
              className="rang"
            >
              <span aria-hidden className="avatar">
                {initiales(p.nom, p.prenom)}
              </span>
              {(p.messagesNonLus ?? 0) > 0 && (
                /* « non lu(s) » partout : la liste des personnes disait
                   « messages », l'écran Messages disait « nouveaux » — même
                   compteur, trois mots (relevé du 11/09). */
                <span className="puce puce-encre shrink-0">
                  {p.messagesNonLus} non lu{(p.messagesNonLus ?? 0) > 1 ? "s" : ""}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <b className="block truncate">
                  {p.nom}
                  {p.prenom ? ` ${p.prenom}` : ""}
                </b>
                <small className="block truncate">
                  {[p.email, p.telephone].filter(Boolean).join(" · ") ||
                    "Sans e-mail ni téléphone"}
                </small>
              </span>
              {/* Au téléphone, les puces passent SOUS le nom (46 px = avatar
                  34 px + écart 12 px) : à droite, une puce de 135 px coupait
                  l'email en « e2e.mandant@gerimm… » (24/09). */}
              <span className="flex shrink-0 flex-wrap items-center gap-1 max-sm:basis-full max-sm:justify-start max-sm:pl-[46px] sm:justify-end">
                {p.roles.length > 0 ? (
                  p.roles.map((r) => (
                    <span key={r.libelle} className={`puce ${r.puce}`}>
                      {r.libelle}
                    </span>
                  ))
                ) : (
                  <span className="puce puce-grise">{sansRole}</span>
                )}
                {p.bailEnPreparation && !p.roles.some(roleEnPreparation) && <span className="puce puce-grise">Bail en préparation</span>}
              </span>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
