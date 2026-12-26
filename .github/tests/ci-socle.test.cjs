const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const yaml = require('../../app/node_modules/js-yaml')
const { jobs } = yaml.load(readFileSync(resolve(__dirname, '../workflows/ci.yml'), 'utf8'))
const { selection, preuveContrat, couvertureDomaines, verifierMigrations, verifierResultats, verifierParcours, fichiersModifies, testerParcours } = require('../../app/scripts/tests/ci-socle.mjs')
const controles = ['qualite', 'compilation', 'domaines']
const recette = 'tests/domaines/01-location/recette-paiement.test.ts'
const restauration = 'tests/exercice-restauration.test.ts'
const base = ['tests/socle.test.ts', 'tests/retours-atomicite.test.ts', recette, restauration,
  'tests/jour-de-paris-migrations-rejeu.test.ts',
  'tests/jour-de-paris-suite-migrations-rejeu.test.ts']

test('une restauration absente ou ignorée bloque le contrôle obligatoire', () => {
  const etape = jobs.verifier.steps.find(s => s.name.includes('exercice-restauration.test.ts='))
  assert.equal(etape.env.RESTAURATION, '${{ needs.domaines.outputs.restauration }}')
  assert.equal(jobs.domaines.outputs.restauration, '${{ steps.selection.outputs.restauration }}')
  assert.ok(etape.run.includes('"$RESTAURATION" =~ ^[1-9][0-9]*$'))
  const rapport = (title, status) => ({ testResults: [{
    name: resolve(__dirname, '../../app', restauration), assertionResults: [{ title, status }],
  }] })
  const titre = "restaure la base locale à l'identique, droits compris, sans rouvrir une fonction à anon"
  assert.equal(verifierResultats([restauration], rapport(titre, 'passed')).total, 1)
  assert.throws(() => verifierResultats([restauration], rapport(titre, 'pending')), /ignoré/)
  assert.throws(() => verifierResultats([restauration], rapport('seul le garde est joué', 'passed')), /Restauration/)
})
const exemples = [
  'app/tests/domaines/01-location/loyers.test.ts',
  'app/tests/domaines/02-agences/portefeuille.test.ts',
  'app/e2e/domaines/01-location/loyers.spec.ts',
  'app/tests/domaines/07-incidents/creer.test.ts',
  'app/tests/domaines/07-incidents/donnees.ts',
]

test('une demande de domaine exécute ses tests et parcours, ainsi que le socle', () => {
  for (const chemin of ['app/src/domaines/01-location/saisie.tsx', exemples[0],
    exemples[2], 'docs/domaines/01-gestion-locative/SPEC.md']) {
    assert.deepEqual(selection([chemin], exemples), {
      tests: [...base, exemples[0].slice(4)], parcours: ['domaines/01-location/'],
    })
  }
  assert.deepEqual(selection(['docs/domaines/09-rendez-vous/SPEC.md'], exemples), { tests: base, parcours: [] })
  const securite = 'app/tests/schema-performance-securite.test.ts'
  assert.deepEqual(selection(['docs/domaines/09-rendez-vous/SPEC.md'], [...exemples, securite]).tests,
    [...base, securite.slice(4)])
})

test('union des domaines déplacés et couverture de tous les domaines si un fichier partagé change', () => {
  const deplacement = ['app/src/domaines/01-location/a.ts', 'app/src/domaines/07-incidents/a.ts']
  assert.deepEqual(selection(deplacement, exemples).tests, [...base, exemples[0].slice(4), exemples[3].slice(4)])
  for (const commun of ['app/src/socle/a.ts', 'app/package-lock.json', '.github/workflows/ci.yml',
    'app/supabase/migrations/test.sql', 'autre/chemin']) {
    const resultat = selection([...deplacement, commun], exemples)
    assert.deepEqual(resultat.tests, [...base, exemples[0].slice(4), exemples[1].slice(4), exemples[3].slice(4)])
    assert.deepEqual(resultat.parcours, ['domaines/01-location/'])
  }
})

