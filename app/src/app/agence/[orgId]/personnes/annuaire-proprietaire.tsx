"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { Info, Search, X } from "lucide-react";
import commun from "@/components/liste-fiche.module.css";
import { correspond, correspondFichePersonne, initiales, nomComplet } from "@/lib/roles-personnes";
import { avecDetenteur } from "@/lib/lien-detenteur";
import { EchecLecture } from "../documents/echec-lecture";
import type { PersonneListe } from "./liste-personnes";
import styles from "./annuaire-personnes.module.css";
import { useBaseEspace } from "@/components/racine-espace-contexte";

// Personnes du propriétaire, d'après la maquette validée le 30/12/2026 : le tableau à gauche (logement, loyer du mois, terme
// du bail), la fiche en bref à droite. « Locataires » et « Autres » se partagent toutes les fiches : aucune ne
// tombe entre deux filtres (audit #264, FL-09).
const estLocataire = (p: PersonneListe) => p.roles.some(r => r.libelle === "Locataire");
const FILTRES = [
  { id: "toutes", libelle: "Toutes", garder: () => true },
  { id: "locataires", libelle: "Locataires", garder: estLocataire },
  { id: "attendu", libelle: "Loyer attendu", garder: (p: PersonneListe) => Boolean(p.location?.attendu) },
  { id: "fin", libelle: "Bail qui finit", garder: (p: PersonneListe) => Boolean(p.location?.finProche) },
  { id: "autres", libelle: "Autres", garder: (p: PersonneListe) => !estLocataire(p) },
] as const;
type Filtre = (typeof FILTRES)[number]["id"];
const LIGNES_VISIBLES = 11;

