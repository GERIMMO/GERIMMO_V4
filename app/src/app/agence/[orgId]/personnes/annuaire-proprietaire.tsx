"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { ArrowRight, Info, Mail, MessageCircle, Phone, Search, ShieldCheck, UserRound, UsersRound, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { correspondFichePersonne, initiales, nomComplet, roleEnPreparation, sansRoleEnCours } from "@/lib/roles-personnes";
import { EchecLecture } from "../documents/echec-lecture";
import type { PersonneListe } from "./liste-personnes";
import styles from "./annuaire-personnes.module.css";
import { useBaseEspace } from "@/components/racine-espace-contexte";

const FILTRES = [
  { id: "toutes", libelle: "Toutes les fiches", ton: "neutre" },
  { id: "Locataire", libelle: "Locataires", ton: "locataire" },
  { id: "Garant", libelle: "Garants", ton: "garant" },
  { id: "Propriétaire", libelle: "Propriétaires", ton: "proprietaire" },
  { id: "preparation", libelle: "Baux en préparation", ton: "neutre" },
  { id: "sans-bail", libelle: "Sans bail en cours", ton: "neutre" },
] as const;
type Filtre = (typeof FILTRES)[number]["id"];

function dansFiltre(personne: PersonneListe, filtre: Filtre) {
  if (filtre === "toutes") return true;
  if (filtre === "sans-bail") return sansRoleEnCours(personne.roles);
  if (filtre === "preparation") return personne.bailEnPreparation ?? personne.roles.some(roleEnPreparation);
  return personne.roles.some((role) => role.libelle === filtre);
}

function tonRole(libelle: string) {
  // Un bail encore en préparation reste neutre, comme sa puce sur la fiche (audit #264, FL-09).
  return libelle.toLowerCase().endsWith("bail en préparation") ? "neutre" : libelle === "Locataire" ? "locataire" : libelle === "Garant" ? "garant" : "proprietaire";
}