test('échec si la base manque, si le code est sans tests ou si un test est ignoré', () => {
  assert.throws(() => fichiersModifies(''), /Base de la demande/)
  assert.throws(() => selection(['app/src/domaines/09-rendez-vous/a.ts'], exemples), /sans tests/)
  const fichier = base[0]
  const rapport = (statuts) => ({ testResults: [{
    name: resolve(__dirname, '../../app', fichier), assertionResults: statuts.map(status => ({ status })),
  }] })
  for (const statuts of [[], ['pending'], ['passed', 'failed'], ['skipped']]) {
    assert.throws(() => verifierResultats([fichier], rapport(statuts)), /absent/)
  }
  assert.throws(() => verifierResultats(base, rapport(['passed'])), /absent/)
  assert.deepEqual(verifierResultats([fichier], rapport(['passed', 'passed'])), { total: 2, details: '' })
})

test('les deux rejeux du jour de Paris sont obligatoires pour une migration du socle', () => {
  const { tests } = selection(['app/supabase/migrations/20261223133441_socle_decisions_irl.sql'], exemples)
  const testResults = tests.map(fichier => ({
    name: resolve(__dirname, '../../app', fichier),
    assertionResults: [{ title: fichier === restauration ? "restaure la base locale à l'identique, simulation" : "recette SQL, simulation", status: 'passed' }],
  }))
  for (const prefixe of ['jour-de-paris-', 'jour-de-paris-suite-']) {
    const nom = 'tests/' + prefixe + 'migrations-rejeu.test.ts'
    assert.ok(tests.includes(nom))
    const restants = testResults.filter(t => t.name !== resolve(__dirname, '../../app', nom))
    assert.throws(() => verifierResultats(tests, { testResults: restants }), /Test absent/)
  }
})

test('la preuve PostgreSQL et navigateur des loyers reste obligatoire même pour un autre domaine', () => {
  for (const chemin of ['app/src/socle/a.ts', exemples[0], exemples[1]]) {
    const { tests } = selection([chemin], [...exemples, 'app/' + recette])
    assert.equal(tests.filter(nom => nom === recette).length, 1)
  }
  const rapport = title => ({ testResults: [{
    name: resolve(__dirname, '../../app', recette), assertionResults: [{ status: 'passed', title }],
  }] })
  assert.throws(() => verifierResultats([recette], rapport('autre test')), /Recette/)
  assert.deepEqual(verifierResultats([recette], rapport('recette SQL, R1 à R4')), { total: 1, details: recette + '=1' })
})

test('la preuve de chaque fichier modifié vient du rapport Vitest, sans exposer de titre ni de chemin local', () => {
  const ajouts = [exemples[0], exemples[1]]
  const tests = [recette, ...ajouts.map(f => f.slice(4)), 'tests/socle.test.ts']
  const testResults = tests.map((fichier, i) => ({
    name: resolve(__dirname, '../../app', fichier),
    assertionResults: Array.from({ length: i + 1 }, () => ({ status: 'passed', title: 'recette SQL, privé' })),
  }))
  const rapport = { testResults }
  const details = recette + '=1, ' + tests[1] + '=2, ' + tests[2] + '=3'
  assert.deepEqual(verifierResultats(tests, rapport, ajouts), { total: 10, details })
  assert.equal(verifierResultats(tests, rapport, [ajouts[0]]).details, recette + '=1, ' + tests[1] + '=2')
  assert.equal(verifierResultats(tests, rapport, ['app/tests/socle.test.ts']).details, recette + '=1')
  testResults[1].assertionResults[0].status = 'pending'
  assert.throws(() => verifierResultats(tests, rapport, ajouts), /absent/)
})

