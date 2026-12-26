// Simuler GitHub et Claude sans secret, sans réseau et sans attente réelle.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const yaml = require('../../app/node_modules/js-yaml')
const fichier = readFileSync(join(__dirname, '../workflows/verification-auto.yml'), 'utf8')
const flux = yaml.load(fichier)
const { verifier, publier } = flux.jobs
const etape = id => verifier.steps.find(s => s.id === id)

function banc() {
  const pr = { state: 'open', head: { sha: 'version', repo: { id: 1 } }, base: { sha: 'base' } }
  const contexte = { repo: {}, issue: { number: 12 }, actor: 'relecteur', payload: { repository: { id: 1 } } }
  const messages = [], sorties = {}, erreurs = [], fichiers = {}
  const env = { REVISION: 'version', CI_BILAN: 'success' }
  const executions = []
  const rest = {
    pulls: { get: async () => ({ data: pr }) },
    repos: { getCollaboratorPermissionLevel: async () => ({ data: { permission: 'write' } }) },
    actions: {
      listWorkflowRuns: async ({ head_sha, workflow_id, event }) => {
        assert.equal(head_sha, env.REVISION)
        assert.equal(workflow_id, 'ci.yml')
        assert.equal(event, 'pull_request')
        return { data: { workflow_runs: executions } }
      },
      listJobsForWorkflowRun: async () => ({ data: { jobs: [
        { name: 'Lint, types, tests, build', conclusion: 'success', steps: [] }
      ] } })
    },
    issues: { createComment: async message => messages.push(message) }
  }
  function lancer(etape) {
    return runInNewContext('(async () => {\n' + etape.with.script + '\n})()', {
      github: { rest }, context: contexte, process: { env },
      setTimeout: fn => fn(),
      require: () => ({ writeFileSync: (nom, contenu) => { fichiers[nom] = contenu } }),
      core: {
        setOutput: (cle, valeur) => { sorties[cle] = valeur },
        setFailed: erreur => erreurs.push(erreur)
      }
    })
  }
  return { pr, rest, env, sorties, messages, erreurs, executions, fichiers, lancer }
}

test('ouverture et mentions sur une demande, sans droit de modifier les fichiers', () => {
  assert.deepEqual(flux.on.pull_request.types, ['opened'])
  for (const nom of ['issue_comment', 'pull_request_review_comment']) {
    assert.deepEqual(flux.on[nom].types, ['created'])
  }
  assert.match(verifier.if, /github\.event\.issue\.pull_request/)
  assert.match(verifier.if, /contains\(github\.event\.comment\.body, '@claude'\)/)
  assert.equal(verifier.permissions.contents, 'read')
  assert.deepEqual(publier.permissions, { 'pull-requests': 'write' })
  assert.equal(etape('claude').uses, 'anthropics/claude-code-action@v1')
  assert.equal(etape('claude').with.claude_code_oauth_token, '${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}')
  assert.match(etape('claude').with.prompt, /docs\/VERIFICATION\.md/)
})

// Claude lit ces consignes dans la révision proposée. Tester le texte réellement
// livré, y compris dans une copie sans historique Git.
const lireConsigne = chemin => readFileSync(join(__dirname, '../..', chemin), 'utf8')
const protocole = lireConsigne('docs/VERIFICATION.md')

test('Q148 et Q150 • CI rapide vers socle, quatre exceptions et publication', () => {
  assert.match(protocole, /Vers `socle`, la CI rapide réussie sur cette révision suffit pour rendre VALIDÉ si aucun des quatre cas sensibles/)
  const sensibles = protocole.split('\n').find(ligne => ligne.startsWith('- Si la tâche touche'))
  assert.ok(sensibles)
  for (const cas of ['argent', 'migrations de base', 'droits d’accès', 'règle juridique']) {
    assert.ok(sensibles.includes(cas), cas)
  }
  assert.match(sensibles, /exige aussi la preuve de la suite intégrale réussie sur la même révision/)
  assert.match(protocole, /Vers `main`, la suite intégrale réussie sur la révision à publier est toujours obligatoire/)
  assert.match(protocole, /succès du contrôle obligatoire « Lint, types, tests, build »/)
  assert.match(protocole, /preuve absente, incomplète, en échec ou portant sur une autre révision interdit VALIDÉ/)
  assert.match(protocole, /Les essais locaux avant envoi restent obligatoires/)
})

