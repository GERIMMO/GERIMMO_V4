#!/usr/bin/env node
// LIBÉRER UN PORT LOCAL AVANT UNE ÉTAPE DU CONTRÔLE AUTOMATIQUE (29/11/2026).
//
// Plusieurs étapes de `.github/workflows/ci.yml` démarrent chacune l'application sur le port 3100 (Playwright, `webServer`),
// l'une après l'autre. Playwright arrête son serveur en fin d'étape, mais `npm run start` laisse parfois vivre un instant le
// processus `next-server` : l'étape suivante commence alors que le port est encore pris.
//  · Étape « envois admis » (`reuseExistingServer: false`) : refus immédiat, « already used » — échec en une seconde sur
//    `main` le 29/11 (run 46309790952, étape 23), toutes les étapes précédentes vertes.
//  · Étapes à `reuseExistingServer: true` : le serveur mourant est « réutilisé », puis disparaît — échec après deux minutes
//    sur la PR #377 le même jour (run 46302961495, étape 25), vert à la relance sur le même code.
// Ce script attend que chaque port se libère de lui-même ; passé ce délai, il arrête le processus resté à l'écoute (il vient
// d'une étape terminée : chaque étape démarre ses propres serveurs) ; il échoue avec un message clair si le port reste pris.
//
// Usage : node e2e/local/liberer-port.mjs 3100 [55520 …]
// Réglages (millisecondes) : LIBERER_PORT_ATTENTE_MS (15000), LIBERER_PORT_ARRET_MS (5000).
import net from "node:net";
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const HOTES = ["127.0.0.1", "::1"];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Une connexion est-elle acceptée sur ce port (IPv4 ou IPv6 local) ? Un refus, une erreur ou un silence valent « non ». */
export async function portOccupe(port) {
  const essais = await Promise.all(HOTES.map((host) => new Promise((resolve) => {
    const s = net.connect({ port, host });
    const fin = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(1000, () => fin(false));
    s.once("connect", () => fin(true));
    s.once("error", () => fin(false));
  })));
  return essais.some(Boolean);
}

/** Attend que le port soit libre, au plus `delaiMs` ; rend `true` s'il l'est. */
export async function attendreLibre(port, delaiMs) {
  const fin = Date.now() + delaiMs;
  for (;;) {
    if (!(await portOccupe(port))) return true;
    if (Date.now() >= fin) return false;
    await pause(200);
  }
}

/** Les numéros d'inode des sockets en écoute sur ce port (IPv4 et IPv6), lus dans /proc/net/tcp et /proc/net/tcp6. */
function inodesEnEcoute(port) {
  const inodes = new Set();
  for (const fichier of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    let texte;
    try { texte = fs.readFileSync(fichier, "utf8"); } catch { continue; }
    for (const ligne of texte.split("\n").slice(1)) {
      // sl, adresse locale (hexadécimal : adresse:port), adresse distante, état (0A = en écoute), …, inode en dixième colonne.
      const c = ligne.trim().split(/\s+/);
      if (c.length < 10 || c[3] !== "0A") continue;
      if (parseInt(c[1].slice(c[1].lastIndexOf(":") + 1), 16) === port) inodes.add(c[9]);
    }
  }
  return inodes;
}

/**
 * Les processus qui tiennent un socket en écoute sur ce port. Lu dans /proc, sans outil extérieur (ni `ss`, ni `lsof`) :
 * le socket d'écoute est retrouvé par son inode parmi les descripteurs de chaque processus lisible. Hors Linux, ou si rien
 * n'est lisible : aucun, et le script se contente d'attendre.
 */
export function processusALEcoute(port) {
  const inodes = inodesEnEcoute(port);
  if (!inodes.size) return [];
  let noms;
  try { noms = fs.readdirSync("/proc"); } catch { return []; }
  const pids = [];
  for (const nom of noms) {
    if (!/^\d+$/.test(nom)) continue;
    let descripteurs;
    try { descripteurs = fs.readdirSync(`/proc/${nom}/fd`); } catch { continue; }
    for (const fd of descripteurs) {
      let cible;
      try { cible = fs.readlinkSync(`/proc/${nom}/fd/${fd}`); } catch { continue; }
      const m = /^socket:\[(\d+)\]$/.exec(cible);
      if (m && inodes.has(m[1])) { pids.push(Number(nom)); break; }
    }
  }
  // Jamais le processus 1, ni ce script, ni l'étape qui l'a lancé.
  return pids.filter((p) => p > 1 && p !== process.pid && p !== process.ppid);
}

function signaler(pids, signal) {
  for (const pid of pids) { try { process.kill(pid, signal); } catch { /* déjà parti */ } }
}

/**
 * Libère un port : `{ etat: "libre" }` s'il l'était, `{ etat: "libere", ms }` s'il s'est libéré seul,
 * `{ etat: "arrete", pids }` si un processus resté à l'écoute a été arrêté, `{ etat: "occupe", pids }` en cas d'échec.
 */
export async function libererPort(port, { attenteMs = 15_000, arretMs = 5_000 } = {}) {
  if (!(await portOccupe(port))) return { etat: "libre" };
  const debut = Date.now();
  if (await attendreLibre(port, attenteMs)) return { etat: "libere", ms: Date.now() - debut };
  const pids = processusALEcoute(port);
  if (pids.length) {
    signaler(pids, "SIGTERM");
    if (await attendreLibre(port, arretMs)) return { etat: "arrete", pids };
    signaler(pids, "SIGKILL");
    if (await attendreLibre(port, arretMs)) return { etat: "arrete", pids };
  }
  return { etat: "occupe", pids };
}

/** Les ports demandés, ou une erreur : entiers de 1024 à 65535, pour ne jamais viser un service du système. */
export function lirePorts(args) {
  if (!args.length) throw new Error("Aucun port demandé. Usage : node e2e/local/liberer-port.mjs 3100 [55520 …]");
  return args.map((a) => {
    const port = Number(a);
    if (!/^\d+$/.test(a) || !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error(`Port refusé : « ${a} » (entier de 1024 à 65535 attendu).`);
    return port;
  });
}

const reglage = (nom, defaut) => { const v = Number(process.env[nom]); return Number.isFinite(v) && v >= 0 ? v : defaut; };

async function principal() {
  const ports = lirePorts(process.argv.slice(2));
  const options = { attenteMs: reglage("LIBERER_PORT_ATTENTE_MS", 15_000), arretMs: reglage("LIBERER_PORT_ARRET_MS", 5_000) };
  let echec = false;
  for (const port of ports) {
    const r = await libererPort(port, options);
    if (r.etat === "libre") console.log(`Port ${port} : libre.`);
    else if (r.etat === "libere") console.log(`Port ${port} : libéré de lui-même après ${(r.ms / 1000).toFixed(1)} s (serveur de l'étape précédente en cours d'arrêt).`);
    else if (r.etat === "arrete") console.log(`Port ${port} : un serveur de l'étape précédente restait à l'écoute ; processus arrêté (${r.pids.join(", ")}).`);
    else { echec = true; console.error(`Port ${port} : toujours occupé${r.pids.length ? ` par le processus ${r.pids.join(", ")}` : " (processus introuvable)"}. L'étape ne peut pas démarrer son propre serveur.`); }
  }
  if (echec) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