test('refus des noms qui pourraient modifier le contenu de la sortie GitHub', () => {
  for (const nom of ['nom\nparcours=12', 'a,b', 'a=4', 'a$(id)', 'a%0Ab']) {
    const fichier = 'tests/domaines/01-location/' + nom + '.test.ts'
    const rapport = { testResults: [{
      name: resolve(__dirname, '../../app', fichier), assertionResults: [{ status: 'passed' }],
    }] }
    assert.throws(() => verifierResultats([fichier], rapport, ['app/' + fichier]), /non transmissible/)
  }
})

test('un rapport Playwright vide, instable ou incomplet bloque le contrôle', () => {
  const stats = { expected: 2, skipped: 0, unexpected: 0, flaky: 0 }
  assert.equal(verifierParcours({ stats }), 2)
  for (const ecart of [{ skipped: 1 }, { unexpected: 1 }, { expected: 0 }, { expected: '1' }, { flaky: 1 }]) {
    assert.throws(() => verifierParcours({ stats: { ...stats, ...ecart } }), /Parcours/)
  }
  assert.throws(() => verifierParcours({}), /Parcours/)
})

test('Playwright démarre en développement sur 3000 avec ou sans parcours de domaine', () => {
  for (const dossiers of [[], ['domaines/01-location/', 'domaines/07-incidents/']]) {
    const appels = []
    testerParcours(dossiers, (script, args, env) => appels.push({ script, args, env }))
    const { script, args, env } = appels.pop()
    assert.equal(script, 'node_modules/@playwright/test/cli.js')
    assert.equal(env.E2E_USE_BUILD, '0')
    assert.equal(env.E2E_BASE_URL, 'http://localhost:3000')
    assert.deepEqual(args, ['test', '--config', 'e2e/playwright.config.ts', '--project=mobile',
      '--reporter=list,github,json', '--forbid-only',
      ...(dossiers.length ? dossiers : ['socle-navigation.spec.ts', '--no-deps'])])
    assert.deepEqual(appels.map(a => a.script), dossiers.length
      ? ['e2e/local/seed-parcours.mjs', 'e2e/local/generer-matrice.mjs'] : [])
  }
})