test('la CI rapide conserve les huit contrôles et les deux parties du rapport', () => {
  const titres = [...protocole.matchAll(/^\d+\. (.+?) :/gm)].map(m => m[1])
  assert.deepEqual(titres, ['Périmètre', 'Conformité', 'Événements', 'Sécurité', 'Loi', 'Non-régression', 'Lisibilité', 'Simplicité'])
  assert.match(protocole, /^Partie A, pour Codex/m)
  assert.match(protocole, /^Partie B, pour le propriétaire/m)
  assert.match(protocole, /Ne rends VALIDÉ que si tous les tests requis ci-dessus passent et qu'aucun point 1 à 6 n'est en défaut/)
})

test('les réponses Q148 et Q150 renvoient à la même règle de vérification', () => {
  const questions = lireConsigne('QUESTIONS.md').split('\n')
  for (const id of ['Q148', 'Q150']) {
    const lignes = questions.filter(ligne => ligne.startsWith('| ' + id + ' |'))
    assert.equal(lignes.length, 1, id)
    assert.match(lignes[0].split('|').at(-2), /\]\(docs\/VERIFICATION\.md\)/)
  }
  assert.match(lireConsigne('docs/DECISIONS.md'), /Q148 et Q150 .*CI rapide verte suffit aussi pour rendre VALIDÉ.*suite intégrale reste obligatoire/)
})

test('le numéro et la version viennent de GitHub, jamais du commentaire', async () => {
  const b = banc()
  await b.lancer(etape('cible'))
  assert.deepEqual(b.sorties, { numero: 12, revision: 'version', base: 'base' })
})

test('aucune revue avec secret pour une copie externe ou une personne sans droit d’écriture', async () => {
  const b = banc()
  b.pr.head.repo.id = 2
  await b.lancer(etape('cible'))
  assert.deepEqual(b.sorties, {})
  b.pr.head.repo.id = 1
  b.rest.repos.getCollaboratorPermissionLevel = async () => ({ data: { permission: 'read' } })
  await b.lancer(etape('cible'))
  assert.deepEqual(b.sorties, {})
})

test('un résultat vert pour une autre demande ne valide rien', async () => {
  const b = banc()
  const run = { status: 'completed', conclusion: 'success', pull_requests: [{ number: 13 }] }
  b.executions.push(run)
  await b.lancer(etape('tests'))
  assert.equal(b.sorties.ci, 'incomplete')
  run.pull_requests[0].number = 12
  for (const bilan of ['failure', 'success']) {
    run.conclusion = bilan
    await b.lancer(etape('tests'))
    assert.equal(b.sorties.ci, bilan)
  }
})

