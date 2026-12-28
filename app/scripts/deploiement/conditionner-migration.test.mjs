import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {commerciales,conditionner,verifierLot} from './conditionner-migration.mjs';
for(const m of commerciales)test(m.fichier,()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/'+m.fichier,import.meta.url),'utf8');
 const rendu=conditionner(sql,m.fichier);assert.ok(!/^begin;/i.test(rendu));assert.ok(!/\ncommit;\s*$/i.test(rendu));assert.throws(()=>conditionner(sql+'\n--modifie',m.fichier));
});
test('fichiers exacts du lot et du correctif de supervision et ordre strict',()=>{const n=commerciales.map(m=>m.fichier);assert.doesNotThrow(()=>verifierLot(n));assert.throws(()=>verifierLot(n.slice(1)));assert.throws(()=>verifierLot([...n].reverse()));});
test('aucun verrou pilote renommé ni enveloppe arbitraire',()=>{assert.throws(()=>conditionner('select * from securite_instance_pilote;','20261111_autre.sql'));assert.throws(()=>conditionner('begin;select 1;commit;','20261111_autre.sql'));assert.throws(()=>conditionner('select 1;','20261110053019_verrou_paiements_pilote.sql'));});

test("le verrou pilote est absent des migrations commerciales mais conservé intact pour les tests",()=>{assert.equal(existsSync(new URL("../../supabase/migrations/20261110053019_verrou_paiements_pilote.sql",import.meta.url)),false);assert.match(readFileSync(new URL("../../supabase/profils-locaux/20261110053019_verrou_paiements_pilote.sql",import.meta.url),"utf8"),/securite_instance_pilote/);});

const agenda = '20261222082942_socle_agendas_interventions.sql';
const attestations = '20261222144429_socle_alertes_attestations.sql';
const lire = nom => readFileSync(new URL('../../supabase/migrations/' + nom, import.meta.url), 'utf8');

test('le lot de publication, de la première migration du socle à Q116, reste intact', () => {
  const manifeste = readFileSync(new URL('../../e2e/local/ordre-migrations.txt', import.meta.url), 'utf8')
    .trim().split(/\r?\n/);
  const lot = manifeste.slice(manifeste.indexOf('20261218220000_socle_evenements.sql'),
    manifeste.indexOf('20261227174000_refus_tiers_bail_couple.sql') + 1);
  assert.equal(lot.length, 47);
  verifierLot(lot);
  for (const nom of lot) {
    const source = lire(nom);
    assert.equal(conditionner(source, nom), source, nom);
  }
});

for (const nom of [agenda, attestations]) {
  test(nom + ' : seul le END de la fonction SQL est admis', () => {
    const source = lire(nom);
    const refuser = sql => assert.throws(() => conditionner(sql, nom), /Transaction interne interdite/);
    assert.equal(conditionner(source, nom), source);
    const fin = /\bend;\s*revoke all on function public\./i;
    assert.match(source, fin);
    const variante = source.replace('begin atomic', 'BEGIN /* note /* interne */ */ ATOMIC');
    assert.equal(conditionner(variante, nom), variante);
    for (const ordre of [
      'begin', 'start transaction', 'commit', 'end', 'end work', 'end transaction',
      'rollback', 'abort', "prepare transaction 'x'", 'reset all', 'set standard_conforming_strings=off',
    ]) {
      refuser(ordre + ';\n' + source);
      if (ordre !== 'end') refuser(source.replace(fin, ordre + '; revoke all on function public.'));
      refuser(source.replace(fin, ordre + ';\n$&'));
      refuser(source.replace(fin, 'end; /* suite */ ' + ordre + '; revoke all on function public.'));
    }
    refuser(source.replace('begin atomic', '/* begin atomic */'));
    refuser(source.replace('begin atomic', "'begin atomic'"));
    refuser(source.replace('begin atomic', '$tag$begin atomic$tag$'));
    refuser(source.replace('begin atomic', 'begin atomic select 1;'));
    refuser(source.replace(fin, 'end; -- fin\rEND;\nrevoke all on function public.'));
  });
}
