// Exécuter le vrai script du workflow sans jeton, réseau ni code de la proposition.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const yaml = require('node:module').createRequire(join(__dirname,'../../app/package.json'))('js-yaml')
const flux = yaml.load(readFileSync(join(__dirname,'../workflows/verification-auto.yml'),'utf8'))
const etapeDuWorkflow = id => flux.jobs.verifier.steps.find(s => s.id === id)
const script = etapeDuWorkflow('tests').with.script
const { runInNewContext } = require('node:vm')
const branche = 'socle-01-essai', revision = 'a'.repeat(40)
const controle = 'Lint, types, tests, build'
const vert = { status:'completed', conclusion:'success', head_sha:revision }
const domaines = { ...vert, run_id:1, id:22, name:'Socle · migrations, isolation et domaines' }
const manuel = { ...vert, id:2, workflow_id:4, head_repository:{id:5}, html_url:'suite',
  event:'workflow_dispatch', head_branch:branche }
const etape = name => ({ name, conclusion:'success', log:'PRIVÉ' })
const bilan = { ...vert, name:controle, run_id:2,
  steps:[etape('Révision '+revision+' · cible '+branche+' · exécution 2 · suite complète=success')] }
const suite = { ...vert, name:'Suite complète', run_id:2, steps:[
  'Vérifier toute la suite sans base à J+60','Tester la logique et produire les documents PDF',
  'Vérifier les parcours essentiels sur WebKit mobile'].map(etape) }

async function verifier({
  executions = [manuel], travaux = [suite,bilan], rapide = 'success',
  travailDomaines = domaines, journal, cible = branche
} = {}) {
  const contexte = { repo:{}, issue:{number:12}, payload:{repository:{id:5}} }
  const demande = { ...vert, head_branch:branche, id:1, workflow_id:4, pull_requests:[{number:12}], html_url:'rapide' }
  const actions = {
    async listWorkflowRuns(p) {
      assert.equal(p.head_sha,revision)
      assert.equal(p.workflow_id,'ci.yml')
      if (p.event==='pull_request') return {data:{workflow_runs:[demande]}}
      assert.equal(p.event,'workflow_dispatch')
      assert.equal(p.branch,branche)
      return {data:{workflow_runs:executions}}
    },
    async listJobsForWorkflowRun({run_id}) {
      if (run_id!==1) return {data:{jobs:travaux}}
      return {data:{jobs:[
        { ...vert, run_id:1, name:controle, conclusion:rapide, steps:[etape(journal ? 'validation-irl.test.ts=8' : 'qualité')] },
        ...(travailDomaines ? [travailDomaines] : [])
      ]}}
    }
  }
  const resultat = { lectures:0 }
  const request = async (_,p) => {
    resultat.lectures++
    assert.equal(p.job_id,domaines.id)
    return { data:Buffer.from(journal) }
  }
  await runInNewContext('(async () => {\n'+script+'\n})()', {
    github:{rest:{actions},request}, context:contexte, process:{env:{REVISION:revision,BRANCHE_SOCLE:cible}},
    Buffer, setTimeout:fn => fn(), core:{setOutput:(k,v) => { resultat[k]=v }},
    require:() => ({writeFileSync:(nom,txt) => {
      assert.equal(nom,'tests.txt')
      assert.ok(!txt.includes('PRIVÉ'))
      resultat.texte=txt
    }})
  })
  return resultat
}

test('la branche et la révision proviennent de GitHub, seulement pour la cible socle', async () => {
  for (const ref of ['main','socle']) {
    const repository = {id:5}, sorties = {}
    const pr = {state:'open',head:{repo:repository,sha:revision,ref:branche},base:{ref},body:'autre branche'}
    const rest = {pulls:{get:async () => ({data:pr})},
      repos:{getCollaboratorPermissionLevel:async () => ({data:{permission:'write'}})}}
    await runInNewContext('(async () => {\n'+etapeDuWorkflow('cible').with.script+'\n})()', {
      github:{rest}, context:{repo:{},issue:{number:12},payload:{repository}},
      core:{setOutput:(k,v) => { sorties[k]=v }}, require:() => ({writeFileSync:() => {}})
    })
    assert.equal(sorties.branche_socle,ref==='socle' ? branche : undefined)
    assert.equal(sorties.revision,revision)
  }
  assert.equal(etapeDuWorkflow('tests').env.BRANCHE_SOCLE,'${{ steps.cible.outputs.branche_socle }}')
})

