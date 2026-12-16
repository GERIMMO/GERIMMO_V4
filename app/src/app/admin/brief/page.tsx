import { InfoContextuelle } from "@/components/info-contextuelle";
import { SuiviTraitements } from "../sante/suivi-traitements";
import type { ReactNode } from "react";
import { ConsoleSection } from "@/components/console-section";
import type { FinancialSnapshot } from "@/lib/finances-supervision";
import { AccueilDirigeant } from "./aujourdhui";
import {lireEditeur} from '@/lib/editeur-serveur';
import { SuiviDecisions } from "./suivi-decisions";
import { chargerFaitsDirection } from "@/lib/faits-direction";
import { ListeEquipes } from "./liste-equipes";
import { FaitsDeDirection } from "./faits-direction";
import { TitreEcran } from "@/components/titre-ecran";
import { ValeurVivante } from "@/components/valeur-vivante";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { etatIA, iaUtilisable } from "@/lib/etat-ia";
import { faitsManquants } from "@/lib/editeur";
import { chargerDecisionsAttendues } from "@/lib/decisions-attendues";
import { lirePassagesRelais, suivreAlerteQuotidienne } from "@/lib/relais-alerte-suivi";
import { BandeauAlerteQuotidienne } from "@/components/bandeau-alerte-quotidienne";
import { EQUIPES, estEquipe, missionsDeLEquipe, type Equipe } from "@/lib/missions";
import { jourDuPoint } from "@/lib/point-du-matin";
import { formaterDateHeureParis, NOTE_FUSEAU } from "@/lib/heure-paris";
import { BoutonBriefIA } from "./bouton-ia";
import { FileDecisions } from "./file-decisions";
import { PreparerPoint } from "./preparer-point";
import { dateLongue, lirePoints, type PointLu } from "./lecture";
import { ArrowRight, CalendarDays, ClipboardCheck, FileText, Users, PenLine, Compass, Building2, Wallet, Wrench, ShieldCheck, Megaphone, Map as Carte, HeartPulse, History, ChevronDown, Settings2, ArrowUpRight } from "lucide-react";
import styles from "./accueil.module.css";
import { MARQUE } from "@/lib/marque";

// Trois vues partageant les mêmes sources et actions de supervision.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ vue?: string; pageDecisions?:string; etatDecision?:string; categorie?:string }> }) {
  const { vue } = await searchParams;
  return { title: vue === "decisions" ? "Décisions à prendre" : vue === "equipes" ? "Équipes et comptes rendus" : "Aujourd’hui" };
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const ICONES_EQUIPES = { exploitation: Building2, finance: Wallet, incidents: Wrench, conformite: ShieldCheck, marketing: Megaphone, territoire: Carte, qualite: HeartPulse };