export function AnnuaireProprietaire({ orgId, personnes, listeIllisible, rolesIllisibles = false }: {
  orgId: string; personnes: PersonneListe[]; listeIllisible: boolean; rolesIllisibles?: boolean;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const idRecherche = useId();
  const idListe = useId();
  const filtreCourant = rolesIllisibles ? "toutes" : filtre;
  const correspondantes = personnes.filter((personne) => correspondFichePersonne(recherche, personne, "Sans bail en cours"));
  const visibles = correspondantes.filter((personne) => dansFiltre(personne, filtreCourant));
  function reinitialiser() { setRecherche(""); setFiltre("toutes"); }

  return <div className={styles.annuaire}>
    <div className={styles.outils}>
      <div className={styles.recherche}>
        <Search size={19} aria-hidden="true" />
        <Label htmlFor={idRecherche} className="sr-only">Filtrer les fiches</Label>
        <Input id={idRecherche} type="search" value={recherche} disabled={listeIllisible}
          onChange={(event) => setRecherche(event.target.value)} aria-controls={idListe}
          placeholder="Nom, e-mail, téléphone…" />
        {recherche && <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche"><X size={17} /></button>}
      </div>
      <p className={styles.repere}><UsersRound size={16} aria-hidden="true" />
        {listeIllisible ? "Fiches indisponibles" : `${personnes.length} fiche${personnes.length > 1 ? "s" : ""} enregistrée${personnes.length > 1 ? "s" : ""}`}
      </p>
      <div className={styles.filtres} role="group" aria-label="Filtrer par rôle">
        {FILTRES.map((item) => <button key={item.id} type="button" data-ton={item.ton}
          aria-pressed={filtreCourant === item.id} aria-controls={idListe}
          disabled={listeIllisible || (rolesIllisibles && item.id !== "toutes")}
          onClick={() => setFiltre(item.id)}>
          {item.id !== "toutes" && <span className={styles.point} aria-hidden="true" />}
          {item.libelle}<span className={styles.compteur}>{listeIllisible || (rolesIllisibles && item.id !== "toutes")
            ? "—" : correspondantes.filter((p) => dansFiltre(p, item.id)).length}</span>
        </button>)}
      </div>
    </div>

    <div className={styles.enteteListe}>
      <h2>{FILTRES.find((item) => item.id === filtreCourant)?.libelle}</h2>
      <span role="status">{listeIllisible ? "" : `${visibles.length} fiche${visibles.length !== 1 ? "s" : ""}${filtreCourant !== "toutes" ? ` sur ${correspondantes.length}` : ""}`}</span>
    </div>
    <div id={idListe}>
      {listeIllisible ? <EchecLecture quoi={["vos fiches"]} /> : visibles.length === 0 ? (
        <div className="vide-guide">
          <p className="titre">{personnes.length === 0 ? "Votre première fiche commence ici" : "Aucune fiche dans cette sélection"}</p>
          <p className="explication">{personnes.length === 0
            ? "Créez une fiche pour un locataire ou un garant. Vous pourrez la retrouver lors de la préparation de vos baux."
            : "Essayez un autre nom ou affichez toutes vos fiches."}</p>
          <span className="geste">{personnes.length === 0 ? <a href="#creer-fiche" className="btn-or">Créer une fiche</a>
            : <button type="button" onClick={reinitialiser} className="btn-secondaire">Afficher toutes les fiches</button>}</span>
        </div>
      ) : <ul className={styles.liste}>
        {visibles.map((personne) => {
          const nom = nomComplet(personne);
          const ton = personne.roles.length ? tonRole(personne.roles[0].libelle) : "neutre";
          const nonLus = personne.messagesNonLus ?? 0;
          return <li key={personne.id}>
            <Link href={`${base}/personnes/${personne.id}`} className={styles.fiche} data-ton={ton} title={`Ouvrir la fiche de ${nom}`}>
              <span className={styles.identite}>
                <span className={styles.avatar} aria-hidden="true">{initiales(personne.nom, personne.prenom)}</span>
                <span className={styles.nomEtRoles}>
                  <strong>{nom}</strong>
                  <span className={styles.roles}>
                    {/* Audit visuel du 15/12/2026 : une couleur par rôle, celle de `rolesDePersonne`, comme sur la fiche
                        de la personne et dans la liste de l'agence. */}
                    {personne.roles.length ? personne.roles.map((role) => <span key={role.libelle} className={`puce ${role.puce}`}>
                      {role.libelle === "Garant" ? <ShieldCheck size={12} aria-hidden="true" /> : <UserRound size={12} aria-hidden="true" />}{role.libelle}
                    </span>) : <span className="puce puce-grise">Sans bail en cours</span>}
                    {personne.bailEnPreparation && !personne.roles.some(roleEnPreparation) &&
                      <span className="puce puce-grise">Bail en préparation</span>}
                  </span>
                </span>
              </span>
              <span className={styles.coordonnees}>
                <span data-manquant={!personne.email}><Mail size={15} aria-hidden="true" /><span>{personne.email || "E-mail non renseigné"}</span></span>
                <span data-manquant={!personne.telephone}><Phone size={15} aria-hidden="true" /><span>{personne.telephone || "Téléphone non renseigné"}</span></span>
              </span>
              <span className={styles.acces}>
                {nonLus > 0 && <span className={styles.nonLus}><MessageCircle size={13} aria-hidden="true" />{nonLus} non lu{nonLus > 1 ? "s" : ""}</span>}
                <span className={styles.ouvrir}><span className={styles.libelleOuvrir}>Voir la fiche</span><ArrowRight size={16} aria-hidden="true" /></span>
              </span>
            </Link>
          </li>;
        })}
      </ul>}
    </div>
    {!listeIllisible && personnes.length > 0 && <p className={styles.note}><Info size={15} aria-hidden="true" />Les rôles « Locataire » et « Garant » correspondent aux baux en cours. Une même fiche peut aussi être liée à un bail en préparation.</p>}
  </div>;
}
