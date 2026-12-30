import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  agentsSkill,
  antigravitySkill,
  claudeSkill,
  commandsFor,
  configureRtk,
  cursorPluginDestination,
  cursorSkill,
  externalPlugins,
  formatPlugin,
  installExternalPlugins,
  opencodeSkill,
  placeInstalledSkills,
  publishCursorLocalPlugin,
  spawnCommand
} from '../bin/external-plugins.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'bin/agent-config.mjs');
const byId = (id) => externalPlugins.filter((entry) => entry.id === id);

test('external plugins cover each supported harness and leave pstack off Codex, Antigravity, and OpenCode', () => {
  assert.deepEqual(byId('taste-skill').map((entry) => entry.harness), ['claude', 'codex', 'cursor,antigravity,opencode']);
  assert.equal(byId('emilkowalski-ui')[0].harness, 'cursor,claude,codex,antigravity,opencode');
  assert.deepEqual(byId('mattpocock-skills').map((entry) => entry.harness), ['claude', 'codex', 'cursor,antigravity,opencode']);
  assert.deepEqual(byId('pstack').map((entry) => entry.harness), ['claude', 'cursor']);
  const emil = byId('emilkowalski-ui')[0];
  assert.deepEqual(emil.skills, [
    'emil-design-eng',
    'break-ui',
    'animation-vocabulary',
    'improve-animations',
    'fix-layout-shift',
    'choreograph',
    'gestures'
  ]);
  assert.equal(byId('taste-skill').find((entry) => entry.relocate === 'cursor').skills[0], 'design-taste-frontend');
});

test('plugin commands add a marketplace only when it is missing', () => {
  const taste = byId('taste-skill').find((entry) => entry.harness === 'claude');
  assert.deepEqual(commandsFor(taste, { marketplaces: [], plugins: [] }), [
    ['claude', ['plugin', 'marketplace', 'add', 'Leonxlnx/taste-skill', '--scope', 'user']],
    ['claude', ['plugin', 'install', 'taste-skill@taste-skill', '--scope', 'user', '-y']]
  ]);
  assert.deepEqual(commandsFor(taste, { marketplaces: ['taste-skill'], plugins: ['taste-skill@taste-skill'] }), []);
  assert.deepEqual(commandsFor(taste, { marketplaces: ['taste-skill'], plugins: ['taste-skill@taste-skill'] }, { update: true }), [
    ['claude', ['plugin', 'marketplace', 'update', 'taste-skill']],
    ['claude', ['plugin', 'update', 'taste-skill@taste-skill', '--scope', 'user', '-y']]
  ]);
  const codex = byId('pstack').find((entry) => entry.kind === 'plugin');
  assert.equal(codex.harness, 'claude');
  const matt = byId('mattpocock-skills').find((entry) => entry.harness === 'codex');
  assert.deepEqual(commandsFor(matt, { marketplaces: ['mattpocock'], plugins: [] }), [
    ['codex', ['plugin', 'add', 'mattpocock-skills@mattpocock']]
  ]);
  assert.deepEqual(commandsFor(matt, { marketplaces: ['mattpocock'], plugins: ['mattpocock-skills@mattpocock'] }, { update: true }), [
    ['codex', ['plugin', 'marketplace', 'upgrade', 'mattpocock']],
    ['codex', ['plugin', 'add', 'mattpocock-skills@mattpocock']]
  ]);
});

test('skill installs request only the missing names unless update is requested', () => {
  const emil = byId('emilkowalski-ui')[0];
  const commands = commandsFor(emil, { missing: ['break-ui'] });
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0][1].slice(0, 8), ['--yes', 'skills@latest', 'add', 'emilkowalski/skills', '-g', '-a', 'cursor', '-y']);
  assert.ok(commands[0][1].includes('--copy'));
  assert.deepEqual(commands[0][1].filter((arg, index) => commands[0][1][index - 1] === '-s'), ['break-ui']);
  const updateCommands = commandsFor(emil, { missing: [] }, { update: true });
  assert.equal(updateCommands.length, 1);
  assert.deepEqual(updateCommands[0][1].filter((arg, index) => updateCommands[0][1][index - 1] === '-s'), emil.skills);
});