// 25/09 (audit C1, C2, C3, C7, C31) : UN écran de début de journée. En tête, ce
// qui attend une décision, avec ses boutons ; puis chaque équipe avec son
// dernier passage (heure de Paris), ses résultats et ce qu'elle soumet ; puis
// les jours précédents. La stratégie et les compteurs sans décision n'y sont
// plus.
export default async function PageBrief({ searchParams }: { searchParams: Promise<{ jour?: string; equipe?: string; vue?: string; pageDecisions?:string; etatDecision?:string; categorie?:string }> }) {
  const p = await searchParams;
  const vue = p.vue === "decisions" || p.vue === "equipes" ? p.vue : "bureau";
  const titre = vue === "decisions" ? "Décisions à prendre" : vue === "equipes" ? "Équipes et comptes rendus" : "Aujourd’hui";
  const aujourdhui = jourDuPoint();
  const jour = p.jour && /^\d{4}-\d{2}-\d{2}$/.test(p.jour) ? p.jour : aujourdhui;
  const filtreEquipe: Equipe | undefined = p.equipe && estEquipe(p.equipe) ? p.equipe : undefined;
  const supabase = await createClient();
  // Interrupteur IA (22/11/2026) : l'analyse n'est proposée que si l'IA est activée ET reliée. Le mode pilote ne
  // retient pas cet appel (il ne transmet que huit compteurs) : l'état se lit hors verrou pilote, comme l'action.
  const analyseIAProposee = vue === "bureau" && iaUtilisable(await etatIA(supabase, process.env, { verrouPilote: false }));
  const depuis = new Date(`${aujourdhui}T12:00:00Z`); depuis.setDate(depuis.getDate() - 14);
  const identite=await lireEditeur();
  const [duJour, historique, decisions, faits, finance, assistance, passagesRelais] = await Promise.all([
    lirePoints(supabase, { jour, limite: 20 }),
    lirePoints(supabase, { depuis: depuis.toISOString().slice(0, 10), equipe: filtreEquipe, limite: 120 }),
    // Le même calcul que la barre haute et l'accueil (lib/decisions-attendues.ts) :
    // il porte AUSSI la liste affichée sous « À décider » (audit console 27/09).
    chargerDecisionsAttendues(supabase, process.env, faitsManquants(identite.indisponible?{}:identite.editeur).length),
    chargerFaitsDirection(supabase, jour),
    vue === "bureau" ? supabase.rpc("supervision_finances") : Promise.resolve({ data: null, error: null }),
    vue === "bureau" ? supabase.from("retours_utilisateurs").select("id", { count: "exact", head: true }).neq("nature", "idee").in("etat", ["nouveau", "en_examen", "en_cours"]) : Promise.resolve({ count: null, error: null }),
    // Incident du 12 au 19/11 : l'alerte e-mail de 5 h n'est plus le seul signal de son propre échec.
    lirePassagesRelais(supabase),
  ]);

  const lectureFinance = finance.data as FinancialSnapshot | null;
  const snapshotFinance = !finance.error && lectureFinance && Array.isArray(lectureFinance.organisations) && Number.isFinite(lectureFinance.total) ? lectureFinance : null;
  const points = duJour.points ?? [];
  const estAujourdhui = jour === aujourdhui;
  // Historique : les jours précédents, un rang par point ; le jour affiché est exclu.
  const jours = new Map<string, PointLu[]>();
  for (const pt of historique.points ?? []) { if (pt.jour === jour) continue; jours.set(pt.jour, [...(jours.get(pt.jour) ?? []), pt]); }

  // « À décider » liste ce que les files attendent MAINTENANT, point préparé ou
  // non ; le point d'aujourd'hui fournit les gestes en un clic quand il porte
  // la décision. Le chiffre de la puce est le nombre de rangs listés.
  const duPoint = new Map((estAujourdhui ? points : []).flatMap((pt) => pt.decisions.filter((d) => d.statut === "en_attente").map((d) => [d.cle, d] as const)));
  const lecturesEnEchec = decisions.indisponibles.length;

  const lienJour = (j: string, e?: Equipe) => `/admin/brief?${new URLSearchParams({ ...(vue !== "bureau" ? { vue } : {}), ...(j !== aujourdhui ? { jour: j } : {}), ...(e ? { equipe: e } : {}) }).toString()}`.replace(/\?$/, "");
  const dernierPassage = (pt: PointLu) => pt.contenu.passages.map((x) => x.debut).sort().at(-1) ?? null;

  return (
    <main className={styles.page} data-vue={vue}>
      <header className={styles.hero}>
        <div className={styles.heroIntro}>
          <div className="flex flex-wrap items-center gap-x-1">
            <TitreEcran rubrique={vue === "decisions" ? "decisions" : vue === "equipes" ? "comptes-rendus" : "bureau"}>{vue === "bureau" && !estAujourdhui ? "Bureau de direction" : titre}</TitreEcran>
            <InfoContextuelle libelle={vue === "decisions" ? "Comprendre l’ordre des décisions" : vue === "equipes" ? "Lire les comptes rendus d’équipe" : "Comprendre la vue d’ensemble"}>
              {vue === "decisions" ? "Les problèmes passent en premier, avant les accords à donner et les contenus à relire." : vue === "equipes" ? "Chaque compte rendu rassemble les résultats, les difficultés et les décisions attendues de l’équipe." : "Le nombre d’espaces clients compte les organisations. Ouvrez un indicateur pour consulter sa liste. Les dates des contrôles sont disponibles dans « Santé et connexions »."}
            </InfoContextuelle>
          </div>
        </div>
        <div className={styles.heroRight}>
          <span className={styles.date}><CalendarDays size={15} aria-hidden="true" />{dateLongue(jour)}</span>
          <div className={styles.heroActions}>
            {vue === "bureau" && estAujourdhui && <PreparerPoint libelle={points.length > 0 ? "Actualiser" : "Préparer le point"} />}
            {vue !== "bureau" && <Link href="/admin/consignes" className="btn-or"><PenLine size={16} aria-hidden="true" />Donner une consigne</Link>}
          </div>
        </div>
      </header>
      <BandeauAlerteQuotidienne suivi={suivreAlerteQuotidienne(passagesRelais)} />
      {duJour.erreur && <p role="alert" className="err mb-5">Le point du matin est indisponible. Aucun état ne peut être confirmé.</p>}
      {vue === "bureau" && historique.erreur && <p role="alert" className="err mb-5">L’historique des comptes rendus est indisponible. Les données du jour restent distinctes de cette erreur.</p>}
      {lecturesEnEchec > 0 && <p role="alert" className="err mb-5">{pluriel(lecturesEnEchec, "lecture")} de cette page {lecturesEnEchec > 1 ? "ont" : "a"} échoué : ce qui manque n’est pas un zéro.</p>}
      {vue === "bureau" && estAujourdhui && <AccueilDirigeant finance={snapshotFinance} assistance={!assistance.error && typeof assistance.count === "number" ? assistance.count : null} decisions={decisions} aujourd={aujourdhui} faits={faits.snapshot} erreurFaits={faits.erreur} echecsEquipes={points.reduce((n, p) => n + p.contenu.echecs.length, 0)} />}
      {vue === "bureau" && estAujourdhui && <SuiviTraitements db={supabase} />}
      <DetailsAccueil actif={vue === "bureau" && estAujourdhui} ouverte={Boolean(p.jour || p.equipe)}>
      {vue === "bureau" && <nav className={styles.overview} aria-label="Repères du jour">
        <Link href="/admin/brief?vue=decisions" className={styles.metric} data-tone="ambre"><span className={styles.icon}><ClipboardCheck size={21} aria-hidden="true" /></span><span><strong><ValeurVivante valeur={lecturesEnEchec ? "À vérifier" : decisions.total}>{lecturesEnEchec ? "À vérifier" : decisions.total}</ValeurVivante></strong><small>Sujets à traiter</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
        <Link href="/admin/brief?vue=equipes" className={styles.metric} data-tone="bleu"><span className={styles.icon}><Users size={21} aria-hidden="true" /></span><span><strong>{Object.keys(EQUIPES).length}</strong><small>Équipes à votre service</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
        <Link href="/admin/brief?vue=equipes" className={styles.metric} data-tone="vert"><span className={styles.icon}><FileText size={21} aria-hidden="true" /></span><span><strong><ValeurVivante valeur={duJour.erreur ? "Indisponibles" : points.length ? points.filter(pt => pt.statut === "a_lire").length : "À préparer"}>{duJour.erreur ? "Indisponibles" : points.length ? points.filter(pt => pt.statut === "a_lire").length : "À préparer"}</ValeurVivante></strong><small>Comptes rendus à lire{points.length > 0 ? ` · ${points.length} disponibles` : ""}</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
      </nav>}

      <div className={styles.workspace} data-vue={vue}>
      {vue !== "equipes" && <div className={styles.priorities}>
      {/* ── Ce qui attend une décision, en premier ─────────────────────── */}
      <section className={`${styles.section} ${styles.decisions}`} id="a-decider">
        <div className="entete-carte mb-3">
          <div className="flex flex-wrap items-center gap-x-1">
            <h2 className="font-heading text-[length:var(--pas-section)] text-[var(--encre)]">Demandes à examiner</h2>
            <InfoContextuelle libelle="Examiner les demandes">{vue === "bureau" ? "Ouvrez une catégorie pour retrouver ses demandes." : "Ouvrez une demande pour lire son détail avant de décider."}</InfoContextuelle>
          </div>
          <span className={`puce ${decisions.total > 0 || lecturesEnEchec ? "puce-prep" : "puce-grise"}`}>{lecturesEnEchec ? "À vérifier" : decisions.total > 0 ? `${decisions.total} en attente` : "À jour"}</span>
        </div>
        <FileDecisions key={`${vue}:${p.categorie ?? "tout"}`} decisions={decisions.decisions} signaux={decisions.signaux} reserve={decisions.reserve}
          cartes={[...duPoint.values()]} vue={vue} categorie={p.categorie} indisponible={lecturesEnEchec > 0} />
      </section>
      {vue === "decisions" && <details className={styles.section} open={Boolean(p.pageDecisions || p.etatDecision)}><summary className="cursor-pointer font-semibold">Historique des décisions</summary><div className="mt-4"><SuiviDecisions page={p.pageDecisions} etat={p.etatDecision}/></div></details>}
      {vue === "bureau" && <aside className={styles.directorTools} aria-label="Commandes du dirigeant">
        <div className={styles.commandPanel}>
          <h2>Poste de commande</h2>
          <p>Les bons accès pour orienter {MARQUE.nom}.</p>
          <nav aria-label="Actions du dirigeant">
            <Link href="/admin/consignes"><PenLine size={19} aria-hidden="true" /><span><strong>Donner une consigne</strong><small>Fixer le cap et les limites</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <Link href="/admin/equipes"><Settings2 size={19} aria-hidden="true" /><span><strong>Régler les automatismes</strong><small>Superviser les tâches</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
            <Link href="/admin/sante"><HeartPulse size={19} aria-hidden="true" /><span><strong>Vérifier le service</strong><small>Connexions et traitements</small></span><ArrowUpRight size={16} aria-hidden="true" /></Link>
          </nav>
        </div>
        <section className={styles.relay} aria-labelledby="relais-titre">
          <Compass size={25} aria-hidden="true" />
          <h2 id="relais-titre">Vacances et relais</h2>
          <p>Préparez votre relais, définissez les limites et gardez les décisions importantes.</p>
          <Link href="/admin/relais">Préparer mon absence <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </section>
      </aside>}
      </div>}

      {/* ── Les équipes : dernier passage, résultats, à valider ─────────── */}
      {vue !== "decisions" && <section className={styles.teams} id="equipes">
        <div className={styles.sectionHeader}>
          <div>
          <h2 className="font-heading text-[length:var(--pas-section)] text-[var(--encre)]">Vos équipes</h2>
          <p className={styles.sectionDescription}>Les comptes rendus arrivent ici. Ouvrez une équipe pour faire le point.</p>
          </div>
          {vue === "bureau" ? <Link className={styles.textLink} href="/admin/brief?vue=equipes">Tous les comptes rendus <ArrowRight size={15} aria-hidden="true" /></Link> : estAujourdhui && points.length > 0 && <PreparerPoint libelle="Actualiser le point" />}
        </div>
        {!duJour.erreur && points.length === 0 && (
          <div className="vide-guide">
            <p className="titre">{estAujourdhui ? "Le point de ce matin n’est pas encore préparé." : "Aucun point ce jour-là."}</p>
            <p className="explication">Il s’assemble automatiquement à la fin de chaque passage de nuit.{estAujourdhui ? " Vous pouvez le préparer maintenant à partir des données du moment." : ""}</p>
            {estAujourdhui && <div className="geste"><PreparerPoint /></div>}
          </div>
        )}
        {!duJour.erreur && points.length === 0 && <div className={styles.teamDirectory}>
          {(Object.keys(EQUIPES) as Equipe[]).map(e => {
            const Icone = ICONES_EQUIPES[e];
            return <Link key={e} href={EQUIPES[e].page}><span className={styles.teamIcon}><Icone size={18} aria-hidden="true" /></span><span>{EQUIPES[e].nom}</span><ArrowRight size={15} aria-hidden="true" /></Link>;
          })}
        </div>}
        {points.length > 0 && <ListeEquipes rapports={points.map(pt => {
          const attente = estAujourdhui && !lecturesEnEchec ? decisions.decisions.filter(d => d.equipe === pt.equipe).length : pt.decisions.filter(d => d.statut === "en_attente").length;
          const passage = dernierPassage(pt);
          return { id: pt.id, equipe: pt.equipe, nom: pt.nom, href: `/admin/brief/${pt.equipe}${estAujourdhui ? "" : `?jour=${jour}`}`, nonLu: pt.statut === "a_lire", attente, echecs: pt.contenu.echecs.length, resultats: pt.contenu.realisations.length,
            passage: passage ? `Dernier passage : ${formaterDateHeureParis(passage)}` : missionsDeLEquipe(pt.equipe).length === 0 ? "Décisions uniquement · aucun passage planifié" : "Aucun passage dans les dernières 24 h",
            bilanVide: !passage && pt.contenu.realisations.length === 0 && attente === 0 && pt.contenu.echecs.length === 0 };
        })} />}
        <div className={styles.teamsFooter}><span>{NOTE_FUSEAU}</span><Link href="/admin/equipes">Tâches automatiques <ArrowRight size={14} aria-hidden="true" /></Link></div>
      </section>}
      </div>

      {vue === "bureau" && <div className={styles.facts}><FaitsDeDirection snapshot={faits.snapshot} erreur={faits.erreur} /></div>}

      {/* ── Jours précédents ───────────────────────────────────────────── */}
      {vue !== "decisions" && <details className={styles.history} open={historique.erreur || Boolean(filtreEquipe) || !estAujourdhui}>
        <summary><History size={19} aria-hidden="true" /><h2>Jours précédents</h2><span>Les 14 derniers jours</span><ChevronDown size={18} className={styles.chevron} aria-hidden="true" /></summary>
        <div className={styles.historyContent}>
        {jours.size > 0 || filtreEquipe ? (
          <nav aria-label="Filtrer l’historique par équipe" className="mb-4 flex flex-wrap gap-2">
            <Link href={lienJour(jour)} className={`filtre${!filtreEquipe ? " actif" : ""}`}>Toutes les équipes</Link>
            {(Object.keys(EQUIPES) as Equipe[]).map((e) => <Link key={e} href={lienJour(jour, e)} className={`filtre${filtreEquipe === e ? " actif" : ""}`}>{EQUIPES[e].nom}</Link>)}
          </nav>
        ) : null}
        {historique.erreur ? <p role="alert" className="err">L’historique est indisponible.</p> : jours.size === 0 ? <p className="text-muted-foreground">Aucun autre point sur les quatorze derniers jours{filtreEquipe ? " pour cette équipe" : ""}.</p> : (
          <div className="colonne-liste">
            {[...jours.entries()].map(([j, pts]) => pts.map((pt) => {
              const attente = pt.decisions.filter((d) => d.statut === "en_attente").length;
              return (
                <Link key={pt.id} href={`/admin/brief/${pt.equipe}?jour=${j}`} className="rang w-full">
                  <div className="min-w-0 flex-1"><b>{dateLongue(j)} · {pt.nom}</b><br /><small>{pluriel(pt.contenu.realisations.length, "résultat")} · {pluriel(pt.contenu.echecs.length, "échec")} · {pluriel(pt.decisions.length, "décision")}{attente > 0 ? ` (${attente} en attente)` : ""} · {pt.statut === "lu" ? "lu" : "non lu"}</small></div>
                  <span className="lien-discret">Détail →</span>
                </Link>
              );
            }))}
          </div>
        )}
        </div>
      </details>}

      {/* L'analyse IA n'apparaît que si le service est relié (audit C31) et activé (interrupteur IA, 22/11) :
          annoncer une fonction inactive n'aide aucune décision. Le point du matin, lui, se calcule sans IA. */}
      {analyseIAProposee && (
        <section className="section-ecran"><BoutonBriefIA disponible /></section>
      )}
      </DetailsAccueil>
    </main>
  );
}

function DetailsAccueil({ actif, ouverte, children }: { actif: boolean; ouverte: boolean; children: ReactNode }) {
  return actif ? <ConsoleSection titre="Détails" description="Comptes rendus, indicateurs détaillés et outils de direction" icone="sante" ouverte={ouverte}>{children}</ConsoleSection> : <>{children}</>;
}
