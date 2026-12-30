import { Fragment } from "react";
import { Bell, Check, Euro, FileText, House, KeyRound, MessageCircle, Users } from "lucide-react";
import styles from "./apercus-produit.module.css";

/**
 * Aperçus du produit pour la vitrine.
 *
 * Ce ne sont pas des captures d'écran : ce sont des maquettes construites avec
 * les VRAIES classes de l'application (.kpi, .rang-alerte, .puce, .tableau) et
 * les vrais jetons de la charte. Deux conséquences voulues :
 *   — elles ne peuvent pas mentir sur l'allure du produit, puisqu'elles en
 *     partagent la feuille de style ;
 *   — elles suivent la marque blanche : une agence qui change ses couleurs
 *     change aussi ses aperçus.
 * Les chiffres montrés sont des EXEMPLES et le disent (aria-label + légende) ;
 * aucun n'est présenté comme une statistique de Gerimmo.
 */

/** Le tableau de bord du propriétaire, tel qu'il est depuis la maquette du 30/12/2026 : menu, chiffres, tâches, loyers. */
const MENU = [[House, "Tableau de bord"], [Bell, "À faire"], [KeyRound, "Biens et locations"], [Users, "Personnes"], [Euro, "Finances"], [MessageCircle, "Messages"], [FileText, "Documents"]] as const;
const CHIFFRES = [["4 180 €", "encaissés sur 4 780 €"], ["600 €", "à encaisser, 1 loyer"], ["1 240 €", "en poche ce mois"], ["6 sur 7", "logements loués"]] as const;
const TACHES = [
  { titre: "Fuite sous l’évier", detail: "Appartement 6, à qualifier", geste: "Ouvrir", ton: "urgent" },
  { titre: "Assurance expirée", detail: "12 rue des Lilas, lot B", geste: "Relancer", ton: "attente" },
  { titre: "État des lieux de sortie", detail: "Appartement 2, à planifier", geste: "Planifier", ton: "attente" },
] as const;
const LOYERS = [["Julie Perrin", "860 €", "reçu"], ["Hugo Lemaire", "720 €", "reçu"], ["Alain Picard", "600 €", "attendu"]] as const;

