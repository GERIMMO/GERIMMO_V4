import { test } from "node:test";
import assert from "node:assert/strict";
import { controlerPublication, optionsValides, santeConforme } from "./controle.mjs";
const nouveauSha = "a".repeat(40), ancienSha = "b".repeat(40);
const o = { sha: nouveauSha, deploymentId: "dpl_nouvelle123", ciRunId: "123", repository: "Gerimmo/app", projectId: "prj_gerimmo123", productionOrigin: "https://www.gerimmo.app", publish: true, databaseCompatible: true };
function scenario(modifier = {}) {
  let actuelle = "dpl_ancienne123";
  const appels = [];
  const version = (id) => ({ id, projectId: o.projectId, readyState: "READY", target: "production", url: id === o.deploymentId ? "gerimmo-new.vercel.app" : "gerimmo-old.vercel.app", meta: { githubCommitSha: id === o.deploymentId ? nouveauSha : ancienSha, githubCommitRef: "main" } });
  const p = {
    ci: async () => ({ id: 123, workflow_id: 9, head_sha: nouveauSha, head_branch: "main", head_repository: { full_name: o.repository }, event: "push", status: "completed", conclusion: "success" }),
    workflow: async () => ({ id: 9, path: ".github/workflows/ci.yml" }),
    onMain: async () => true,
    deployment: async id => version(id),
    current: async () => actuelle,
    health: async url => ({ ok: true, base: true, revision: url.includes("old") || (url === o.productionOrigin && actuelle !== o.deploymentId) ? ancienSha : nouveauSha }),
    approvalConfigured: async () => true,
    promote: async id => { appels.push(["promote", id]); actuelle = id; },
    rollback: async id => { appels.push(["rollback", id]); actuelle = id; },
    sleep: async () => {},
    ...modifier,
  };
  return { p, appels, changer: id => { actuelle = id; } };
}
test("révision courte, identifiant injecté et HTTP sont refusés avant appel externe", () => {
  for (const patch of [{ sha: "abc1234" }, { deploymentId: "dpl_x/../../projects" }, { productionOrigin: "http://localhost" }, { publish: true, databaseCompatible: false }]) assert.throws(() => optionsValides({ ...o, ...patch }));
});
test("un contrôle seul ne modifie rien", async () => {
  const s = scenario(); const r = await controlerPublication({ ...o, publish: false }, s.p);
  assert.equal(r.etat, "prete_a_valider"); assert.deepEqual(s.appels, []);
});
test("trois contrôles de production confirment la publication", async () => {
  const s = scenario(); const r = await controlerPublication(o, s.p);
  assert.equal(r.etat, "publiee_verifiee"); assert.deepEqual(s.appels, [["promote", o.deploymentId]]);
});
test("la nouvelle adresse publique est contrôlée pendant la publication", async () => {
  const s = scenario();
  const health = s.p.health;
  const adressesPubliques = [];
  s.p.health = async (url, publicSite) => {
    if (publicSite) adressesPubliques.push(url);
    return health(url);
  };
  const productionOrigin = "https://www.thirahome.fr";
  assert.equal((await controlerPublication({ ...o, productionOrigin }, s.p)).etat, "publiee_verifiee");
  assert.deepEqual(adressesPubliques, [productionOrigin, productionOrigin, productionOrigin]);
});
test("une origine non admise bloque la publication avant toute lecture externe", async () => {
  for (const productionOrigin of ["https://www.thirahome.fr.evil.test", "http://www.thirahome.fr", "https://www.thirahome.fr/", "https://www.thirahome.com"]) {
    let lectures = 0;
    const s = scenario({ ci: async () => { lectures++; return null; } });
    await assert.rejects(() => controlerPublication({ ...o, productionOrigin }, s.p), /L’adresse de production est invalide/);
    assert.equal(lectures, 0);
    assert.deepEqual(s.appels, []);
  }
});
for (const patch of [{ event: "pull_request" }, { head_branch: "feature" }, { head_repository: { full_name: "fork/app" } }, { head_sha: ancienSha }, { workflow_id: 99 }, { conclusion: "failure" }]) {
  test(`CI non fiable refusée : ${JSON.stringify(patch)}`, async () => {
    const s = scenario(); const ci = await s.p.ci(); s.p.ci = async () => ({ ...ci, ...patch });
    assert.equal((await controlerPublication(o, s.p)).etat, "bloquee"); assert.deepEqual(s.appels, []);
  });
}
test("un autre projet ou SHA de déploiement est refusé", async () => {
  for (const patch of [{ projectId: "prj_autre123" }, { meta: { githubCommitSha: ancienSha, githubCommitRef: "main" } }, { url: "vercel.app.pirate.fr" }, { target: "preview" }]) {
    const s = scenario(); const deployment = s.p.deployment; s.p.deployment = async id => ({ ...await deployment(id), ...patch });
    assert.equal((await controlerPublication(o, s.p)).etat, "bloquee"); assert.deepEqual(s.appels, []);
  }
});
test("aucune approbation configurée signifie aucune publication", async () => {
  const s = scenario({ approvalConfigured: async () => false });
  assert.equal((await controlerPublication(o, s.p)).etat, "bloquee"); assert.deepEqual(s.appels, []);
});
test("un changement de production avant promotion annule le geste", async () => {
  const s = scenario(); let lectures = 0; s.p.current = async () => ++lectures === 1 ? "dpl_ancienne123" : "dpl_concurrent123";
  assert.equal((await controlerPublication(o, s.p)).etat, "bloquee"); assert.deepEqual(s.appels, []);
});
test("trois échecs ramènent à la version initiale saine", async () => {
  const s = scenario(); const health = s.p.health;
  s.p.health = async (url, prod) => prod && await s.p.current() === o.deploymentId ? { ok: false } : health(url);
  assert.equal((await controlerPublication(o, s.p)).etat, "retour_verifie");
  assert.deepEqual(s.appels, [["promote", o.deploymentId], ["rollback", "dpl_ancienne123"]]);
});
test("une panne partagée par la version de retour n'entraîne aucun rollback", async () => {
  const s = scenario(); let publiee = false; const promote = s.p.promote, health = s.p.health;
  s.p.promote = async id => { publiee = true; await promote(id); };
  s.p.health = async url => publiee ? { ok: false } : health(url);
  assert.equal((await controlerPublication(o, s.p)).etat, "intervention_requise");
  assert.equal(s.appels.filter(([a]) => a === "rollback").length, 0);
});
test("une publication concurrente est respectée, sans retour forcé", async () => {
  const s = scenario(); s.p.sleep = async () => s.changer("dpl_concurrent123");
  assert.equal((await controlerPublication(o, s.p)).etat, "intervention_requise");
  assert.equal(s.appels.filter(([a]) => a === "rollback").length, 0);
});
test("un délai de réponse perdu n'entraîne pas une seconde promotion", async () => {
  const s = scenario(); const promote = s.p.promote;
  s.p.promote = async id => { await promote(id); throw new Error("timeout"); };
  assert.equal((await controlerPublication(o, s.p)).etat, "publiee_verifiee");
  assert.equal(s.appels.length, 1);
});
test("santé d’une autre révision ou SHA abrégé ne suffit pas", () => {
  assert.equal(santeConforme({ ok: true, base: true, commit: nouveauSha.slice(0, 7) }, nouveauSha), false);
  assert.equal(santeConforme({ ok: true, base: true, revision: ancienSha }, nouveauSha), false);
});
const avant={...o,databaseCompatible:false,forwardOnly:true,transitionSha:ancienSha};
function scenarioAvant(){const s=scenario(),health=s.p.health;s.p.health=async(...a)=>({...await health(...a),maintenance:true});return s;}
test('correction en avant : refuse un ancien SHA inconnu et une fausse compatibilité',()=>{for(const p of [{transitionSha:''},{databaseCompatible:true}])assert.throws(()=>optionsValides({...avant,...p}));});
test('correction en avant : pas de promotion sans maintenance des deux versions',async()=>{const s=scenario();assert.equal((await controlerPublication(avant,s.p)).etat,'bloquee');assert.deepEqual(s.appels,[]);});
test('correction en avant : conserve approbation et révision exacte',async()=>{for(const param of [{transitionSha:'c'.repeat(40)},{}]){const s=scenarioAvant();if(!param.transitionSha)s.p.approvalConfigured=async()=>false;assert.equal((await controlerPublication({...avant,...param},s.p)).etat,'bloquee');assert.deepEqual(s.appels,[]);}});
test('correction en avant : succès sous maintenance',async()=>{const s=scenarioAvant();assert.equal((await controlerPublication(avant,s.p)).etat,'publiee_verifiee');assert.deepEqual(s.appels,[['promote',o.deploymentId]]);});
test('correction en avant : échec de santé sans retour automatique',async()=>{const s=scenarioAvant(),health=s.p.health;s.p.health=async(u,publicSite)=>publicSite?{ok:false}:health(u);assert.equal((await controlerPublication(avant,s.p)).etat,'intervention_requise');assert.deepEqual(s.appels,[['promote',o.deploymentId]]);});
test('correction en avant : réponse de promotion perdue, aucune seconde émission',async()=>{const s=scenarioAvant(),promote=s.p.promote;s.p.promote=async id=>{await promote(id);throw Error('réponse perdue');};assert.equal((await controlerPublication(avant,s.p)).etat,'publiee_verifiee');assert.equal(s.appels.length,1);});

import { approbationGerimmoConforme } from "./controle.mjs";
test("politique administrateur unique : approbateur exact, CI protégée et aucun bypass", () => {
 const e={can_admins_bypass:false,deployment_branch_policy:{protected_branches:true,custom_branch_policies:false},protection_rules:[{type:"required_reviewers",prevent_self_review:false,reviewers:[{type:"User",reviewer:{id:283692152,login:"GERIMMO"}}]}]};
 assert.equal(approbationGerimmoConforme(e),true);
 for(const modifier of [x=>{x.can_admins_bypass=true},x=>{delete x.can_admins_bypass},x=>{x.deployment_branch_policy.protected_branches=false},x=>{x.protection_rules=[]},x=>{x.protection_rules[0].reviewers=[]},x=>{x.protection_rules[0].reviewers[0].reviewer.id=1},x=>{x.protection_rules[0].reviewers.push(x.protection_rules[0].reviewers[0])},x=>{x.protection_rules[0].prevent_self_review=true}]) {
  const copie=structuredClone(e);modifier(copie);assert.equal(approbationGerimmoConforme(copie),false);
 }
 assert.equal(approbationGerimmoConforme(null),false);
});
