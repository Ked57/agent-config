import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inventory, prepareRunHome } from '../evals/lib/arms.mjs';
import { loadedInstructionFiles, sessionComponents, sessionCostUsd, unexplainedComponents } from '../evals/lib/isolation.mjs';
import { agentProvider } from '../evals/lib/providers/index.mjs';
import { initFor, normalizeTranscript, OPENCODE_AUTH_ENV, opencodeAuthEnv, parseTranscript, providerFailure, writeEvalConfig, writeSessionLog } from '../evals/lib/providers/opencode.mjs';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agent-config-opencode-test-'));
const write = (file, content = '') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const jsonl = (events) => `${events.map((event) => JSON.stringify(event)).join('\n')}\n`;

test('OpenCode is an agent provider and parses normalized tool and result events', () => {
  assert.equal(agentProvider('opencode').name, 'opencode');
  const rawText = jsonl([
    { type: 'tool_use', sessionID: 'ses_1', part: { tool: 'read', state: { input: { path: '/h/policy.md' } } } },
    { type: 'tool_use', sessionID: 'ses_1', part: { tool: 'shell', state: { input: { command: 'npm test' } } } },
    { type: 'text', sessionID: 'ses_1', part: { text: 'done' } }
  ]);
  const session = {
    info: {
      id: 'ses_1',
      cost: 0.25,
      outcome: 'succeeded',
      tokens: { input: 10, output: 20, reasoning: 7, cache: { read: 30, write: 40 } },
      time: { created: 100, updated: 1100 }
    },
    messages: [
      { type: 'user', text: 'do it' },
      { type: 'assistant', content: [{ type: 'text', text: 'done' }] }
    ]
  };
  const init = { type: 'system', subtype: 'init', model: 'strata/nemochonk-ultra', cwd: '/app' };
  const transcript = normalizeTranscript({ rawText, session, init, exitCode: 0, timedOut: false, wallMs: 1000 });
  const parsed = parseTranscript(transcript);
  assert.equal(parsed.model, 'strata/nemochonk-ultra');
  assert.equal(parsed.toolCalls, 2);
  assert.deepEqual(parsed.toolsByName, { Read: 1, Bash: 1 });
  assert.deepEqual(parsed.events, { reads: ['/h/policy.md'], commands: ['npm test'], skills: [] });
  assert.equal(parsed.subtype, 'success');
  assert.equal(parsed.isError, false);
  assert.equal(parsed.resultText, 'done');
  assert.equal(parsed.costUsd, 0.25);
  assert.equal(parsed.turns, 1);
  assert.equal(parsed.durationMs, 1000);
  assert.deepEqual(parsed.usage, { inputTokens: 10, outputTokens: 20, reasoningTokens: 7, cacheReadTokens: 30, cacheWriteTokens: 40 });
  assert.equal(providerFailure(transcript, ''), null);
});

test('OpenCode session logs retain instructions, commands and cost', () => {
  const root = temp();
  const home = path.join(root, 'home');
  const cwd = path.join(root, 'app');
  write(path.join(home, '.config', 'opencode', 'AGENTS.md'), 'global policy');
  write(path.join(cwd, 'AGENTS.md'), 'project policy');
  const rawText = jsonl([{ type: 'tool_use', part: { tool: 'read', state: { input: { path: 'AGENTS.md' } } } }]);
  const session = {
    info: { id: 'ses_log', cost: 0.75 },
    messages: [{ type: 'user', text: '<command-name>/demo</command-name>' }]
  };
  writeSessionLog({ home, session, cwd, rawText });
  const file = path.join(home, '.opencode', 'sessions', 'ses_log.jsonl');
  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(loadedInstructionFiles(text), [path.join(cwd, 'AGENTS.md'), path.join(home, '.config', 'opencode', 'AGENTS.md')].sort());
  assert.equal(sessionCostUsd(text), 0.75);
  fs.rmSync(root, { recursive: true, force: true });
});

test('OpenCode eval config redacts live credentials and uses an environment-backed key', () => {
  const root = temp();
  const liveHome = path.join(root, 'live');
  const isolatedHome = path.join(root, 'isolated');
  const configDir = path.join(liveHome, '.config', 'opencode');
  write(path.join(configDir, 'opencode.json'), JSON.stringify({
    model: 'strata/nemochonk-ultra',
    providers: {
      strata: {
        package: '@opencode/ai/providers/openai-compatible',
        name: 'Strata',
        settings: { baseURL: 'http://example.test/v1', apiKey: 'literal-live-key' },
        models: { 'nemochonk-ultra': { name: 'Nemo', type: 'chat' } }
      }
    }
  }));
  write(path.join(configDir, 'strata.key'), 'file-backed-key\n');
  const { auth, config } = writeEvalConfig({ home: isolatedHome, model: 'strata/nemochonk-ultra', liveEnv: { HOME: liveHome } });
  const serialized = fs.readFileSync(path.join(isolatedHome, '.config', 'opencode', 'opencode.json'), 'utf8');
  assert.equal(auth[OPENCODE_AUTH_ENV], 'file-backed-key');
  assert.equal(config.providers.strata.settings.apiKey, `{env:${OPENCODE_AUTH_ENV}}`);
  assert.ok(!serialized.includes('literal-live-key'));
  assert.ok(!serialized.includes('file-backed-key'));
  assert.deepEqual(opencodeAuthEnv({ OPENCODE_API_KEY: 'environment-key' }, liveHome, 'strata'), { [OPENCODE_AUTH_ENV]: 'environment-key' });
  fs.rmSync(root, { recursive: true, force: true });
});