export function ApercuTableauDeBord() {
  return (
    <div className={styles.fenetre} role="img"
      aria-label="Aperçu du tableau de bord : loyers encaissés, logements loués, tâches du jour et loyers du mois. Données fictives.">
      <div className={styles.menu}>
        <strong>THIRA</strong>
        {MENU.map(([Icone, nom], rang) => <span key={nom} data-actif={rang === 0 || undefined}><Icone aria-hidden size={15} />{nom}</span>)}
      </div>
      <div className={styles.ecran}>
        <div className={styles.accueil}><b>Bonjour Claire,</b><span>2 immeubles, 7 logements</span></div>
        <div className={styles.chiffres}>{CHIFFRES.map(([valeur, nom]) => <div key={nom}><b>{valeur}</b><span>{nom}</span></div>)}</div>
        <div className={styles.colonnes}>
          <div className={styles.carte}>
            <p>À faire maintenant</p>
            {TACHES.map((t) => <div key={t.titre} className={styles.tache} data-ton={t.ton}><span><b>{t.titre}</b><small>{t.detail}</small></span><i>{t.geste}</i></div>)}
          </div>
          <div className={styles.carte}>
            <p>Loyers du mois</p>
            <div className={styles.jauge}><span /></div>
            {LOYERS.map(([nom, montant, etat]) => <div key={nom} className={styles.loyer}><span><b>{nom}</b><small>{montant}</small></span><i data-etat={etat}>{etat === "reçu" ? "Reçu" : "Attendu"}</i></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

const MOIS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
/** La grille des loyers de l'année (page Finances) : un carré par mois. */
export function ApercuLoyers() {
  return <div className={styles.grilleLoyers} role="img" aria-label="Exemple : trois locataires, un carré par mois, vert quand le loyer est reçu.">
    <span />{MOIS.map((m, i) => <small key={i}>{m}</small>)}
    {["J. Perrin", "H. Lemaire", "A. Picard"].map((nom, l) => <Fragment key={nom}><b>{nom}</b>{MOIS.map((_, i) => <i key={i} data-attendu={(l === 2 && i === 11) || undefined} />)}</Fragment>)}
  </div>;
}
/** Trois lots, comme dans « Biens et locations ». */
export function ApercuBiens() {
  return <div className={styles.lots} role="img" aria-label="Exemple : trois logements, deux loués et un libre.">
    {[["Appartement 2", "42 m², DPE C", "Loué"], ["Appartement 6", "58 m², DPE D", "Loué"], ["Studio 7", "21 m², DPE C", "Libre"]].map(([nom, detail, etat]) =>
      <div key={nom} className={styles.loyer}><span><b>{nom}</b><small>{detail}</small></span><i data-etat={etat === "Libre" ? "attendu" : undefined}>{etat}</i></div>)}
  </div>;
}
/** Les étapes d'un bail, de la fiche au PDF. */
export function ApercuBail() {
  return <div className={styles.etapes} role="img" aria-label="Exemple : logement et personnes renseignés, loyer en cours, contrat PDF à venir.">
    {["Logement", "Personnes", "Loyer", "Contrat PDF"].map((nom, i) => <span key={nom} data-etat={i < 2 ? "fait" : i === 2 ? "encours" : undefined}><i>{i < 2 ? <Check size={13} strokeWidth={3} aria-hidden /> : i + 1}</i>{nom}</span>)}
  </div>;
}
/** Deux rappels, comme dans « À faire ». */
export function ApercuRappels() {
  return <div className={styles.rappels} role="img" aria-label="Exemple : une assurance expirée, un diagnostic à renouveler.">
    {[["Assurance expirée", "En retard", "urgent"], ["Diagnostic à renouveler", "Dans 3 semaines", "attente"]].map(([titre, quand, ton]) =>
      <span key={titre} data-ton={ton}><b>{titre}</b><small>{quand}</small></span>)}
  </div>;
}

export function ApercuQuittance() {
  return (
    <div
      className="rounded-[14px] border border-[var(--filet)] bg-[var(--ivoire)] p-4 shadow-[var(--ombre-portee)]"
      role="img"
      aria-label="Aperçu d’une quittance de loyer : période, détail loyer et charges, total acquitté."
    >
      <div className="flex items-baseline justify-between border-b border-[var(--filet)] pb-2">
        <span className="font-heading text-[length:var(--pas-corps)] text-[var(--encre)]">Quittance de loyer</span>
        <span className="mono-discret !text-[length:var(--pas-mention)]">Mars 2026</span>
      </div>
      <div className="tableau-defilant mt-2">
        <table className="tableau !text-[length:var(--pas-mention)]">
          <tbody>
            <tr>
              <td>Loyer hors charges</td>
              <td className="nombre montant">720,00 €</td>
            </tr>
            <tr>
              <td>Provision pour charges</td>
              <td className="nombre montant">60,00 €</td>
            </tr>
            <tr className="total">
              <td>Total acquitté</td>
              <td className="nombre montant">780,00 €</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[length:var(--pas-mention)] leading-relaxed text-[var(--texte-secondaire)]">
        La quittance est disponible quand vous avez enregistré le règlement complet du mois. Un paiement partiel donne lieu à un reçu.
      </p>
      <p className="mt-2 text-[length:var(--pas-mention)] text-[var(--libelle)]">Exemple — données fictives</p>
    </div>
  );
}

export function ApercuMobileIncident() {
  return (
    <div
      className="mx-auto w-[210px] rounded-[26px] border-[6px] border-[var(--encre)] bg-[var(--creme)] p-2.5 shadow-[var(--ombre-flottante)]"
      role="img"
      aria-label="Aperçu de l’espace locataire sur téléphone : signalement d’un incident avec photo."
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="mono-discret !text-[length:var(--pas-mention)]">Mon logement</span>
        <span className="puce puce-prep !text-[length:var(--pas-mention)]">En cours</span>
      </div>
      <div className="rounded-[10px] border border-[var(--filet)] bg-[var(--ivoire)] p-2.5">
        <span className="libelle-champ">Signaler un incident</span>
        <p className="mt-1.5 text-[length:var(--pas-mention)] leading-snug text-[var(--corps)]">
          Fuite sous l’évier de la cuisine
        </p>
        <div className="mt-2 grid grid-cols-3 gap-1">
          <div className="aspect-square bg-[var(--filet-leger)]" />
          <div className="aspect-square bg-[var(--filet-leger)]" />
          <div className="flex aspect-square items-center justify-center border border-dashed border-[var(--filet)] text-[length:var(--pas-appui)] text-[var(--libelle)]">
            +
          </div>
        </div>
        <div className="btn-or mt-2.5 w-full justify-center !py-1.5 !text-[length:var(--pas-mention)]">Envoyer</div>
      </div>
      <p className="mt-2 text-center text-[length:var(--pas-mention)] leading-snug text-[var(--texte-secondaire)]">
        Photo à l’appui, compressée à la prise
      </p>
    </div>
  );
}
