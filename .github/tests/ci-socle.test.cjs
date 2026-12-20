const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { spawnSync } = require('node:child_process')
const yaml = require('../../app/node_modules/js-yaml')
const { jobs } = yaml.load(readFileSync(resolve(__dirname, '../workflows/ci.yml'), 'utf8'))
const { selection, verifierResultats, fichiersModifies, testerParcours } = require('../../app/scripts/tests/ci-socle.mjs')
const controles = ['qualite', 'compilation', 'domaines']
const base = ['tests/socle.test.ts', 'tests/retours-atomicite.test.ts']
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
  verifierResultats([fichier], rapport(['passed']))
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
