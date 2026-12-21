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

test('la preuve pour Claude identifie la cible, la révision et les étapes de tous les travaux', async () => {
  const b = banc()
  b.executions.push({ status: 'completed', conclusion: 'success', pull_requests: [{ number: 12, base: { ref: 'socle' } }] })
  b.rest.actions.listJobsForWorkflowRun = async () => ({ data: { jobs: [
    { name: 'Lint, types, tests, build', conclusion: 'success', steps: [] },
    { name: 'Domaine', conclusion: 'success', html_url: 'lien', steps: [
      { name: 'Vitest', conclusion: 'success', log: 'contenu privé' },
    ] },
    { name: 'Suite complète', conclusion: 'skipped', steps: null },
  ] } })
  await b.lancer(etape('tests'))
  const preuve = JSON.parse(b.fichiers['tests.txt'])
  assert.equal(preuve.cible, 'socle')
  assert.equal(preuve.revision, 'version')
  assert.equal(preuve.travaux.length, 3)
  assert.deepEqual(preuve.travaux[1], { nom: 'Domaine', bilan: 'success', url: 'lien', etapes: [['Vitest', 'success']] })
  assert.deepEqual(preuve.travaux[2].etapes, [])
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