test('seules les demandes vers socle prennent les trois voies parallèles', () => {
  assert.equal(jobs.integrale.if, "github.event_name != 'pull_request' || github.base_ref != 'socle'")
  for (const nom of controles) {
    const job = jobs[nom]
    assert.equal(job.if, "github.event_name == 'pull_request' && github.base_ref == 'socle'")
    assert.equal(job.needs, undefined)
    assert.equal(job.permissions.contents, 'read')
    assert.ok(job.steps.some(s => s.with?.cache === 'npm' && s.with['cache-dependency-path'] === 'app/package-lock.json'))
    assert.ok(job.steps.some(s => s.run === 'npm ci'))
    assert.ok(job.steps.every(s => !s['continue-on-error']))
  }
  const commandes = (nom) => jobs[nom].steps.map(s => s.run || '').join('\n')
  assert.match(commandes('qualite'), /npm run lint/)
  assert.match(commandes('qualite'), /npm audit --audit-level=high/)
  assert.match(commandes('qualite'), /verifier_contrat ci ci-socle/)
  assert.match(commandes('qualite'), /verifier_contrat claude verification-auto/)
  // La n° 447 conserve à la fois la revue de socle et le contrôle de preuve de la n° 541.
  assert.match(commandes('qualite'), /verifier_contrat preuve preuve-integrale/)
  const revue = jobs.integrale.steps.find(s => s.id === 'claude')
  assert.equal(revue.run, 'node --test ../.github/tests/verification-auto.test.cjs ../.github/tests/preuve-integrale.test.cjs')
  assert.match(commandes('qualite'), /lecture-saisies-sans-number\.test\.ts/)
  assert.match(commandes('qualite'), /audit-baux-documents-2026-09-29\.test\.ts/)
  const historique = jobs.qualite.steps.find(s => s.id === 'historique')
  assert.equal(historique.if, undefined)
  const argumentsQualite = historique.run.replace(/\\\r?\n/g, ' ').trim().split(/\s+/)
  assert.deepEqual(argumentsQualite.slice(0, 3), ['node', 'scripts/tests/ci-socle.mjs', 'qualite'])
  assert.ok(argumentsQualite.slice(3).includes('tests/env-example.test.ts'))
  assert.ok(argumentsQualite.slice(3).includes('tests/lot-d-visuel-formulaires.test.ts'))
  assert.ok(argumentsQualite.slice(3).includes('tests/inventaire-ecrans.test.ts'))
  assert.match(commandes('compilation'), /npm run build\nnpm run typecheck/)
  assert.match(commandes('compilation'), /socle-navigation.spec.ts/)
  assert.match(commandes('domaines'), /e2e\/local\/preparer-ci.mjs/)
  assert.match(commandes('domaines'), /socle-evenements.test/)
  assert.match(commandes('domaines'), /ci-socle.mjs/)
  for (const nom of ['compilation', 'domaines']) {
    assert.match(commandes(nom), /npx playwright install chromium/)
    assert.match(commandes(nom), /if ! verifier_chromium; then\s+npx playwright install-deps chromium\s+verifier_chromium\s+fi/)
  }
  for (const commande of ['npm run lint', 'npm run build', 'npm run typecheck', 'verifier-horizon.mjs',
    'npm test -- --maxWorkers=1', 'npm run test:e2e', 'npm run test:e2e:webkit', 'playwright.courriels.config.ts']) {
    assert.ok(commandes('integrale').includes(commande), commande)
  }
  const cache = jobs.compilation.steps.find(s => s.uses?.startsWith('actions/cache@'))
  assert.match(cache.with.path, /app\/.next\/cache\/turbopack/)
  assert.match(cache.with.key, /package-lock.json/)
})

test('socle réutilise Turbopack et vérifie tous les types sans réutiliser de diagnostic', () => {
  const etapes = jobs.compilation.steps
  const apresBuild = etapes.findIndex(s => s.run === 'npm run build') + 1
  assert.ok(apresBuild > 0)
  assert.deepEqual(etapes[apresBuild], { run: 'npm run typecheck -- --incremental false' })
  const caches = etapes.filter(s => s.uses?.startsWith('actions/cache'))
  assert.equal(caches.length, 1)
  const { path, key, 'restore-keys': prefixes } = caches[0].with
  assert.equal(path.trim(), 'app/.next/cache/turbopack')
  assert.match(key, /^turbopack-socle-/)
  assert.ok(key.endsWith('${{ github.sha }}'))
  assert.equal(prefixes.trim(), key.slice(0, key.indexOf('${{ github.sha }}')))
  assert.ok(jobs.integrale.steps.some(s => s.run === 'npm run typecheck'))
  assert.ok(!jobs.integrale.steps.some(s => s.uses?.startsWith('actions/cache')))
})

test('le contrat SQL doit réussir dans son propre fichier, avec retour et double application', () => {
  const fichier = 'tests/socle-evenements.test.ts'
  const titre = 'contrat SQL, concurrence, isolation et reprise manuelle, retour et double application'
  const ligne = (nom, title, status) => ({
    name: resolve(__dirname, '../../app', nom), assertionResults: [{ title, status }],
  })
  const valide = ligne(fichier, titre, 'passed')
  assert.equal(preuveContrat({ testResults: [valide] }), 1)
  for (const status of ['pending', 'skipped', 'failed']) {
    assert.throws(() => preuveContrat({ testResults: [ligne(fichier, titre, status)] }))
  }
  assert.throws(() => preuveContrat({ testResults: [
    ligne('tests/autre.test.ts', titre, 'passed'), ligne(fichier, 'autre test', 'passed'),
  ] }))
  assert.ok(jobs.verifier.steps.some(s => s.name.includes('socle-evenements.test.ts=') && s.env.EVENEMENTS))
  assert.ok(jobs.verifier.steps.some(s => s.name.includes('relais-migrations-manifeste.test.ts=') && s.env.MANIFESTE))
})