export function AnnuaireProprietaire({ orgId, personnes, listeIllisible, rolesIllisibles = false, apercu, choisie = null, moisCourt = "", detenteur = null }: {
  orgId: string; personnes: PersonneListe[]; listeIllisible: boolean; rolesIllisibles?: boolean;
  apercu?: ReactNode; choisie?: string | null; moisCourt?: string;
  /** Le détenteur choisi, gardé quand une fiche s'ouvre à côté de la liste. */
  detenteur?: { id: string; nom: string } | null;
}) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const routeur = useRouter();
  const [enCours, commencer] = useTransition();
  const [demandee, demander] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [tout, montrerTout] = useState(false);
  const uid = useId();
  const active = enCours ? demandee : choisie;
  const filtreCourant = rolesIllisibles ? "toutes" : filtre;
  const correspondantes = personnes.filter(p => correspondFichePersonne(recherche, p, "Sans bail en cours")
    || correspond(recherche, p.nom, p.prenom, p.location?.lot, p.location?.bien));
  const visibles = correspondantes.filter(FILTRES.find(f => f.id === filtreCourant)!.garder);
  const lignes = tout ? visibles : visibles.filter((p, i) => i < LIGNES_VISIBLES || p.id === choisie);
  // Une fiche hors de la liste affichée se referme : « Écrire » ne doit jamais viser quelqu'un que la liste ne montre pas.
  const ficheHorsListe = choisie !== null && !enCours && !visibles.some(p => p.id === choisie);
  function reinitialiser() { setRecherche(""); setFiltre("toutes"); }
  /** À côté du tableau (grand écran), la ligne ouvre la fiche en bref ; ailleurs, le lien mène à la fiche entière. */
  function ouvrir(evenement: MouseEvent, id: string) {
    if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || !window.matchMedia("(min-width: 960px)").matches) return;
    evenement.preventDefault();
    demander(id);
    commencer(() => routeur.push(avecDetenteur(`${base}/personnes?fiche=${id}`, detenteur), { scroll: false }));
  }

  if (listeIllisible) return <EchecLecture quoi={["vos fiches"]} />;
  if (personnes.length === 0 && detenteur) return <p className={commun.vide}>Aucune fiche pour {detenteur.nom}.</p>;
  if (personnes.length === 0) return <div className="vide-guide">
    <p className="titre">Votre première fiche commence ici</p>
    <p className="explication">Créez une fiche pour un locataire ou un garant. Vous pourrez la retrouver lors de la préparation de vos baux.</p>
    <span className="geste"><a href="#creer-fiche" className="btn-or">Ajouter une personne</a></span>
  </div>;
  return <div className={commun.page}><div className={commun.duo}>
    <section className={commun.carte} aria-label="Vos fiches">
      <div className={commun.entete}>
        <div className={commun.filtres} role="group" aria-label="Filtrer les fiches">
          {FILTRES.map(f => <button key={f.id} type="button" aria-pressed={filtreCourant === f.id} aria-controls={`${uid}-liste`}
            disabled={rolesIllisibles && f.id !== "toutes"} onClick={() => setFiltre(f.id)}>
            {f.libelle}, {rolesIllisibles && f.id !== "toutes" ? "?" : correspondantes.filter(f.garder).length}</button>)}
        </div>
        <div className={`${commun.recherche} ${styles.recherche}`}>
          <Search size={18} aria-hidden="true" />
          <label htmlFor={`${uid}-recherche`} className="sr-only">Filtrer les fiches par nom, logement, e-mail, téléphone ou rôle</label>
          <input id={`${uid}-recherche`} type="search" value={recherche} onChange={e => setRecherche(e.target.value)} aria-controls={`${uid}-liste`} placeholder="Nom ou immeuble" />
          {recherche && <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche"><X size={17} aria-hidden="true" /></button>}
        </div>
      </div>
      <p role="status" className="sr-only">{visibles.length} fiche{visibles.length > 1 ? "s" : ""}</p>
      <div id={`${uid}-liste`}>
        {visibles.length === 0 ? <p className={commun.vide}>Aucune fiche dans cette sélection. <button type="button" onClick={reinitialiser}>Afficher toutes les fiches</button></p>
          : <table className={`${commun.tableau} ${styles.tableau}`} aria-busy={enCours}>
            <caption className="sr-only">Vos fiches : logement, loyer du mois et terme du bail</caption>
            <thead><tr><th scope="col">Personne</th><th scope="col">Logement</th><th scope="col">Loyer{moisCourt && ` ${moisCourt}`}</th><th scope="col">Terme du bail</th></tr></thead>
            <tbody>{lignes.map(p => {
              const nom = nomComplet(p), nonLus = p.messagesNonLus ?? 0;
              const role = p.location ? null : p.roles.map(r => r.libelle).join(", ") || "Sans bail en cours";
              return <tr key={p.id} data-choisi={p.id === active || undefined}>
                <th scope="row"><span className={styles.personne}>
                  <span className={styles.avatar} aria-hidden="true">{initiales(p.nom, p.prenom)}</span>
                  <span><Link href={`${base}/personnes/${p.id}`} onClick={e => ouvrir(e, p.id)} aria-current={p.id === active ? "true" : undefined}>{nom}</Link>
                    {nonLus > 0 && <small data-ton="attente">{nonLus} message{nonLus > 1 ? "s" : ""} non lu{nonLus > 1 ? "s" : ""}</small>}
                    <small className={commun.quiTelephone}>{p.location ? [p.location.lot, p.location.bien].filter(Boolean).join(", ") : role}</small></span>
                </span></th>
                <td>{p.location ? <>{p.location.lot}{p.location.bien && <small>{p.location.bien}</small>}</> : <span className={commun.aucun}>{role}</span>}</td>
                <td data-ton={p.location?.loyer.ton}>{p.location?.loyer.texte}</td>
                <td data-ton={p.location?.finProche ? "attente" : undefined}>{p.location?.fin}</td>
              </tr>;
            })}</tbody>
          </table>}
      </div>
      {lignes.length < visibles.length && <button type="button" className={styles.toutes} onClick={() => montrerTout(true)}>Voir les {visibles.length} fiches</button>}
      <p className={styles.note}><Info size={16} aria-hidden="true" />« Locataires » compte les baux en cours. Un bail en préparation, un garant ou un propriétaire se trouve dans « Autres ».</p>
    </section>
    <div className={styles.apercu} data-attente={enCours || undefined}>{!ficheHorsListe ? apercu : visibles.length > 0 && <section className={commun.carte} aria-label="Aucune fiche ouverte">
      <p className={commun.vide}>Choisissez une personne dans la liste pour ouvrir sa fiche.</p>
      <div className={commun.gestes}><Link href={`${base}/personnes/${visibles[0].id}`} onClick={e => ouvrir(e, visibles[0].id)}>Ouvrir {nomComplet(visibles[0])}</Link></div>
    </section>}</div>
  </div></div>;
}
