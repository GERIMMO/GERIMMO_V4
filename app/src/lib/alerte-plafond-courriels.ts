import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { empreinteCourriel } from "./courriels-durables";
import { envoyerEmail } from "./email";
import { echapperMarque } from "./marque-organisation";
import { MARQUE } from "./marque";
import { adressesRelaisDuServeur } from "./relais-alerte-reglage";
import { adresseDuSite } from "./site";

function jourDeParis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(maintenant);
}

/**
 * Mission Thira, phase 3 : un espace vient d'atteindre son plafond d'e-mails du jour (une seule fois par espace et par
 * jour, garanti par la base). Trace au journal technique, puis alerte e-mail aux adresses du relais (GERIMMO_RELAIS_EMAILS,
 * le canal d'alerte du superviseur ; aucune adresse dans le code). Sans coordonnée du client ni contenu d'e-mail :
 * l'alerte renvoie à la console, qui montre l'espace et le nombre de messages retenus.
 *
 * Canal : l'alerte de direction de catégorie « contrat », la seule dont la preuve ne demande qu'un identifiant et un
 * destinataire superviseur actif (en créer une nouvelle demanderait de réécrire la fonction de vérification de la base).
 */
export async function alerterPlafondCourriels(
  db: SupabaseClient,
  organisationId: string,
  options: { adresses?: string[]; maintenant?: Date } = {}
): Promise<number> {
  const jour = jourDeParis(options.maintenant);
  const trace = await db.from("tech_log").insert({ evenement: "plafond_courriels_atteint", details: { organisation: organisationId, jour } });
  if (trace.error) console.error("[plafond_courriels_atteint] trace non écrite :", trace.error.message.slice(0, 200));
  const adresses = options.adresses ?? adressesRelaisDuServeur().valides;
  const site = adresseDuSite() || "";
  const html =
    `<p>Un espace a atteint aujourd’hui son plafond d’e-mails. Les e-mails suivants sont gardés et repartiront seuls ` +
    `dès que le plafond le permettra, en général demain. Rien n’est perdu.</p>` +
    `<p>Pour voir l’espace concerné ou relever le plafond : <a href="${echapperMarque(site)}/admin/parametres#garde-fous">` +
    `Console ${echapperMarque(MARQUE.nom)} › Paramètres › Garde-fous</a>.</p>`;
  let envoyees = 0;
  for (const to of adresses) {
    const r = await envoyerEmail({
      circuit: "lib/alerte-plafond-courriels",
      to,
      subject: `${MARQUE.nom} — plafond d’e-mails atteint par un espace`,
      html,
      contexteMetier: { type: "alerte_direction", categorie: "contrat", id: empreinteCourriel(`plafond-courriels:${organisationId}:${jour}`) },
      cleIdempotence: `plafond-courriels-${organisationId}-${jour}-${to.trim().toLowerCase()}`,
    }).catch(() => ({ erreur: "envoi interrompu" }));
    if (!r.erreur) envoyees += 1;
  }
  return envoyees;
}
