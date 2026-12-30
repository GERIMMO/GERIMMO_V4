import { Banknote, Bell, BookOpen, BriefcaseBusiness, CalendarClock, ClipboardCheck, CreditCard, FileCheck2, FileText, Files, House, KeyRound, LayoutDashboard, Megaphone, PanelsTopLeft, TrendingUp, UsersRound, Wallet, Workflow, Wrench, CalendarDays, MessageCircle, ShieldCheck, CircleHelp, Newspaper, Scale, Settings2, ChartNoAxesCombined, Building2, HeartPulse, MapPin, ListChecks, History, HardHat, ChartColumn, Gauge, Star, Sun, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const RUBRIQUES = {
  accueil: { icone: House, ton: "bleu" },
  supervision: { icone: ChartNoAxesCombined, ton: "bleu" },
  entreprise: { icone: Building2, ton: "or" },
  sante: { icone: HeartPulse, ton: "vert" },
  territoire: { icone: MapPin, ton: "vert" },
  suivi: { icone: ListChecks, ton: "violet" },
  profil: { icone: Settings2, ton: "violet" },
  messages: { icone: MessageCircle, ton: "bleu" },
  agenda: { icone: CalendarDays, ton: "violet" },
  // Une carte, comme l'entrée « Abonnement » du menu ; le bouclier reste à la sécurité (audit visuel du 15/12, lot B).
  abonnement: { icone: CreditCard, ton: "violet" },
  aide: { icone: CircleHelp, ton: "bleu" },
  journal: { icone: Newspaper, ton: "or" },
  documents: { icone: Files, ton: "bleu" },
  finances: { icone: Banknote, ton: "bleu" },
  incidents: { icone: Wrench, ton: "or" },
  alertes: { icone: Bell, ton: "or" },
  personnes: { icone: UsersRound, ton: "violet" },
  // La clé des « Biens & locations » du propriétaire et de « Mon logement » du locataire : la maison est celle du
  // tableau de bord (audit visuel du 15/12/2026, lot B).
  lots: { icone: KeyRound, ton: "or" },
  // Rubriques ajoutées le 20/11/2026 : ces écrans empruntaient l'icône d'une rubrique voisine. Le ton reste celui
  // qu'ils portaient ; l'icône est celle du menu quand il en a une (console : bouclier, historique).
  securite: { icone: ShieldCheck, ton: "bleu" },
  historique: { icone: History, ton: "violet" },
  artisans: { icone: HardHat, ton: "or" },
  statistiques: { icone: ChartColumn, ton: "bleu" },
  releves: { icone: Gauge, ton: "or" },
  // Audit visuel du 15/12/2026, lot B : l'icône du titre n'était pas celle du menu qui mène à la page (journal pour les
  // règles, liste pour les évaluations, billet pour les devis…). Chaque rubrique a désormais l'icône de son entrée.
  regles: { icone: Scale, ton: "or" },
  parc: { icone: Building2, ton: "or" },
  compta: { icone: BookOpen, ton: "bleu" },
  mandats: { icone: BriefcaseBusiness, ton: "bleu" },
  administration: { icone: KeyRound, ton: "violet" },
  aujourdhui: { icone: Sun, ton: "bleu" },
  devis: { icone: FileText, ton: "or" },
  evaluations: { icone: Star, ton: "violet" },
  attestations: { icone: FileCheck2, ton: "bleu" },
  // Console de supervision (même audit, lot B) : l'icône du menu n'était pas celle du titre (portefeuille contre
  // graphique pour « Abonnements et finances », mégaphone contre journal pour « Marketing et contenus »…). Chaque
  // rubrique de la console a son entrée ici ; le menu la lit (rubriques-supervision.ts, champ `ecran`). Le ton reste
  // celui que portait la page.
  bureau: { icone: LayoutDashboard, ton: "violet" },
  decisions: { icone: ClipboardCheck, ton: "violet" },
  "comptes-rendus": { icone: BookOpen, ton: "violet" },
  dossiers: { icone: Files, ton: "violet" },
  produit: { icone: PanelsTopLeft, ton: "violet" },
  abonnements: { icone: Wallet, ton: "bleu" },
  marketing: { icone: Megaphone, ton: "or" },
  commercial: { icone: TrendingUp, ton: "vert" },
  automatismes: { icone: Workflow, ton: "violet" },
  relais: { icone: CalendarClock, ton: "violet" },
} as const;

export type RubriqueEcran = keyof typeof RUBRIQUES;

/** L'icône d'une rubrique, pour un menu qui mène à ses écrans : la même que celle de leur titre. */
export function iconeRubrique(rubrique: RubriqueEcran): LucideIcon {
  return RUBRIQUES[rubrique].icone;
}

/** Même repère de rubrique, sans remplacer les actions ou la navigation de la page. */
export function TitreEcran({ rubrique, children, id, tabIndex }: {
  rubrique: RubriqueEcran; children: ReactNode; id?: string; tabIndex?: number;
}) {
  // Maquette validée le 30/12/2026 : le titre se lit seul dans le bandeau de page. L'icône de la rubrique reste celle du
  // menu (iconeRubrique) ; le ton est gardé pour les cartes qui suivent.
  return <div className="titre-ecran" data-ton={RUBRIQUES[rubrique].ton}>
    <h1 id={id} tabIndex={tabIndex}>{children}</h1>
  </div>;
}

export function LegendeChamps() {
  return <p className="legende-champs">Les champs marqués * sont obligatoires.</p>;
}
