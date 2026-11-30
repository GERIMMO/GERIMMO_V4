// Tests de `liberer-port.mjs` (node --test, sans dépendance ni réseau extérieur) : des serveurs fictifs sur des ports
// locaux tirés au hasard jouent le rôle du serveur d'application qu'une étape du contrôle automatique laisse derrière elle.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { libererPort, lirePorts, portOccupe, processusALEcoute } from "./liberer-port.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "liberer-port.mjs");

/** Un port local libre, choisi par le système. */
async function portLibre() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

/**
 * Un processus qui écoute sur `port`, jusqu'à ce qu'on l'arrête. `fermerDans(ms)` lui demande de s'arrêter seul après ce
 * délai : le compte à rebours part de la demande, pas du démarrage, pour que le test ne dépende pas de la vitesse de la machine.
 */
async function serveurFictif(port) {
  const code = `const s=require("node:net").createServer(c=>c.end()).listen(${port},"127.0.0.1",()=>console.log("pret"));process.stdin.once("data",d=>setTimeout(()=>s.close(()=>process.exit(0)),Number(String(d))));`;
  const enfant = spawn(process.execPath, ["-e", code], { stdio: ["pipe", "pipe", "ignore"] });
  const fin = new Promise((resolve) => enfant.once("exit", (codeSortie, signal) => resolve({ codeSortie, signal })));
  await new Promise((resolve, reject) => { enfant.stdout.once("data", resolve); enfant.once("exit", () => reject(new Error("le serveur fictif n'a pas démarré"))); });
  const fermerDans = (ms) => new Promise((resolve) => enfant.stdin.write(`${ms}\n`, resolve));
  return { enfant, fin, fermerDans };
}

test("port libre : rien à attendre, rien à arrêter", async () => {
  const port = await portLibre();
  assert.equal(await portOccupe(port), false);
  assert.deepEqual(await libererPort(port, { attenteMs: 2_000, arretMs: 1_000 }), { etat: "libre" });
});

test("serveur en cours d'arrêt : le script attend qu'il parte de lui-même, sans l'arrêter", async () => {
  const port = await portLibre();
  const { fin, fermerDans } = await serveurFictif(port);
  assert.equal(await portOccupe(port), true);
  await fermerDans(500);
  const r = await libererPort(port, { attenteMs: 10_000, arretMs: 1_000 });
  assert.equal(r.etat, "libere");
  assert.ok(r.ms < 10_000, `durée inattendue : ${r.ms} ms`);
  // Sorti de lui-même (code 0), pas sur un signal.
  assert.deepEqual(await fin, { codeSortie: 0, signal: null });
  assert.equal(await portOccupe(port), false);
});

test("serveur resté à l'écoute : passé le délai, il est arrêté et le port est libre", async (t) => {
  const port = await portLibre();
  const { enfant, fin } = await serveurFictif(port);
  t.after(() => { try { enfant.kill("SIGKILL"); } catch { /* déjà arrêté */ } });
  if (process.platform !== "linux") { t.skip("la recherche du processus passe par /proc (Linux, comme le contrôle automatique)"); return; }
  assert.deepEqual(processusALEcoute(port), [enfant.pid]);
  const r = await libererPort(port, { attenteMs: 300, arretMs: 3_000 });
  assert.deepEqual(r, { etat: "arrete", pids: [enfant.pid] });
  assert.equal((await fin).signal, "SIGTERM");
  assert.equal(await portOccupe(port), false);
});

test("en ligne de commande : plusieurs ports, un message par port, code 0", async () => {
  const [a, b] = [await portLibre(), await portLibre()];
  const { fin, fermerDans } = await serveurFictif(b);
  await fermerDans(1_500);
  const enfant = spawn(process.execPath, [SCRIPT, String(a), String(b)], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LIBERER_PORT_ATTENTE_MS: "10000" } });
  let sortie = "", erreurs = "";
  enfant.stdout.on("data", (d) => { sortie += d; }); enfant.stderr.on("data", (d) => { erreurs += d; });
  const code = await new Promise((resolve) => enfant.once("exit", resolve));
  assert.equal(code, 0, erreurs);
  assert.match(sortie, new RegExp(`Port ${a} : libre\\.`));
  assert.match(sortie, new RegExp(`Port ${b} : libéré de lui-même après \\d+\\.\\d s`));
  assert.deepEqual(await fin, { codeSortie: 0, signal: null });
});

test("ports refusés : absents, mal formés ou réservés au système ; le script s'arrête sans rien toucher", () => {
  assert.deepEqual(lirePorts(["3100", "55520"]), [3100, 55520]);
  for (const faux of [[], ["80"], ["22"], ["3100;rm"], ["-1"], ["70000"], ["3100.5"], [""]]) assert.throws(() => lirePorts(faux), /Port refusé|Aucun port demandé/);
  const r = spawnSync(process.execPath, [SCRIPT, "80"], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Port refusé : « 80 »/);
});
