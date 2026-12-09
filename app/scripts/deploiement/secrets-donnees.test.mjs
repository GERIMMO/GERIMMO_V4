import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import yaml from 'js-yaml';

const workflows = new URL('../../../.github/workflows/', import.meta.url);
const mainUniquement = "github.ref == 'refs/heads/main'";
const autorisations = {
  'migrations.yml': { appliquer: 'gerimmo-production' },
  'recette-production-autonome.yml': { recette: 'gerimmo-donnees' },
  'sauvegarde.yml': { sauvegarder: 'gerimmo-donnees' },
};
const secretProtege = /\b(SUPABASE_DB_PASSWORD|SUPABASE_SERVICE_ROLE_KEY|GERIMMO_BACKUP_SERVICE_KEY)\b/i;
const evenementsInterdits = new Set(['pull_request_target', 'workflow_run']);
const evenementsDonnees = new Set(['schedule', 'workflow_dispatch']);

function evenementsDeclares(declaration) {
  if (typeof declaration === 'string') return [declaration];
  if (Array.isArray(declaration)) return declaration;
  return Object.keys(declaration ?? {});
}

function litDesSecretsProteges(valeur) {
  if (typeof valeur === 'object' && valeur !== null) {
    return Object.values(valeur).some(litDesSecretsProteges);
  }
  if (typeof valeur !== 'string') return false;

  return [...valeur.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].some(([, expression]) =>
    /\bsecrets\b/i.test(expression) && (
      secretProtege.test(expression)
      // Les index calculés et la transmission du contexte entier peuvent lire les mêmes secrets.
      || /\bsecrets\b(?!\s*(?:\.\s*\w+|\[\s*'[^']+'\s*\]))/i.test(expression)
    )
  );
}

function verifierWorkflow(fichier, document) {
  const { jobs = {}, ...global } = document;
  for (const evenement of evenementsDeclares(document.on)) {
    assert.ok(!evenementsInterdits.has(evenement), `déclencheur interdit dans ${fichier} : ${evenement}`);
    if (Object.hasOwn(autorisations, fichier)) {
      assert.ok(evenementsDonnees.has(evenement), `déclencheur non autorisé dans ${fichier} : ${evenement}`);
    }
  }
  assert.ok(!litDesSecretsProteges(global), `${fichier} lit un secret de données hors d’un job`);

  for (const [nom, job] of Object.entries(jobs)) {
    const contexte = `${fichier} / ${nom}`;
    assert.notEqual(job.secrets, 'inherit', `${contexte} hérite de secrets sans les déclarer`);
    if (!litDesSecretsProteges(job)) continue;

    const attendu = autorisations[fichier]?.[nom];
    assert.ok(attendu, `${contexte} lit un secret de données sans autorisation`);
    assert.equal(job.environment?.name ?? job.environment, attendu, `${contexte} doit utiliser ${attendu}`);
    assert.ok(
      [mainUniquement, `${mainUniquement} && vars.SCW_BUCKET != ''`].includes(job.if),
      `${contexte} doit être limité à main`,
    );
    assert.ok(!litDesSecretsProteges(job.env), `${contexte} place un secret de données dans les variables du job`);
    for (const action of [job, ...(job.steps ?? [])]) {
      if (!litDesSecretsProteges(action.with)) continue;
      assert.match(action.uses ?? '', /@[0-9a-f]{40}$/i, `${contexte} transmet un secret de données à une action sans commit épinglé`);
    }
  }
}

for (const fichier of readdirSync(workflows).filter(nom => /\.ya?ml$/.test(nom))) {
  test(`Secrets de données isolés dans ${fichier}`, () => {
    verifierWorkflow(fichier, yaml.load(readFileSync(new URL(fichier, workflows), 'utf8')));
  });
}

test('Refuse une lecture globale, un job étranger et un accès indirect', () => {
  const lecture = { env: { CLE: "${{ secrets['supabase_db_password'] }}" } };
  assert.throws(() => verifierWorkflow('sauvegarde.yml', lecture), /hors d’un job/);
  assert.throws(() => verifierWorkflow('autre.yaml', {
    jobs: { copie: { environment: 'gerimmo-donnees', steps: [lecture] } },
  }), /sans autorisation/);
  assert.throws(() => verifierWorkflow('autre.yaml', {
    jobs: { copie: { env: { CLE: '${{ secrets[inputs.nom] }}' } } },
  }), /sans autorisation/);
  assert.throws(() => verifierWorkflow('autre.yaml', {
    jobs: { copie: { secrets: 'inherit' } },
  }), /hérite/);
});

for (const evenement of ['pull_request_target', 'workflow_run']) {
  test(`Refuse ${evenement} dans la recette et dans les autres workflows`, () => {
    const recette = 'recette-production-autonome.yml';
    const document = yaml.load(readFileSync(new URL(recette, workflows), 'utf8'));
    document.on[evenement] = null;
    assert.throws(() => verifierWorkflow(recette, document), /déclencheur interdit.*recette-production-autonome/);
    assert.throws(() => verifierWorkflow('autre.yml', { on: evenement }), /déclencheur interdit.*autre/);
  });
}

test('Réserve les déclencheurs manuels et planifiés aux workflows qui lisent les secrets', () => {
  const sauvegarde = 'sauvegarde.yml';
  assert.throws(() => verifierWorkflow(sauvegarde, {
    on: ['schedule', 'workflow_dispatch', 'push'],
  }), /déclencheur non autorisé.*sauvegarde/);
  assert.doesNotThrow(() => verifierWorkflow(sauvegarde, { on: ['schedule', 'workflow_dispatch'] }));
  assert.doesNotThrow(() => verifierWorkflow('autre.yml', { on: ['push', 'pull_request'] }));
});

test('Refuse un secret protégé dans les variables du job autorisé', () => {
  const document = {
    on: 'workflow_dispatch',
    jobs: { recette: {
      environment: 'gerimmo-donnees',
      if: mainUniquement,
      env: { CLE: "${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}" },
    } },
  };
  assert.throws(() => verifierWorkflow('recette-production-autonome.yml', document), /variables du job/);
});

test('Accepte un secret protégé dans with seulement si l’action est épinglée sur un commit', () => {
  const etape = { uses: 'exemple/action@v1', with: { cle: "${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}" } };
  const document = {
    on: 'workflow_dispatch',
    jobs: { recette: { environment: 'gerimmo-donnees', if: mainUniquement, steps: [etape] } },
  };
  assert.throws(() => verifierWorkflow('recette-production-autonome.yml', document), /sans commit épinglé/);
  etape.uses = `exemple/action@${'a'.repeat(40)}`;
  assert.doesNotThrow(() => verifierWorkflow('recette-production-autonome.yml', document));
  etape.uses = 'exemple/action@main';
  etape.with.cle = "${{ secrets.AUTRE_SECRET }}";
  assert.doesNotThrow(() => verifierWorkflow('recette-production-autonome.yml', document));
});