test('dry-run and the skip switch do not execute plugin commands', () => {
  let calls = 0;
  const run = () => { calls += 1; return { stdout: '', stderr: '' }; };
  assert.deepEqual(installExternalPlugins({ userHome: '/tmp/unused', dryRun: true, env: {}, run }).length, externalPlugins.length);
  assert.equal(calls, 0);
  assert.deepEqual(installExternalPlugins({ userHome: '/tmp/unused', env: { AGENT_CONFIG_EXTERNAL_PLUGINS: 'skip' }, run }), []);
  assert.equal(calls, 0);
  assert.match(formatPlugin(byId('pstack')[1]), /plugin pstack cursor local pstack/);
});

test('cursor-only skills leave the shared directory and mirror to Antigravity and OpenCode; Emil mirrors to Claude and Antigravity', () => {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'agent-config-skill-place-'));
  const customOpencode = path.join(home, 'custom-opencode');
  fs.mkdirSync(path.join(agentsSkill(home, 'tdd'), 'agents'), { recursive: true });
  fs.writeFileSync(path.join(agentsSkill(home, 'tdd'), 'SKILL.md'), 'tdd\n');
  fs.mkdirSync(agentsSkill(home, 'break-ui'), { recursive: true });
  fs.writeFileSync(path.join(agentsSkill(home, 'break-ui'), 'SKILL.md'), 'break-ui\n');
  const matt = byId('mattpocock-skills').find((entry) => entry.relocate === 'cursor');
  const emil = byId('emilkowalski-ui')[0];
  assert.equal(placeInstalledSkills(matt, home, customOpencode), true);
  assert.equal(placeInstalledSkills(emil, home, customOpencode), true);
  assert.equal(fs.existsSync(agentsSkill(home, 'tdd')), false);
  assert.equal(fs.readFileSync(path.join(cursorSkill(home, 'tdd'), 'SKILL.md'), 'utf8'), 'tdd\n');
  assert.equal(fs.readFileSync(path.join(antigravitySkill(home, 'tdd'), 'SKILL.md'), 'utf8'), 'tdd\n');
  assert.equal(fs.readFileSync(path.join(opencodeSkill(home, 'tdd', customOpencode), 'SKILL.md'), 'utf8'), 'tdd\n');
  assert.equal(fs.readFileSync(path.join(claudeSkill(home, 'break-ui'), 'SKILL.md'), 'utf8'), 'break-ui\n');
  assert.equal(fs.readFileSync(path.join(antigravitySkill(home, 'break-ui'), 'SKILL.md'), 'utf8'), 'break-ui\n');
  assert.equal(fs.readFileSync(path.join(agentsSkill(home, 'break-ui'), 'SKILL.md'), 'utf8'), 'break-ui\n');
  assert.equal(fs.existsSync(opencodeSkill(home, 'break-ui', customOpencode)), false);
  assert.equal(placeInstalledSkills(matt, home, customOpencode), false);
  assert.equal(placeInstalledSkills(emil, home, customOpencode), false);
});

test('cursor local pstack is published from the sparse checkout', () => {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'agent-config-pstack-'));
  const source = path.join(home, '.agent-config', 'sources', 'cursor-plugins', 'pstack', '.cursor-plugin');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'plugin.json'), '{"name":"pstack"}\n');
  publishCursorLocalPlugin(home);
  const installed = path.join(cursorPluginDestination(home), '.cursor-plugin', 'plugin.json');
  assert.equal(fs.readFileSync(installed, 'utf8'), '{"name":"pstack"}\n');
});