test('OpenCode inventory and run homes include config, skills and plugins', () => {
  const root = temp();
  const template = path.join(root, 'template');
  write(path.join(template, '.config', 'opencode', 'AGENTS.md'), 'policy');
  write(path.join(template, '.config', 'opencode', 'skills', 'demo', 'SKILL.md'), 'demo');
  write(path.join(template, '.config', 'opencode', 'plugins', 'demo.ts'), 'plugin');
  write(path.join(template, '.agents', 'skills', 'shared', 'SKILL.md'), 'shared');
  const built = inventory(template);
  assert.ok(built.hashes['.config/opencode/AGENTS.md']);
  assert.ok(built.hashes['.config/opencode/plugins/demo.ts']);
  assert.deepEqual(built.skills, ['demo', 'shared']);
  const emptyCwd = path.join(root, 'empty');
  fs.mkdirSync(emptyCwd, { recursive: true });
  assert.deepEqual(initFor({ home: template, cwd: emptyCwd, model: 'strata/nemochonk-ultra' }).skills, ['demo', 'shared']);
  write(path.join(emptyCwd, '.git', 'HEAD'));
  write(path.join(emptyCwd, '.opencode', 'skills', 'local', 'SKILL.md'));
  const nested = path.join(emptyCwd, 'src');
  fs.mkdirSync(nested);
  assert.deepEqual(initFor({ home: template, cwd: nested }).skills, ['demo', 'local', 'shared']);
  const home = path.join(root, 'run', 'home');
  prepareRunHome({ template, home, files: [] });
  assert.equal(fs.readFileSync(path.join(home, '.config', 'opencode', 'AGENTS.md'), 'utf8'), 'policy');
  const init = {
    skills: ['demo', 'shared'],
    plugins: [{ name: 'demo', path: path.join(home, '.config', 'opencode', 'plugins', 'demo.ts') }],
    agents: [],
    mcp_servers: []
  };
  const components = sessionComponents(init, home);
  assert.deepEqual(unexplainedComponents({ components, builtins: { skills: [], plugins: [], agents: [] }, home, installed: {} }), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('OpenCode provider failures distinguish auth, limits and successful replies', () => {
  const result = (overrides) => jsonl([{ type: 'result', subtype: 'error', is_error: true, ...overrides }]);
  assert.equal(providerFailure(result({ api_error_status: 401, result: 'invalid api key' }), '').kind, 'auth');
  assert.equal(providerFailure(result({ api_error_status: 429, result: 'rate limit' }), '').kind, 'usage-limit');
  assert.equal(providerFailure(result({ api_error_status: 503, result: 'unavailable' }), '').kind, 'transient');
  assert.equal(providerFailure(jsonl([{ type: 'result', subtype: 'success', is_error: false, result: 'authentication_error handler added' }]), ''), null);
});

test('OpenCode reports a model mismatch and native error events', () => {
  const session = { info: { outcome: 'succeeded', model: { providerID: 'strata', id: 'other' } } };
  const init = { model: 'strata/selected' };
  const transcript = normalizeTranscript({ rawText: '', session, init, exitCode: 0 });
  assert.equal(parseTranscript(transcript).isError, true);
  assert.equal(parseTranscript(transcript).model, 'strata/other');
  const error = { type: 'error', error: { data: { message: 'slow down', statusCode: 429 } } };
  assert.equal(providerFailure(jsonl([error])).kind, 'usage-limit');
  const skill = { type: 'tool_use', part: { tool: 'skill', state: { input: { name: 'demo' } } } };
  assert.deepEqual(parseTranscript(jsonl([skill])).events.skills, ['demo']);
});

test('smoke reports inherit the saved provider and reject mixed models', (t) => {
  const root = temp();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  write(path.join(root, 'ts-backend', 'config.json'), JSON.stringify({ provider: 'opencode', model: 'strata/demo' }));
  const report = (...args) => spawnSync(process.execPath, ['evals/smoke.mjs', '--from', root, ...args], { encoding: 'utf8' });
  assert.match(report('--model', 'strata/other').stderr, /must match the saved runs/);
  report();
  assert.match(fs.readFileSync(path.join(root, 'SMOKE.md'), 'utf8'), /opencode .*strata\/demo/);
});