test('la copie PostgreSQL doit contenir exactement les migrations du manifeste', () => {
  const noms = ['a.sql', 'b.sql']
  assert.equal(verifierMigrations(noms, ['b.sql', 'a.sql']), 2)
  for (const lignes of [[], ['a.sql'], ['a.sql', 'a.sql'], ['a.sql', 'c.sql'], [...noms, 'c.sql']]) {
    assert.throws(() => verifierMigrations(noms, lignes))
  }
})

test('la couverture par domaine ne compte que les fichiers contrôlés et refuse toute omission', () => {
  const fichiers = [recette, exemples[0].slice(4), exemples[1].slice(4)]
  const testResults = fichiers.map(nom => ({
    name: resolve(__dirname, '../../app', nom), assertionResults: [{ title: 'recette SQL, privé', status: 'passed' }],
  }))
  assert.equal(couvertureDomaines(fichiers, { testResults }), '01=2, 02=1')
  testResults.pop()
  assert.throws(() => couvertureDomaines(fichiers, { testResults }))
})

test('chaque preuve SQL de la suite complète correspond à un test du lot exécuté', () => {
  const etapes = jobs.integrale.steps.filter(s => s.run?.includes('t.title.startsWith('))
  assert.equal(etapes.length, 2)
  for (const { run } of etapes) {
    const commande = run.match(/npm test -- (.+?) --reporter=verbose/)[1]
    const titres = commande.split(/\s+/).flatMap(fichier => {
      const chemin = fichier === 'socle-evenements.test' ? 'tests/socle-evenements.test.ts' : fichier
      const source = readFileSync(resolve(__dirname, '../../app', chemin), 'utf8')
      return [...source.matchAll(/(?:test|it)(?:\.skipIf\([^)]+\))?\(\s*["']([^"']+)["']/g)].map(m => m[1])
    })
    for (const [, prefixe] of run.matchAll(/t\.title\.startsWith\("([^"]+)"\)/g)) {
      assert.ok(titres.some(titre => titre.startsWith(prefixe)), 'Titre introuvable dans la suite SQL : ' + prefixe)
    }
  }
})

test('le vrai contrôle obligatoire refuse chaque échec, annulation et omission', () => {
  const fin = jobs.verifier
  assert.equal(fin.name, 'Lint, types, tests, build')
  assert.equal(fin.if, 'always()')
  assert.deepEqual(fin.needs, ['integrale', ...controles])
  assert.equal(fin['continue-on-error'], undefined)
  const etape = fin.steps[0]
  for (const nom of fin.needs) {
    assert.equal(etape.env[nom.toUpperCase()], '${{ needs.' + nom + '.result }}')
  }
  assert.equal(etape['continue-on-error'], undefined)
  for (const [event, cible, rapide] of [['pull_request', 'socle', true], ['pull_request', 'main', false],
    ['push', '', false], ['workflow_dispatch', '', false]]) {
    const env = { ...process.env, GITHUB_EVENT_NAME: event, GITHUB_BASE_REF: cible }
    for (const nom of fin.needs) {
      env[nom.toUpperCase()] = (nom === 'integrale') !== rapide ? 'success' : 'skipped'
    }
    function verdict(modification) {
      const r = spawnSync('bash', ['-c', etape.run], { env: { ...env, ...modification } })
      if (r.error) throw r.error
      return r.status
    }
    assert.equal(verdict({}), 0)
    for (const nom of rapide ? controles : ['integrale']) {
      for (const etat of ['failure', 'cancelled', 'skipped']) {
        assert.notEqual(verdict({ [nom.toUpperCase()]: etat }), 0, nom + ' ' + etat)
      }
    }
  }
})

