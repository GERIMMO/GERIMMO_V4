"use client";
import { SuiviFactureAutomatique, type SuiviAutomatique } from "./suivi-facture-automatique";
import { useParcoursDepense } from "./parcours-depense";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useActionStateProtegee } from "@/lib/use-action-state-protegee";
import { enregistrerConsommation, type EtatConsommations } from "@/app/actions/consommations";
import { RepartitionFacture } from "./repartition-fourniture";
import type { RepartitionFourniture } from "@/lib/proposition-repartition";
import { Button } from "./ui/button";
import { BoutonEnvoi } from "./ui/bouton-envoi";
import { LectureDocumentAssistee } from "./lecture-document-assistee";
import { ChampFichier } from "./champ-fichier";
import { ApercuDocumentEspace } from "./apercu-document-espace";
import { usePhotoConsommation } from "@/lib/use-photo-consommation";
import { comparerFactureReleves, debutFactureSuivante } from "@/lib/rapprochement-fourniture";
import { eur, formaterDate } from "@/lib/ged";
import { lireMontantFacultatif, montantPourSaisie } from "@/lib/saisie-montant";
import { TYPES_COMPTEUR, CATEGORIES_FOURNITURE, ROLES_FOURNITURE, libelleFrequenceFourniture, compteursDuContrat, consommationEntre, type CompteurConsommation, type ContratFourniture, type FactureFourniture, type DemandeReleve, type ReleveConsommation } from "@/lib/consommations";
import styles from "./consommations.module.css";
import { clesPourFourniture, lotsDeLaCle } from "@/lib/cle-facture";
import { fluideCompatible } from "@/lib/compteurs-facture";
import { nombreAffiche } from "@/lib/nombre-affiche";

export type BailConso = { chambre_id?:string|null; id: string; lot_id: string; locataire_principal: string | null; nom: string; mode_charges: string | null; date_debut: string; date_fin: string | null; etat: string };
export type SuggestionCompteur = { type: string; numero: string | null; index: string; date: string; lotId: string; bailId: string };
export type Props = { suiviAuto?:SuiviAutomatique[]; liensReleves?: {facture_id:string;demande_id:string}[]; bienNom?: string; decomptes?: import("@/lib/regularisation-fournitures").EtatLigneDecompte[] | null; cles?: import("@/lib/cle-facture").CleFacture[]; orgId: string; bienId: string; lotId: string | null; base: string; lectureSeule: boolean; aujourdHui: string;
  compteurs: CompteurConsommation[]; contrats: ContratFourniture[]; factures: FactureFourniture[]; demandes: DemandeReleve[]; releves: ReleveConsommation[];
  principaux?: CompteurConsommation[];
  contratsCompatibles?: ContratFourniture[];
  repartitions: RepartitionFourniture[];
  lots: { id: string; nom: string; etat: string }[]; baux: BailConso[]; suggestions: SuggestionCompteur[] };