test('Q140 · la preuve de la même révision complète le contrôle obligatoire', async () => {
  const {ci,texte} = await verifier()
  const preuve = JSON.parse(texte)
  assert.equal(ci,'success')
  assert.equal(preuve.url,'rapide')
  assert.equal(preuve.integrale.revision,revision)
  assert.equal(preuve.integrale.url,'suite')
  assert.deepEqual(preuve.integrale.etapes,suite.steps.map(s => [s.name,'success']))
  assert.equal((await verifier({rapide:'failure'})).ci,'failure')
  assert.equal((await verifier({cible:''})).ci,'success')
})

test('aucune autre branche, copie, révision ou exécution ne fournit la preuve', async () => {
  const executions = [{head_sha:'ancien'},{head_branch:'main'},{head_repository:{id:8}},
    {workflow_id:8},{event:'push'}].map(e => ({...manuel,...e}))
  const {ci,texte} = await verifier({executions})
  assert.equal(ci,'success') // La CI rapide reste autonome en l’absence de lancement manuel.
  assert.equal(JSON.parse(texte).integrale,undefined)
})

test('aucun succès ancien, incomplet ou emprunté à un autre travail', async () => {
  for (const travaux of [[bilan],[suite],[suite,{...bilan,steps:[]}],[suite,{...bilan,conclusion:'failure'}],
    ...[{run_id:3},{head_sha:'autre'},{steps:[]},{conclusion:'skipped'},{steps:[etape('PDF')]},
      {steps:[...suite.steps,{name:'test',conclusion:'skipped'}]}].map(e => [bilan,{...suite,...e}])]) {
    assert.equal((await verifier({travaux})).ci,'failure')
  }
  for (const [status,ci] of [['completed','failure'],['in_progress','incomplete']]) {
    const executions = [manuel,{...manuel,id:3,status,conclusion:'failure'}]
    assert.equal((await verifier({executions})).ci,ci)
  }
})

test('Q134 · seuls les deux décomptes de réussites quittent le journal de la CI rapide', async () => {
  const ligne = '2026-12-21T09:04:46Z  \x1b[32m✓\x1b[39m  serie  tests/jour-de-paris-migrations-rejeu.test.ts > PRIVÉ\n'
  const journal = ligne + ligne + ligne.replace('paris-', 'paris-suite-') + ligne.replace('✓','×') + '✓ serie tests/autre.test.ts > tests/jour-de-paris-migrations-rejeu.test.ts > PRIVÉ\n'
  const {ci,texte} = await verifier({journal})
  assert.equal(ci,'success')
  assert.deepEqual(JSON.parse(texte).rejeuxParis.map(s => s.reussites),[2,1])
  assert.equal((await verifier({journal:ligne})).ci,'failure')
})

test('Q134 · un travail Domaines absent, non réussi ou étranger ne prouve aucun rejeu', async () => {
  // Même un journal contenant les deux réussites ne doit pas être lu dans ces cas.
  const ligne = '✓ serie tests/jour-de-paris-migrations-rejeu.test.ts > PRIVÉ\n'
  const journal = ligne + ligne.replace('paris-', 'paris-suite-')
  const temoin = await verifier({journal})
  assert.equal(temoin.ci,'success')
  assert.equal(temoin.lectures,1)
  for (const travailDomaines of [
    null,
    ...['failure','cancelled','skipped'].map(conclusion => ({...domaines,conclusion})),
    {...domaines,head_sha:'autre'}, {...domaines,run_id:3}
  ]) {
    const {ci,texte,lectures} = await verifier({journal,travailDomaines})
    assert.equal(ci,'failure')
    assert.deepEqual(JSON.parse(texte).rejeuxParis,[])
    assert.equal(lectures,0)
  }
})
