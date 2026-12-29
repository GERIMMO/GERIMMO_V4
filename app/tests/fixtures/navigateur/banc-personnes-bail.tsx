import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PersonnesBail, type PersonneBail } from "../../../src/app/agence/[orgId]/baux/[bailId]/personnes-bail";
const proprietaire: PersonneBail = {
  id: "proprietaire", nom: "Bailleur exemple", prenom: null, qualite: "Personne morale",
  email: "bailleur@example.test", telephone: "", date_naissance: null, commune_naissance: null,
  address_line1: "1 rue Exemple", postal_code: "86000", city: "Poitiers", archived_at: null,
};
const principal: PersonneBail = { ...proprietaire, id:"principal", nom:"Durand", prenom:"Camille", qualite:"Personne physique", email:"camille@example.test", date_naissance:"1990-02-03", commune_naissance:"Lyon", address_line1:"18 rue des Acacias", postal_code:"69003", city:"Lyon" };
const existante: PersonneBail = { ...principal, id:"existante", nom:"Leroy", prenom:"Hélène", email:"helene@example.test", telephone:"0601020304" };
const autre: PersonneBail = { ...principal, id:"autre", nom:"Martin", prenom:"Sam", email:"sam@example.test" };
const scenario = new URLSearchParams(window.location.search).get("scenario");
const colocationMineur = scenario === "mineur_colocation";
const colocation = scenario === "colocation" || scenario === "colocation_plusieurs" || colocationMineur;
const mineur = { ...existante, date_naissance: "2008-12-30" };
const anniversaire = { ...principal, date_naissance: "2008-12-29" };
const naissanceInconnue = { ...autre, date_naissance: null };
const annuaire = scenario === "mineur" || colocationMineur
  ? [proprietaire, anniversaire, mineur, naissanceInconnue]
  : [proprietaire, principal, existante, autre];
// Audit du 01/12/2026 : retour de la création d'une fiche dans « Personnes » (fiche proposée), locataire déjà en place
// (adresse du logement proposée) et lien vers la création complète.
const propositions: Record<string, { id: string; role: "locataire" | "garant" }> = {
  proposee: { id: autre.id, role: "locataire" }, proposee_garant: { id: existante.id, role: "garant" }, proposee_changement: { id: autre.id, role: "locataire" },
};
const enPlace = scenario === "en_place";
declare global { interface Window { __personnesBailEnvois: Record<string, string>[]; __personnesBailEchecCreation: number } }
window.__personnesBailEnvois = [];
window.__personnesBailEchecCreation = 0;
createRoot(document.getElementById("racine")!).render(<StrictMode><PersonnesBail
  orgId="org" bailId="bail" personnes={scenario && !enPlace ? annuaire : [proprietaire]} detentions={[{ id: "detention", person_id: proprietaire.id, quote_part: 100, date_debut: "2026-01-01" }]}
  participants={scenario === "colocation_plusieurs" || colocationMineur ? [{id:"participant",person_id:colocationMineur ? mineur.id : autre.id,role:"colocataire",garant_de:null}] : []} principalId={colocation || scenario === "proposee_changement" ? principal.id : null} personneConnecteeId={proprietaire.id} colocation={colocation} proprietairesHref="/proprietaires"
  proposee={scenario ? propositions[scenario] ?? null : null}
  adresseLogement={enPlace ? { address_line1: "9 rue des Acacias", postal_code: "69003", city: "Lyon" } : null}
  creationHrefs={{ locataire: "/agence/org/personnes?retourBail=bail&retourEtape=2&role=locataire#creer-fiche", garant: "/agence/org/personnes?retourBail=bail&retourEtape=2&role=garant#creer-fiche" }}
/></StrictMode>);