type Contexte = Pick<Props, "orgId" | "bienId" | "lotId">;
function Champ({ titre, children }: { titre: string; children: ReactNode }) { return <label>{titre}{children}</label>; }
function Frequence({ valeur = 1 }: { valeur?: number }) { return <Champ titre="Fréquence"><select name="periodicite_mois" defaultValue={valeur}>{[1, 2, 3, 6, 12].map(n => <option key={n} value={n}>{libelleFrequenceFourniture(n)}</option>)}</select></Champ>; }
function Form({ p, action, id, children, titre = "Enregistrer", fini, extra, bloque = false }: { p: Contexte; action: string; id?: string; children?: ReactNode; titre?: string; fini?: (message: string) => void; extra?: (etat: EtatConsommations) => ReactNode; bloque?: boolean }) {
  const [etat, submit, pending] = useActionStateProtegee(enregistrerConsommation.bind(null, p.orgId, p.bienId, p.lotId), {} as EtatConsommations);
  useEffect(() => { if (etat.succes && fini) fini(etat.succes); }, [etat, fini]);
  return <form data-saisie-confirmee action={submit} onReset={e => e.preventDefault()} onSubmitCapture={e => { if (bloque) e.preventDefault(); }} className={styles.form}>
    <input type="hidden" name="action" value={etat.synchronisationAReprendre ? "synchroniser" : action} />{id && <input type="hidden" name="id" value={id} />}
    <fieldset disabled={pending || etat.synchronisationAReprendre} className="contents">{children}</fieldset>{extra?.(etat)}
    {etat.erreur && <p role="alert" className={styles.error}>{etat.erreur}</p>}{etat.succes && !fini && <p role="status" className={styles.ok}>{etat.succes}</p>}
    <BoutonEnvoi enCours={pending} enCoursTexte="Enregistrement…" disabled={bloque}>{etat.synchronisationAReprendre ? "Réessayer les demandes" : titre}</BoutonEnvoi>
  </form>;
}
function prochaineDate(date: string) { const d = new Date(`${date}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 1); return d.toISOString().slice(0, 10); }

export function FormulairesConsommations(p: Props) {
  const [ajout, setAjout] = useState<"compteur" | "contrat" | "taxe_fonciere" | null>(null);
  const [suggestion, setSuggestion] = useState<SuggestionCompteur | undefined>();
  const [message, setMessage] = useState("");
  const actifs = p.compteurs.filter(c => c.actif), contrats = p.contrats.filter(c => c.actif);
  const terminer = (m: string) => { setAjout(null); setSuggestion(undefined); setMessage(m); };
  return <>
    {message && <p role="status" className={styles.ok}>{message}</p>}
    {!actifs.length && !contrats.length && <p className={styles.muted}>Confiez les relevés aux locataires et retrouvez ici les factures liées à ce {p.lotId ? "logement" : "bien"}.</p>}
    {actifs.map(c => <Compteur key={c.id} p={p} c={c} />)}
    {contrats.map(c => <Contrat key={c.id} p={p} c={c} />)}
    {!p.lectureSeule && <>
      {p.suggestions.length > 0 && !ajout && <details><summary className={styles.muted}>Reprendre un compteur de l’état des lieux ({p.suggestions.length})</summary><div className={styles.list}>{p.suggestions.map((s, i) => <Button key={i} type="button" variant="outline" onClick={() => { setSuggestion(s); setAjout("compteur"); }}>{s.type.replaceAll("_", " ")} · {s.numero || "sans numéro"} · {nombreAffiche(Number(s.index))}</Button>)}</div></details>}
      {!ajout ? <div className={styles.actions}><Button type="button" size="sm" variant="outline" onClick={() => { setMessage(""); setAjout("compteur"); }}>Ajouter un compteur</Button><Button type="button" size="sm" variant="outline" onClick={() => { setMessage(""); setAjout("contrat"); }}>{p.lotId ? "Ajouter un abonnement" : "Ajouter un contrat ou une charge"}</Button>{!p.lotId && <Button type="button" size="sm" variant="outline" onClick={() => { setMessage(""); setAjout("taxe_fonciere"); }}>Saisir l’avis de taxe foncière</Button>}</div> : <>
        <div className={styles.line}><h3>{ajout === "compteur" ? "Nouveau compteur" : ajout === "taxe_fonciere" ? "Avis de taxe foncière" : "Nouveau contrat ou charge"}</h3><Button type="button" variant="ghost" onClick={() => setAjout(null)}>Annuler</Button></div>
        {ajout === "compteur" ? <Form p={p} action="compteur" fini={terminer}><ChampsCompteur p={p} suggestion={suggestion} /></Form> : ajout === "taxe_fonciere" ? <AvisTaxeFonciere p={p} fini={terminer} /> : <Form p={p} action="contrat" fini={terminer}><ChampsContrat p={p} /></Form>}
      </>}
    </>}
    {(p.compteurs.some(c => !c.actif) || p.contrats.some(c => !c.actif)) && <details><summary className={styles.muted}>Historique des compteurs et contrats arrêtés</summary>{p.compteurs.filter(c => !c.actif).map(c => <Compteur key={c.id} p={{ ...p, lectureSeule: true }} c={c} />)}{p.contrats.filter(c => !c.actif).map(c => <Contrat key={c.id} p={p} c={c} />)}</details>}
  </>;
}

function ChampsCompteur({ p, c, suggestion }: { p: Props; c?: CompteurConsommation; suggestion?: SuggestionCompteur }) {
  const lotsDisponibles = p.lots.filter(l => l.etat !== "archive");
  const [lot, setLot] = useState(c ? c.lot_id ?? "" : p.lotId ?? suggestion?.lotId ?? (lotsDisponibles.length === 1 ? lotsDisponibles[0].id : ""));
  const connu = suggestion?.type.toLowerCase().replaceAll("é", "e").replaceAll(" ", "_");
  const [type, setType] = useState(c?.type ?? (connu && connu in TYPES_COMPTEUR ? connu : "eau_froide"));
  const uniteParDefaut = type.startsWith("eau") || type === "gaz" ? "m3" : "kwh";
  const [unite, setUnite] = useState<string>(c?.unite ?? uniteParDefaut);
  const principaux = (p.principaux ?? p.compteurs).filter(m => !m.lot_id && m.id !== c?.id && m.type === type && m.unite === unite && (m.actif || m.id === c?.compteur_principal_id));
  const contrats = (p.contratsCompatibles ?? p.contrats).filter(contrat => (contrat.actif || contrat.id === c?.contrat_id)
    && (!contrat.lot_id || contrat.lot_id === lot)
    && (fluideCompatible(type, contrat.categorie) || (type === "electricite" && contrat.categorie === "electricite_privative")));
  const candidats = p.baux.filter(b => b.lot_id === lot && b.locataire_principal && ["actif", "preavis"].includes(b.etat) && b.date_debut <= p.aujourdHui);
  const bailPropose = candidats.some(b => b.id === c?.bail_referent) ? c!.bail_referent! : candidats.some(b => b.id === suggestion?.bailId) ? suggestion!.bailId : candidats.length === 1 ? candidats[0].id : "";
  const dejaDemande = c && (p.demandes.some(d => d.compteur_id === c.id) || p.releves.some(r => r.compteur_id === c.id));
  return <>
    {suggestion && <p className={styles.ok}>Informations reprises de l’état des lieux. Vérifiez le compteur et la date avant d’activer le suivi.</p>}
    <div className={styles.fields}>
      <Champ titre="Compteur"><select name="type" value={type} onChange={e => { setType(e.target.value); setUnite(e.target.value.startsWith("eau") || e.target.value === "gaz" ? "m3" : "kwh"); }} disabled={!!dejaDemande}>{Object.entries(TYPES_COMPTEUR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{dejaDemande && <input type="hidden" name="type" value={type} />}</Champ>
      {!p.lotId && <Champ titre="Emplacement"><select name="lot_id" value={lot} disabled={!!dejaDemande} onChange={e => setLot(e.target.value)}><option value="">Compteur général / parties communes</option>{p.lots.filter(l => l.etat !== "archive" || l.id === c?.lot_id).map(l => <option key={l.id} value={l.id}>{l.nom}{l.etat === "archive" ? " (archivé)" : ""}</option>)}</select>{dejaDemande && <input type="hidden" name="lot_id" value={lot} />}</Champ>}
      <Champ titre="Dernier index connu"><input name="index_initial" inputMode="decimal" required defaultValue={c?.index_initial != null || suggestion ? nombreAffiche(Number(c?.index_initial ?? suggestion?.index), { useGrouping: false }) : ""} readOnly={!!dejaDemande} /></Champ>
      <Champ titre="Date de ce relevé"><input name="date_index_initial" type="date" required max={p.aujourdHui} defaultValue={c?.date_index_initial ?? suggestion?.date ?? p.aujourdHui} readOnly={!!dejaDemande} /></Champ>
    </div>
    <Champ titre="Contrat de fourniture">
      <select key={`${lot}-${type}`} name="contrat_id" defaultValue={c?.contrat_id ?? ""}>
        <option value="">Sans contrat rattaché</option>
        {contrats.map(contrat => <option key={contrat.id} value={contrat.id}>{contrat.fournisseur} · {CATEGORIES_FOURNITURE[contrat.categorie]}{contrat.reference ? ` · ${contrat.reference}` : ""}</option>)}
      </select>
    </Champ>
    {lot && <Champ titre="Compteur principal du bâtiment"><select key={lot + type + unite} name="compteur_principal_id" defaultValue={c?.compteur_principal_id ?? ""}><option value="">Sans rattachement</option>{principaux.map(m => <option key={m.id} value={m.id}>{m.libelle}{m.numero && ` · ${m.numero}`}</option>)}</select>{!principaux.length && <span className={styles.caption}>Ajoutez le compteur général depuis la fiche du bâtiment pour le relier ici.</span>}</Champ>}
    {lot && <Champ titre="Qui fera les prochains relevés ?"><select key={lot} name="bail_referent" defaultValue={bailPropose}><option value="">Je les renseignerai moi-même</option>{candidats.map(b => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>{!candidats.length && <span className={styles.caption}>Les demandes au locataire seront disponibles dès qu’un bail sera en cours.</span>}</Champ>}
    <div className={styles.fields}><Champ titre="Prochaine demande"><input name="prochaine_demande" type="date" required defaultValue={c?.prochaine_demande ?? prochaineDate(p.aujourdHui)} /></Champ><Frequence valeur={c?.periodicite_mois} /></div>
    <details><summary>Numéro, accès et unité du compteur</summary><div className={styles.fields}>
      <Champ titre="Nom du compteur"><input name="libelle" maxLength={120} defaultValue={c?.libelle} placeholder={TYPES_COMPTEUR[type as keyof typeof TYPES_COMPTEUR]} /></Champ>
      <Champ titre="Numéro"><input name="numero" maxLength={120} defaultValue={c?.numero ?? suggestion?.numero ?? ""} /></Champ>
      <Champ titre="Où le trouver ?"><input name="emplacement" maxLength={500} defaultValue={c?.emplacement ?? ""} placeholder="Ex. placard de l’entrée" /></Champ>
      <Champ titre="Unité affichée"><select name="unite" value={unite} onChange={e => setUnite(e.target.value)} disabled={!!dejaDemande}><option value="m3">m³</option><option value="kwh">kWh</option></select>{dejaDemande && <input type="hidden" name="unite" value={c!.unite} />}</Champ>
    </div></details>
  </>;
}
function Compteur({ p, c }: { p: Props; c: CompteurConsommation }) {
  const [edit, setEdit] = useState(false), [saisie, setSaisie] = useState(false);
  const lignes = p.releves.filter(r => r.compteur_id === c.id);
  const dernier = lignes[0];
  const demande = p.demandes.find(d => d.compteur_id === c.id && d.statut === "attendue");
  const unite = c.unite === "m3" ? "m³" : "kWh";
  const precedent = dernier?.index_releve ?? c.index_initial;
  const destinataireTermine = c.actif && c.bail_referent && !p.baux.some(b => b.id === c.bail_referent && ["actif", "preavis"].includes(b.etat));
  let delta: number | null = null;
  try { if (dernier) delta = consommationEntre(lignes[1]?.index_releve ?? c.index_initial, dernier.index_releve); } catch { /* Historique signalé dans la fiche, pas de calcul inventé. */ }
  return <div className={styles.row}>
    <div className={styles.line}><strong>{c.libelle}{!p.lotId && c.lot_id ? ` · ${p.lots.find(l => l.id === c.lot_id)?.nom ?? "Logement"}` : ""}</strong><span className={styles.badge}>{demande ? `Relevé attendu le ${formaterDate(demande.echeance)}` : c.actif ? "Suivi actif" : "Arrêté"}</span></div>
    <p className={styles.muted}>{TYPES_COMPTEUR[c.type]}{c.numero && ` · n° ${c.numero}`} · {nombreAffiche(Number(precedent))} {unite} au {formaterDate(dernier?.date_releve ?? c.date_index_initial)}{delta != null ? ` · ${nombreAffiche(delta)} ${unite} depuis le relevé précédent` : ""}</p>
    {c.compteur_principal_id && <p className={styles.caption}>Compteur principal · {(p.principaux ?? p.compteurs).find(m => m.id === c.compteur_principal_id)?.libelle ?? "Référence indisponible"}</p>}
    {c.bail_referent && <p className={styles.caption}>Relevés demandés à {p.baux.find(b => b.id === c.bail_referent)?.nom ?? "l’occupant désigné"}{c.actif ? ` · prochaine demande le ${formaterDate(c.prochaine_demande)}` : ""}</p>}
    {destinataireTermine && <p className={styles.warning}>Le bail du précédent destinataire est terminé. Choisissez qui recevra les prochains relevés.</p>}
    {!p.lectureSeule && <div className={styles.actions}><Button size="sm" variant="outline" type="button" onClick={() => setSaisie(!saisie)}>Renseigner un relevé</Button><Button size="sm" variant="ghost" type="button" onClick={() => setEdit(!edit)}>{destinataireTermine ? "Choisir le destinataire" : "Réglages"}</Button></div>}
    {saisie && !p.lectureSeule && <Form p={p} action="releve" id={c.id} fini={() => setSaisie(false)}><div className={styles.fields}><Champ titre={`Index (${unite})`}><input name="index" inputMode="decimal" required /></Champ><Champ titre="Date du relevé"><input name="date" type="date" defaultValue={p.aujourdHui} min={new Date(Date.parse(`${c.date_index_initial}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)} max={p.aujourdHui} required /></Champ></div><p className={styles.caption}>Vous pouvez aussi ajouter un ancien relevé manquant pour une facture. Son index sera vérifié entre les relevés connus.</p></Form>}
    {edit && !p.lectureSeule && <><Form p={p} action="compteur" id={c.id} fini={() => setEdit(false)}><ChampsCompteur p={p} c={c} /></Form><details><summary className={styles.muted}>Compteur remplacé ou suivi terminé</summary>{c.actif && <Form p={p} action="remplacer_compteur" id={c.id} titre="Confirmer le remplacement" fini={() => setEdit(false)}>
      <div className={styles.fields}>
        <Champ titre="Date du remplacement"><input name="date" type="date" required max={p.aujourdHui} /></Champ>
        <Champ titre={`Dernier index de l’ancien compteur (${unite})`}><input name="index_fin" inputMode="decimal" required /></Champ>
        <Champ titre="Numéro du nouveau compteur"><input name="numero" maxLength={120} required /></Champ>
        <Champ titre={`Index à la pose (${unite})`}><input name="index_debut" inputMode="decimal" required /></Champ>
      </div>
      <p className={styles.caption}>Les deux relevés sont conservés. Les prochaines demandes de relevé sont à votre charge jusqu’au choix du destinataire sur le nouveau compteur.</p>
    </Form>}<Form p={p} action="archiver_compteur" id={c.id} titre="Arrêter ce suivi" fini={() => setEdit(false)} /></details></>}
    {lignes.length > 0 && <details><summary className={styles.muted}>{lignes.length === 1 ? "Voir le relevé" : `Voir les ${lignes.length} relevés`}</summary><ul className={styles.history}>{lignes.map(l => <li key={l.id}><span>{formaterDate(l.date_releve)} · {nombreAffiche(Number(l.index_releve))} {unite} </span>{l.photo_document_id && <ApercuDocumentEspace fichier={`${p.base}/documents/${l.photo_document_id}/fichier`} titre={`Photo du compteur ${c.libelle}`} />}</li>)}</ul></details>}
  </div>;
}
function ChampsContrat({ p, c }: { p: Props; c?: ContratFourniture }) {
  const historique = !!c && p.factures.some(f => f.contrat_id === c.id);
  return <><div className={styles.fields}><Champ titre="Fournisseur ou organisme"><input name="fournisseur" required maxLength={150} defaultValue={c?.fournisseur} placeholder="Ex. fournisseur d’eau" /></Champ><Champ titre="Type"><select name="categorie" defaultValue={c?.categorie ?? "eau"} disabled={historique}>{Object.entries(CATEGORIES_FOURNITURE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{historique && <input name="categorie" type="hidden" value={c!.categorie} />}</Champ></div>
    {!p.lotId && <Champ titre="Concerne"><select name="lot_id" defaultValue={c?.lot_id ?? ""} disabled={historique}><option value="">Tout le bâtiment</option>{p.lots.filter(l => l.etat !== "archive" || l.id === c?.lot_id).map(l => <option key={l.id} value={l.id}>{l.nom}{l.etat === "archive" ? " (archivé)" : ""}</option>)}</select>{historique && <input name="lot_id" type="hidden" value={c!.lot_id ?? ""} />}</Champ>}
    <div className={styles.fields}>
      <Champ titre="Souscrit par"><select name="role_souscripteur" required defaultValue={c ? c.role_souscripteur ?? "" : "proprietaire"}>
        <option value="" disabled>Choisir qui a souscrit</option>
        {Object.entries(ROLES_FOURNITURE).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
      </select>{c?.souscripteur && !c.role_souscripteur && <span className={styles.caption}>Mention précédente · {c.souscripteur}</span>}</Champ>
      <Champ titre="Payé par"><select name="role_payeur" required defaultValue={c ? c.role_payeur ?? "" : "proprietaire"}>
        <option value="" disabled>Choisir qui paie</option>
        {Object.entries(ROLES_FOURNITURE).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
      </select>{c?.payeur && !c.role_payeur && <span className={styles.caption}>Mention précédente · {c.payeur}</span>}</Champ>
    </div>
    {historique && <p className={styles.caption}>Des factures sont rattachées à ce contrat. Pour changer son type ou son logement, archivez-le puis ajoutez un nouveau contrat. Les autres réglages restent modifiables.</p>}
    <details open={!!c?.echeance}><summary>Montant et rappel d’échéance</summary><div className={styles.fields}><Champ titre="Montant habituel (€)"><input name="montant" inputMode="decimal" defaultValue={c?.montant_cents != null ? montantPourSaisie(c.montant_cents / 100) : ""} /></Champ><Frequence valeur={c?.periodicite_mois} /><Champ titre="Fin de contrat / renouvellement"><input name="echeance" type="date" defaultValue={c?.echeance ?? ""} /></Champ><Champ titre="Préavis (jours)"><input name="preavis_jours" type="number" min="0" max="366" defaultValue={c?.preavis_jours ?? 30} /></Champ><Champ titre="Référence du contrat"><input name="reference" maxLength={150} defaultValue={c?.reference ?? ""} /></Champ></div></details>
  </>;
}
function Contrat({ p, c }: { p: Props; c: ContratFourniture }) {
  const [ajout, setAjout] = useState(false), [edit, setEdit] = useState(false);
  const factures = p.factures.filter(f => f.contrat_id === c.id);
  return <div className={styles.row}>
    <div className={styles.line}><strong>{c.fournisseur}</strong><span className={styles.badge}>{CATEGORIES_FOURNITURE[c.categorie]}</span></div>
    <p className={styles.muted}>{c.montant_cents != null ? `${eur(c.montant_cents / 100)} · ` : ""}{c.lot_id ? p.lots.find(l => l.id === c.lot_id)?.nom : "Bâtiment entier"}{c.echeance ? ` · échéance le ${formaterDate(c.echeance)}` : ""}</p>
    <p className={styles.caption}>{libelleFrequenceFourniture(c.periodicite_mois)}<br />Souscrit par · {c.role_souscripteur ? ROLES_FOURNITURE[c.role_souscripteur] : c.souscripteur || "À renseigner"}<br />Payé par · {c.role_payeur ? ROLES_FOURNITURE[c.role_payeur] : c.payeur || "À renseigner"}</p>
    {p.compteurs.some(m => m.actif && m.contrat_id === c.id) && <p className={styles.caption}>Compteurs rattachés · {p.compteurs.filter(m => m.actif && m.contrat_id === c.id).map(m => m.libelle).join(", ")}</p>}
    {!p.lectureSeule && <div className={styles.actions}><Button type="button" size="sm" variant="outline" onClick={() => setAjout(!ajout)}>{c.actif ? "Ajouter une facture" : "Ajouter la facture de clôture"}</Button>{c.actif && <Button type="button" size="sm" variant="ghost" onClick={() => setEdit(!edit)}>Modifier le contrat</Button>}</div>}
    {edit && !p.lectureSeule && <><Form p={p} action="contrat" id={c.id} fini={() => setEdit(false)}><ChampsContrat p={p} c={c} /></Form><details><summary className={styles.muted}>Contrat terminé</summary><Form p={p} action="archiver_contrat" id={c.id} titre="Archiver le contrat" fini={() => setEdit(false)} /></details></>}
    {ajout && !p.lectureSeule && <NouvelleFacture p={p} c={c} derniere={factures[0]} fini={() => setAjout(false)} />}
    {factures.length > 0 && <details><summary className={styles.muted}>{factures.length} facture{factures.length > 1 ? "s" : ""} · {eur(factures.reduce((s, f) => s + Number(f.total_cents), 0) / 100)}</summary><div className={styles.list}>{factures.map(f => <Facture key={f.id} p={p} c={c} f={f} />)}</div></details>}
  </div>;
}
function NouvelleFacture({ p, c, derniere, fini }: { p: Props; c: ContratFourniture; derniere?: FactureFourniture; fini: () => void }) {
  const champId = useId();
  const { fichier, preparation, erreur: erreurDepot, empreinte, choisir: choisirDocument, lierChamp: lierDocument } = usePhotoConsommation(true);
  const [lus, setLus] = useState<Record<string, string>>({
    total: c.montant_cents != null ? String(c.montant_cents / 100) : "",
    periode_debut: debutFactureSuivante(c.categorie, derniere?.periode_fin) ?? "",
  });
  const [lectureAppliquee, setLectureAppliquee] = useState(false);
  const champ = (nom: string) => ({ value: lus[nom] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setLus(v => ({ ...v, [nom]: e.target.value })) });
  return <Form p={p} action="facture" fini={fini} bloque={preparation || !!erreurDepot} extra={etat => etat.documentId && empreinte && etat.documentEmpreinte === empreinte ? <><input type="hidden" name="document_id" value={etat.documentId} /><p className={styles.caption}>La pièce est déjà conservée. Corrigez les informations puis réessayez.</p></> : null}>
    <input type="hidden" name="contrat_id" value={c.id} /><h4>Facture · {c.fournisseur}</h4>
    <ChampFichier id={champId} ref={lierDocument} name="document" accept="application/pdf,image/jpeg,image/png" depotDirect libelle="Joindre la facture" onChange={choisirDocument} />
    {preparation && <p role="status" className={styles.muted}>Préparation du document…</p>}{erreurDepot && <p role="alert" className={styles.error}>{erreurDepot}</p>}
    <LectureDocumentAssistee key={fichier ? `${fichier.name}-${fichier.lastModified}` : "vide"} orgId={p.orgId} fichier={fichier} appliquer={lecture => {
      const valeurs = Object.fromEntries(Object.entries(lecture).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
      // Un avis foncier contient plusieurs taxes : le total OCR n'est pas le montant TEOM.
      if (c.categorie === "teom") { delete valeurs.total; delete valeurs.frais_fixes; delete valeurs.frais_gestion; }
      setLus(precedentes => ({ ...precedentes, ...valeurs }));
      setLectureAppliquee(true);
    }} />
    {c.role_payeur === "locataire" ? <p className={styles.caption}>Le locataire règle cette facture directement au fournisseur.</p> : <label><input type="checkbox" name="automatique" defaultChecked/> Préparer automatiquement les relevés et la répartition. Je valide les montants avant le partage.</label>}
    {c.categorie === "teom" && <p className={styles.caption}>Recopiez uniquement la ligne « taxe d’enlèvement des ordures ménagères » et ses frais de gestion. Le total de l’avis foncier ne sera pas repris automatiquement.</p>}
    <div className={styles.fields}><Champ titre="Référence de la facture"><input name="reference" required maxLength={150} {...champ("reference")} /></Champ><Champ titre={c.categorie === "teom" ? "Taxe d’enlèvement des ordures ménagères (€)" : "Total TTC (€)"}><input name="total" inputMode="decimal" required {...champ("total")} /></Champ><Champ titre="Période du"><input type="date" name="periode_debut" required {...champ("periode_debut")} /></Champ><Champ titre="Au"><input type="date" name="periode_fin" required {...champ("periode_fin")} /></Champ></div>
    <details open={lectureAppliquee}><summary>Consommation, abonnement et paiement</summary><div className={styles.fields}>{c.categorie === "gaz" && <Champ titre="Unité indiquée sur la facture"><select name="unite_consommation" {...champ("unite_consommation")}><option value="">À vérifier sur la facture</option><option value="m3">m³</option><option value="kwh">kWh</option></select></Champ>}<Champ titre="Consommation facturée (unité du compteur)"><input name="consommation" inputMode="decimal" {...champ("consommation")} /></Champ><Champ titre="Dont abonnement / frais fixes (€)"><input name="frais_fixes" inputMode="decimal" {...champ("frais_fixes")} /></Champ>{c.categorie === "teom" && <Champ titre="Dont frais de gestion (€)"><input name="frais_gestion" inputMode="decimal" {...champ("frais_gestion")} /></Champ>}<Champ titre="À payer avant le"><input name="date_echeance" type="date" {...champ("date_echeance")} /></Champ></div></details>
  </Form>;
}
// Avis de taxe foncière (02/11/2026) : la ligne TEOM part en facture du contrat « TEOM » du bâtiment (répartissable),
// le reste en charge déductible du propriétaire. L'OCR propose les montants ; le propriétaire les vérifie sur l'avis.
function AvisTaxeFonciere({ p, fini }: { p: Props; fini: (message: string) => void }) {
  const champId = useId();
  const { fichier, preparation, erreur: erreurDepot, empreinte, choisir: choisirDocument, lierChamp: lierDocument } = usePhotoConsommation(true);
  const anneeParis = Number(p.aujourdHui.slice(0, 4));
  const [lus, setLus] = useState<Record<string, string>>({ annee: String(anneeParis) });
  const champ = (nom: string) => ({ value: lus[nom] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setLus(v => ({ ...v, [nom]: e.target.value })) });
  const lire = (nom: string) => { const m = lireMontantFacultatif(lus[nom] ?? ""); return "erreur" in m ? 0 : m.montant ?? 0; };
  const proprietaire = lire("total_avis") - lire("teom") - lire("frais_gestion");
  return <Form p={p} action="taxe_fonciere" titre="Enregistrer l’avis" fini={fini} bloque={preparation || !!erreurDepot} extra={etat => etat.documentId && empreinte && etat.documentEmpreinte === empreinte ? <><input type="hidden" name="document_id" value={etat.documentId} /><p className={styles.caption}>La pièce est déjà conservée. Corrigez les informations puis réessayez.</p></> : null}>
    <p className={styles.caption}>Vous pouvez répercuter la taxe d’enlèvement des ordures ménagères aux locataires.</p>
    <p className={styles.caption}>La taxe foncière et les frais de gestion restent à la charge du propriétaire. Ils sont déductibles des revenus fonciers.</p>
    <ChampFichier id={champId} ref={lierDocument} name="document" accept="application/pdf,image/jpeg,image/png" depotDirect libelle="Joindre l’avis de taxe foncière" onChange={choisirDocument} />
    {preparation && <p role="status" className={styles.muted}>Préparation du document…</p>}{erreurDepot && <p role="alert" className={styles.error}>{erreurDepot}</p>}
    <LectureDocumentAssistee key={fichier ? `${fichier.name}-${fichier.lastModified}` : "vide"} orgId={p.orgId} fichier={fichier} appliquer={lecture => {
      const valeurs = Object.fromEntries(Object.entries(lecture).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
      // Sur un avis foncier, le total OCR est le total de l'avis ; la TEOM et ses frais sont des lignes à part.
      setLus(precedentes => ({ ...precedentes, ...(valeurs.total ? { total_avis: valeurs.total } : {}), ...(valeurs.frais_gestion ? { frais_gestion: valeurs.frais_gestion } : {}) }));
    }} />
    <div className={styles.fields}>
      <Champ titre="Date de l’avis"><input name="date_avis" type="date" required max={p.aujourdHui} {...champ("date_avis")} /></Champ>
      <Champ titre="Année"><input name="annee" type="number" min={2000} max={anneeParis} required {...champ("annee")} /></Champ>
      <Champ titre="Total de l’avis (€)"><input name="total_avis" inputMode="decimal" required {...champ("total_avis")} /></Champ>
      <Champ titre="Dont taxe d’enlèvement des ordures ménagères (€)"><input name="teom" inputMode="decimal" {...champ("teom")} /></Champ>
      <Champ titre="Dont frais de gestion de cette taxe (€)"><input name="frais_gestion" inputMode="decimal" {...champ("frais_gestion")} /></Champ>
    </div>
    {lire("total_avis") > 0 && <p className={styles.caption}>Part à répartir entre les locataires : {eur(lire("teom"))} · part du propriétaire (déductible) : {eur(Math.max(0, proprietaire))}.</p>}
  </Form>;
}
function Facture({ p, c, f, pleinePage = false, repartirDirectement = false }: { p: Props; c: ContratFourniture; f: FactureFourniture; repartirDirectement?: boolean; pleinePage?: boolean }) {
  const suiviAuto=p.suiviAuto?.find(a=>a.id===f.id);
  const automatiqueEnCours=suiviAuto?.actif && ["a_traiter","releves_attendus"].includes(suiviAuto.etat);
  const {facture:factureActive}=useParcoursDepense();
  const [paiement, setPaiement] = useState(false);
  const [rapprochement, setRapprochement] = useState(false);
  const compteurs = compteursDuContrat(p.compteurs, c.id, f.periode_fin);
  const cle = c.lot_id ? undefined : clesPourFourniture(p.cles ?? [], c.categorie, f.periode_debut, f.periode_fin).dediee;
  const comparaison = comparerFactureReleves(f, c, compteurs, p.releves, lotsDeLaCle(p.lots, cle).map(l => l.id));
  const bilan = comparaison.bilan;
  return <article className={pleinePage ? styles.pageDecompte : styles.invoice}>
    {pleinePage ? <><nav className={styles.filFacture} aria-label="Fil d’Ariane"><a href={`${p.base}/parc`}>Biens et locations</a><span>›</span><a href={`${p.base}/parc/${p.bienId}`}>{p.bienNom ?? "Le bien"}</a><span>›</span><span>Répartition de facture</span></nav>
      <header className={styles.titreFacture}><span aria-hidden="true">▤</span><div><h1>{p.repartitions.some(r=>r.facture_id===f.id && r.statut==="validee") ? "Décompte validé" : "Répartition d’une facture"}</h1><p>{CATEGORIES_FOURNITURE[c.categorie]} · {c.fournisseur} · {f.reference}</p></div></header>
      <div className={styles.outilsDecompte}>
      <span>Période · {formaterDate(f.periode_debut)} → {formaterDate(f.periode_fin)}</span>
      <ApercuDocumentEspace fichier={`${p.base}/documents/${f.document_id}/fichier`} titre={`Facture ${c.fournisseur} ${f.reference}`}/>
      {f.consommation != null && <Button size="sm" variant="outline" aria-expanded={rapprochement} onClick={()=>setRapprochement(!rapprochement)}>Comparer aux relevés</Button>}
      <a href={`${p.base}/parc/${p.bienId}#consommations`}>Retour aux factures</a></div></> : <>

    <div className={styles.line}><strong>{f.reference} · {eur(Number(f.total_cents) / 100)}</strong><span className={styles.badge}>{f.payee_le ? `Payée le ${formaterDate(f.payee_le)}` : c.role_payeur === "locataire" ? "À régler directement par le locataire" : "Paiement à vérifier"}</span></div>
    <p className={styles.caption}>{formaterDate(f.periode_debut)} – {formaterDate(f.periode_fin)}</p>
    <div className={styles.actions}><ApercuDocumentEspace fichier={`${p.base}/documents/${f.document_id}/fichier`} titre={`Facture ${c.fournisseur} ${f.reference}`} />{!f.payee_le && c.role_payeur !== "locataire" && !p.lectureSeule && <Button type="button" size="sm" variant="outline" onClick={() => setPaiement(!paiement)}>Indiquer le paiement</Button>}{f.consommation != null && <Button type="button" size="sm" variant="ghost" onClick={() => setRapprochement(!rapprochement)}>Comparer aux relevés</Button>}</div>
    </>}
    {paiement && !p.lectureSeule && <Form p={p} action="facture_payee" id={f.id} fini={() => setPaiement(false)}><Champ titre="Payée le"><input name="date" type="date" defaultValue={p.aujourdHui} max={p.aujourdHui} required /></Champ></Form>}
    {pleinePage && !automatiqueEnCours && !p.lectureSeule && !p.repartitions.some(r=>r.facture_id===f.id && r.statut==="validee") && <details><summary>Corriger les informations de la facture</summary><Form p={p} action="modifier_facture" id={f.id} titre="Enregistrer les corrections">
      <div className={styles.fields}>
      <Champ titre="Référence"><input name="reference" defaultValue={f.reference} required/></Champ>
      <Champ titre="Montant TTC (€)"><input name="total" defaultValue={montantPourSaisie(Number(f.total_cents)/100)} inputMode="decimal" required/></Champ>
      <Champ titre="Début de période"><input name="periode_debut" type="date" defaultValue={f.periode_debut} required/></Champ>
      <Champ titre="Fin de période"><input name="periode_fin" type="date" defaultValue={f.periode_fin} required/></Champ>
      <Champ titre="Consommation facturée"><input name="consommation" inputMode="decimal" defaultValue={f.consommation == null ? "" : nombreAffiche(Number(f.consommation), { useGrouping: false })}/></Champ>
      <Champ titre="Unité"><select name="unite_consommation" defaultValue={f.unite_consommation ?? ""}><option value="">Sans unité</option><option value="m3">m³</option><option value="kwh">kWh</option></select></Champ>
      <Champ titre="Dont frais fixes (€)"><input name="frais_fixes" defaultValue={montantPourSaisie(Number(f.frais_fixes_cents)/100)} inputMode="decimal"/></Champ>
      <Champ titre="Dont frais non récupérables (€)"><input name="frais_gestion" defaultValue={montantPourSaisie(Number(f.frais_gestion_cents)/100)} inputMode="decimal"/></Champ>
      <input type="hidden" name="date_echeance" value={f.date_echeance ?? ""}/>
      </div><p>Le justificatif est conservé. Recalculez la répartition après toute correction.</p>
    </Form></details>}
    {!p.lectureSeule && c.role_payeur !== "locataire" && <SuiviFactureAutomatique org={p.orgId} id={f.id} suivi={suiviAuto}/>}
    {!automatiqueEnCours && (c.role_payeur !== "locataire" || p.repartitions.some(r => r.facture_id === f.id && r.statut === "validee")) && <RepartitionFacture pleinePage={pleinePage} decomptes={p.decomptes} cles={p.cles} bienId={p.bienId} key={`${f.id}:${factureActive===f.id}:${f.periode_debut}:${f.periode_fin}:${f.total_cents}:${f.consommation}`} ouvertInitialement={repartirDirectement || factureActive===f.id} aujourdhui={p.aujourdHui} base={p.base} orgId={p.orgId} factureId={f.id} existante={p.repartitions.find(r => r.facture_id === f.id)} lots={c.lot_id ? p.lots.filter(l => l.id === c.lot_id) : p.lots} baux={p.baux} lectureSeule={p.lectureSeule} categorie={c.categorie} contratLot={c.lot_id !== null} payeeParLocataire={c.role_payeur === "locataire"} compteurs={compteurs} releves={p.releves} demandes={p.demandes.filter(d=>p.liensReleves?.some(l=>l.facture_id===f.id && l.demande_id===d.id))} facture={f}
      reglagesPrecedents={p.factures.filter(x => x.contrat_id === c.id && x.periode_fin < f.periode_fin).map(x => p.repartitions.find(r => r.facture_id === x.id)?.source?.reglages).find(Boolean)} />}
    {rapprochement && <div className={styles.warning}>{bilan ? <><p>Facture : {nombreAffiche(bilan.consommationFacturee)} {comparaison.unite} · relevés : {nombreAffiche(bilan.consommationRelevee)} {comparaison.unite} · écart : {nombreAffiche(bilan.ecart)} {comparaison.unite}</p>{bilan.avertissements.map(a => <p key={a}>{a}</p>)}{!bilan.avertissements.length && <p>Les périodes et les consommations correspondent.</p>}</> : <p>{comparaison.erreur}</p>}</div>}
  </article>;
}

export { Facture as FicheFactureFourniture };