test('la revue intégrale exige le résultat de chaque étape sans autoriser de résultat manquant', () => {
  const etapes = jobs.integrale.steps
  const controles = jobs.verifier.steps.filter(s => s.if === jobs.integrale.if)
  assert.deepEqual(jobs.verifier.permissions, {})
  assert.equal(controles.length, 4)
  const sources = []
  for (const controle of controles) {
    assert.equal(controle['continue-on-error'], undefined)
    assert.ok(controle.name.includes(controle.env.PREUVE))
    assert.ok(!controle.run.includes('${{'))
    const cle = controle.env.PREUVE.match(/^\$\{\{ needs\.integrale\.outputs\.(\w+) \}\}$/)[1]
    const modele = jobs.integrale.outputs[cle]
    const preuve = modele.replace(/\$\{\{ steps\.(\w+)\.outcome \}\}/g, (_, id) => {
      sources.push(id)
      return 'success'
    })
    // La comparaison doit aussi rejeter une donnée manquante, même si
    // le résultat global de la suite est au vert.
    const verdict = PREUVE => {
      const r = spawnSync('bash', ['-ec', controle.run], { env: { ...process.env, PREUVE } })
      if (r.error) throw r.error
      return r.status
    }
    assert.equal(verdict(preuve), 0)
    assert.notEqual(verdict(''), 0)
    for (const etat of ['', 'skipped', 'cancelled', 'failure']) {
      assert.notEqual(verdict(preuve.replace('=success', '=' + etat)), 0)
    }
  }
  assert.ok(etapes.every(s => s.id && !s['continue-on-error']))
  assert.equal(new Set(sources).size, etapes.length)
  assert.deepEqual(sources.sort(), etapes.map(s => s.id).sort())
  for (const commande of ['lint', 'build', 'typecheck']) {
    assert.equal(etapes.find(s => s.id === (commande === 'typecheck' ? 'types' : commande)).run, 'npm run ' + commande)
  }
  for (const [id, appel] of Object.entries({
    migrations: 'e2e/local/preparer-ci.mjs', evenements: 'socle-evenements.test',
    domaines: '09-rendez-vous/recette.test.ts', mobile: 'npm run test:e2e', vitest: 'npm test -- --maxWorkers=1',
  })) assert.ok(etapes.find(s => s.id === id).run.includes(appel), id)
})

test('le relevé du 21 décembre relie les tâches de phase 1 aux bons fichiers, sauf le report Q134', () => {
  const lire = fichier => readFileSync(resolve(__dirname, '../../docs', fichier), 'utf8')
  const lignes = lire('PREUVES_PHASE_1.md').split(/\r?\n/).filter(l => /^\| \d\d-\d\d \|/.test(l))
  const reperes = []
  for (const domaine of ['01-gestion-locative', '07-incidents', '08-artisans', '09-rendez-vous']) {
    const liste = lire('domaines/' + domaine + '/BACKLOG.md').split('## Préparation de la phase 3')[0]
    for (const [, numero, nom] of liste.matchAll(/^- \[[ x]\] (\d\d)-([a-z-]+) /gm)) {
      const repere = domaine.slice(0, 2) + '-' + numero
      reperes.push(repere)
      const ligne = lignes.find(l => l.startsWith('| ' + repere + ' |'))
      assert.ok(ligne, repere)
      if (repere === '01-28') {
        assert.match(ligne, /Q134.*pull\/493.*en attente/)
        continue
      }
      const fichier = repere === '01-08' ? 'encaissement' : nom
      assert.ok(ligne.includes('/' + fichier + '.test.ts)'), repere)
      assert.match(ligne, /actions\/runs\/\d+\).*pull\/\d+\)/)
      for (const [, lien] of ligne.matchAll(/\]\((\.\.\/app\/tests\/[^)]+)\)/g)) {
        assert.ok(lien.startsWith('../app/tests/domaines/' + domaine.slice(0, 2) + '-'))
        assert.ok(lire(lien).length > 0)
      }
    }
  }
  assert.equal(reperes.length, 53)
  assert.deepEqual(lignes.map(l => l.slice(2, 7)), reperes)
})