// Utiliser les vrais intitulés de ci.yml. La revue sur commentaire et celle
// à l'ouverture doivent toutes deux recevoir les preuves du contrôle final.
for (const cible of ['socle', 'main']) {
  test('le rapport pour Claude contient la preuve de la révision vers ' + cible, async () => {
    const b = banc()
    const ci = yaml.load(readFileSync(join(__dirname, '../workflows/ci.yml'), 'utf8'))
    const controle = ci.jobs.verifier
    const rapide = cible === 'socle'
    const detail = 'tests/domaines/01-location/parc.test.ts=22'
    const valeurs = {
      'github.event.pull_request.head.sha || github.sha': b.env.REVISION,
      'github.base_ref || github.ref_name': cible,
      'github.run_id': '42',
      'needs.integrale.result': rapide ? 'skipped' : 'success',
      'needs.domaines.outputs.details': rapide ? detail : '',
    }
    // Reproduire les sorties GitHub avec les vrais noms et les identifiants
    // des étapes exécutées. Les journaux du banc ne font pas partie de la preuve.
    for (const [cle, preuve] of Object.entries(ci.jobs.integrale.outputs)) {
      valeurs['needs.integrale.outputs.' + cle] = rapide ? '' :
        preuve.replace(/\$\{\{ steps\.(\w+)\.outcome \}\}/g, (_, id) => {
          assert.ok(ci.jobs.integrale.steps.some(s => s.id === id))
          return 'success'
        })
    }
    const etapes = controle.steps.map(s => ({
      name: s.name.replace(/\$\{\{ (.*?) \}\}/g, (_, cle) =>
        valeurs[cle] ?? (cle.endsWith('.result') ? (rapide ? 'success' : 'skipped') : '1')),
      conclusion: !s.if || (rapide ? s.if === ci.jobs.qualite.if : s.if === ci.jobs.integrale.if)
        ? 'success' : 'skipped',
      log: 'contenu privé',
    }))
    b.executions.push({ id: 42, html_url: 'lien', status: 'completed', conclusion: 'success',
      pull_requests: [{ number: 12, base: { ref: cible } }] })
    b.rest.actions.listJobsForWorkflowRun = async () => ({ data: { jobs: [
      { name: 'Travail ignoré', conclusion: 'skipped', steps: null },
      { name: controle.name, conclusion: 'success', steps: etapes },
    ] } })
    await b.lancer(etape('tests'))
    const preuve = JSON.parse(b.fichiers['tests.txt'])
    assert.equal(b.sorties.ci, 'success')
    assert.deepEqual(preuve, { url: 'lien', bilan: 'success', etapes: etapes.map(s => [s.name, s.conclusion]) })
    const reussites = preuve.etapes.filter(([, resultat]) => resultat === 'success').map(([nom]) => nom)
    assert.equal(reussites[0], 'Révision version · cible ' + cible + ' · exécution 42 · suite complète=' + valeurs['needs.integrale.result'])
    if (rapide) {
      for (const nom of ['Qualité', 'Compilation', 'Domaines']) {
        assert.ok(reussites.some(s => s.startsWith(nom + '=success')))
      }
      assert.ok(reussites.some(s => s.includes(detail)))
    } else {
      assert.equal(reussites.length, 5)
      const recues = reussites.slice(1).join(' ')
      for (const nom of ['npm ci', 'lint', 'build', 'types', 'migrations', 'contrat SQL, retour et rejeu',
        'isolation', 'PostgREST', '01/07/08/09 SQL, RLS et reprise', 'J+60', 'Vitest tous domaines et PDF',
        'Playwright et audit mobile', 'WebKit mobile', 'invitation artisan']) {
        assert.ok(recues.includes(nom + '=success'), nom)
      }
      assert.equal(recues.match(/=success/g).length, ci.jobs.integrale.steps.length)
      assert.ok(!recues.includes('contenu privé'))
    }
  })
}

test('un bilan global vert ne remplace jamais le contrôle obligatoire', async () => {
  for (const conclusion of [null, 'skipped', 'cancelled', 'failure']) {
    const b = banc()
    b.executions.push({ status: 'completed', conclusion: 'success', pull_requests: [{ number: 12 }] })
    const jobs = conclusion ? [{ name: 'Lint, types, tests, build', conclusion, steps: [] }] : []
    b.rest.actions.listJobsForWorkflowRun = async () => ({ data: { jobs } })
    await b.lancer(etape('tests'))
    assert.equal(b.sorties.ci, 'failure')
  }
})

const publierRapport = publier.steps[0]
const rapport = verdict => JSON.stringify({ rapport: 'Partie A\nPartie B\nVERDICT : ' + verdict })

test('publication sur la bonne demande, même en cas de problème signalé', async () => {
  for (const verdict of ['VALIDÉ', 'À CORRIGER', 'BLOQUANT']) {
    const b = banc()
    b.env.RESULTAT = rapport(verdict)
    await b.lancer(publierRapport)
    assert.equal(b.messages.length, 1)
    assert.equal(b.messages[0].issue_number, 12)
    assert.ok(b.messages[0].body.endsWith('VERDICT : ' + verdict))
  }
})

test('refus des résultats absents, périmés, incomplets ou incompatibles avec la CI', async () => {
  for (const cas of [{ RESULTAT: '' }, { REVISION: 'ancienne' }, { CI_BILAN: 'incomplete' },
    { CI_BILAN: 'failure' }, { RESULTAT: JSON.stringify({ rapport: 'VERDICT : VALIDÉ' }) }]) {
    const b = banc()
    Object.assign(b.env, { RESULTAT: rapport('VALIDÉ') }, cas)
    await b.lancer(publierRapport)
    assert.equal(b.erreurs.length, 1)
    assert.equal(b.messages.length, 0)
  }
})