test('user dry-run lists plugin installs without writing the cursor plugin', () => {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'agent-config-plugins-'));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.CODEX_HOME;
  const stdout = execFileSync(process.execPath, [cli, 'sync', '--user', '--dry-run'], {
    cwd: root,
    encoding: 'utf8',
    env
  });
  assert.match(stdout, /planned plugin rtk claude,codex,opencode/);
  assert.match(stdout, /planned plugin taste-skill claude taste-skill@taste-skill/);
  assert.match(stdout, /planned plugin taste-skill codex taste-skill@taste-skill/);
  assert.match(stdout, /planned plugin pstack claude pstack@cursor-plugins/);
  assert.match(stdout, /planned plugin pstack cursor local pstack/);
  assert.doesNotMatch(stdout, /plugin pstack codex/);
  assert.equal(fs.existsSync(cursorPluginDestination(home)), false);
});

test('RTK sync reruns both global installers and preserves a custom OpenCode plugin', (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-config-rtk-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const custom = path.join(home, 'custom');
  const plugin = path.join(custom, 'plugins', 'rtk.ts');
  const source = path.join(home, '.config', 'opencode', 'plugins');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'rtk.ts'), 'generated');
  const calls = [];
  const run = (command, args) => calls.push([command, ...args]);
  assert.equal(configureRtk(home, custom, run), true);
  assert.equal(fs.readFileSync(plugin, 'utf8'), 'generated');
  fs.writeFileSync(plugin, 'personal');
  configureRtk(home, custom, run);
  assert.equal(fs.readFileSync(plugin, 'utf8'), 'personal');
  const expected = [
    ['rtk', 'init', '-g', '--opencode', '--auto-patch', '--no-trust-filters'],
    ['rtk', 'init', '-g', '--codex']
  ];
  assert.deepEqual(calls, [...expected, ...expected]);
});

test('RTK sync skips a missing binary and surfaces setup failures', () => {
  const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
  assert.equal(configureRtk('/unused', undefined, () => { throw missing; }), false);
  assert.throws(() => configureRtk('/unused', undefined, () => { throw new Error('setup failed'); }), /setup failed/);
});

test('only npx on Windows runs through a shell', () => {
  assert.deepEqual(spawnCommand('npx', ['--yes', 'skills@latest'], 'win32'), { command: 'npx --yes skills@latest', args: [], shell: true });
  assert.deepEqual(spawnCommand('git', ['-C', 'C:\\Users\\A B'], 'win32'), { command: 'git', args: ['-C', 'C:\\Users\\A B'], shell: false });
  for (const platform of ['linux', 'darwin']) {
    assert.deepEqual(spawnCommand('npx', ['--yes', 'skills@latest'], platform), { command: 'npx', args: ['--yes', 'skills@latest'], shell: false });
  }
});

test('sync skips clients missing from PATH and reports skills upstream no longer provides', (t) => {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'agent-config-missing-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const pstack = path.join(home, '.agent-config', 'sources', 'cursor-plugins', 'pstack');
  fs.mkdirSync(pstack, { recursive: true });
  const run = (command, args) => {
    if (command === 'git') return { stdout: '', stderr: '' };
    if (command !== 'npx') throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    for (const [index, name] of args.entries()) {
      if (args[index - 1] !== '-s' || name === 'gestures') continue;
      fs.mkdirSync(agentsSkill(home, name), { recursive: true });
      fs.writeFileSync(path.join(agentsSkill(home, name), 'SKILL.md'), name);
    }
    return { stdout: '', stderr: '' };
  };
  const lines = installExternalPlugins({ userHome: home, env: {}, run });
  assert.ok(lines.includes('skipped plugin taste-skill codex taste-skill@taste-skill (codex missing from PATH)'));
  assert.ok(lines.includes('skipped plugin pstack claude pstack@cursor-plugins (claude missing from PATH)'));
  assert.deepEqual(lines.filter((line) => line.startsWith('missing ')), ['missing emilkowalski-ui skills gestures (not installed from emilkowalski/skills)']);
  assert.throws(() => installExternalPlugins({ userHome: home, env: {}, run: () => { throw new Error('setup failed'); } }), /setup failed/);
});
