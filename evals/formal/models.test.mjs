import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { check, compile } from 'tla';

const webhook = ['appliedOnce', 'acknowledged'];
const spend = ['conserved', 'spentAvailableCredit'];

for (const [model, invariants, expected] of [
  ['webhook-race', webhook, { violation: 'appliedOnce', steps: ['checkFirst', 'checkSecond', 'applyFirst', 'applySecond'] }],
  ['webhook-partial', webhook, { violation: 'acknowledged', steps: ['failCreditUpdate', 'deliver'] }],
  ['webhook-atomic', webhook, { states: 6 }],
  ['spend-race', spend, { violation: 'conserved', steps: ['readFirst', 'readSecond', 'commitFirst', 'commitSecond'] }],
  ['spend-atomic', spend, { states: 3 }]
]) {
  test(model, async (t) => {
    const fileName = `${model}.tla.ts`;
    const source = await readFile(new URL(fileName, import.meta.url), 'utf8');
    const spec = await compile({ source, fileName });
    assert.deepEqual(spec.config.match(/^INVARIANT .+/gm), invariants.map(name => `INVARIANT ${name}`));
    const result = await check(spec);
    t.diagnostic(`${result.distinctStates} distinct states, ${result.status}`);
    if (expected.violation) {
      assert.equal(result.status, 'invariant-violation');
      assert.equal(result.violation.name, expected.violation);
      const actions = result.violation.trace.slice(1).map(step => step.action);
      assert.deepEqual(actions.toSorted(), expected.steps.toSorted());
      t.diagnostic(actions.join(' → '));
    } else {
      assert.equal(result.status, 'success');
      assert.equal(result.queuedStates, 0);
      assert.equal(result.distinctStates, expected.states);
    }
  });
}