test('les preuves reçues sur commentaire lient la révision aux trois travaux et bloquent si un compte manque', () => {
  const [revision, ...preuves] = jobs.verifier.steps.filter(s => s.if !== jobs.integrale.if)
  for (const source of ['github.event.pull_request.head.sha', 'github.base_ref', 'github.run_id']) {
    assert.ok(revision.name.includes(source))
  }
  const detail = preuves.pop()
  assert.equal(detail.if, jobs.domaines.if)
  assert.equal(detail.env.DETAILS, '${{ needs.domaines.outputs.details }}')
  assert.equal(jobs.domaines.outputs.details, '${{ steps.selection.outputs.details }}')
  assert.ok(detail.name.includes(detail.env.DETAILS))
  assert.ok(!detail.run.includes('${{'))
  assert.equal(detail['continue-on-error'], undefined)
  assert.equal(detail.env.COUVERTURE, '${{ needs.domaines.outputs.couverture }}')
  assert.equal(jobs.domaines.outputs.couverture, '${{ steps.selection.outputs.couverture }}')
  assert.ok(detail.name.includes(detail.env.COUVERTURE))
  const decision = (DETAILS, COUVERTURE = '01=17, 02=5') => {
    const r = spawnSync('bash', ['-ec', detail.run], { env: { ...process.env, DETAILS, COUVERTURE } })
    if (r.error) throw r.error
    return r.status
  }
  const controle = recette + '=1'
  const modifie = 'tests/domaines/01-location/parc.test.ts=22'
  assert.equal(decision(controle), 0)
  for (const valeur of ['', '02=1', '01=0', '01=1, 02=0', '01=7, 13=2', '01=2\nprive']) {
    assert.notEqual(decision(controle, valeur), 0)
  }
  assert.equal(decision(controle + ', ' + modifie), 0)
  for (const invalide of ['', modifie, recette + '=0', controle + ', mauvaise ligne', controle + '\nprive']) {
    assert.notEqual(decision(invalide), 0)
  }
  assert.equal(preuves.length, controles.length)
  for (const [index, etape] of preuves.entries()) {
    const travail = controles[index]
    assert.equal(etape.if, jobs[travail].if)
    assert.equal(etape['continue-on-error'], undefined)
    assert.ok(etape.name.includes('needs.' + travail + '.result'))
    const env = {}
    for (const [cle, valeur] of Object.entries(etape.env)) {
      assert.ok(etape.name.includes(valeur))
      const nom = valeur.match(/needs\.(\w+)\.outputs\.(\w+)/)
      assert.equal(nom[1], travail)
      const sortie = jobs[travail].outputs[nom[2]]
      const id = sortie.match(/steps\.(\w+)\.outputs\./)[1]
      assert.ok(jobs[travail].steps.some(s => s.id === id))
      env[cle] = '1'
    }
    if (travail === 'compilation') env.PARCOURS = '3'
    const lancer = ajout => {
      const r = spawnSync('bash', ['-c', etape.run], { env: { ...process.env, ...env, ...ajout } })
      if (r.error) throw r.error
      return r.status
    }
    assert.equal(lancer({}), 0)
    if (travail === 'compilation') {
      for (const n of ['1', '2']) assert.notEqual(lancer({ PARCOURS: n }), 0)
      assert.equal(jobs.compilation.steps.find(s => s.id === 'navigation').env.E2E_USE_BUILD, '1')
    }
    for (const cle of Object.keys(env)) {
      for (const valeur of ['', '0', 'erreur']) assert.notEqual(lancer({ [cle]: valeur }), 0)
    }
  }
})
