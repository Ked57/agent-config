#!/usr/bin/env node
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { discoverAgents } from './native-agents.mjs';
import { installExternalPlugins } from './external-plugins.mjs';
import { loadModels, renderModels } from './skill-models.mjs';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import process from 'node:process';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const usage = 'Usage: node bin/agent-config.mjs <init|sync|check|status> [--project <path> | --user]';
const positional = [];
let projectArgument;
let userScope = false;
let dryRun = false;
let updatePlugins = false;
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--project') {
    if (projectArgument !== undefined) {
      console.error(`--project may only be provided once.\n${usage}`);
      process.exit(1);
    }
    const value = args[index + 1];
    if (!value || value.startsWith('-')) {
      console.error(`Missing value for --project.\n${usage}`);
      process.exit(1);
    }
    projectArgument = value;
    index += 1;
  } else if (arg === '--dry-run') {
    dryRun = true;
  } else if (arg === '--update') {
    updatePlugins = true;
  } else if (arg === '--user') {
    if (userScope) {
      console.error(`--user may only be provided once.\n${usage}`);
      process.exit(1);
    }
    userScope = true;
  } else if (arg === '--help' || arg === '-h') {
    positional.push('help');
  } else if (arg.startsWith('-')) {
    console.error(`Unknown option: ${arg}\n${usage}`);
    process.exit(1);
  } else {
    positional.push(arg);
  }
}
if (userScope && projectArgument !== undefined) {
  console.error(`--user and --project cannot be used together.\n${usage}`);
  process.exit(1);
}
if (positional.length > 1) {
  console.error(`Unexpected arguments: ${positional.slice(1).join(' ')}\n${usage}`);
  process.exit(1);
}
const command = positional[0] ?? 'help';
const projectRoot = path.resolve(projectArgument ?? process.cwd());
if (dryRun && (!userScope || !['init', 'sync'].includes(command))) {
  console.error('--dry-run requires init or sync --user');
  process.exit(1);
}
if (updatePlugins && (!userScope || !['init', 'sync'].includes(command))) {
  console.error('--update requires init or sync --user');
  process.exit(1);
}

const read = (file) => fs.readFileSync(file, 'utf8');
const exists = (file) => fs.existsSync(file);
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const createFileOperations = (root, label) => {
  const relativeToRoot = (file) => path.relative(root, file) || '.';
  const assertSafe = (file) => {
    const rootRelative = path.relative(root, file);
    if (path.isAbsolute(rootRelative) || rootRelative === '..' || rootRelative.startsWith(`..${path.sep}`)) {
      throw new Error(`Refusing to modify a path outside the ${label}: ${file}`);
    }
    let current = root;
    for (const segment of rootRelative.split(path.sep).filter(Boolean)) {
      current = path.join(current, segment);
      try {
        if (fs.lstatSync(current).isSymbolicLink()) {
          throw new Error(`Refusing to modify symlinked ${label} path: ${relativeToRoot(current)}`);
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  };
  const writeFile = (file, content) => {
    assertSafe(file);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    assertSafe(file);
    const temporary = path.join(path.dirname(file), `.${path.basename(file)}.agent-config-${process.pid}-${crypto.randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, content, { flag: 'wx' });
      fs.renameSync(temporary, file);
    } finally {
      if (exists(temporary)) fs.rmSync(temporary);
    }
  };
  return {
    assertSafe,
    relative: relativeToRoot,
    remove: (file) => {
      assertSafe(file);
      fs.rmSync(file);
    },
    write: writeFile
  };
};
const projectFiles = createFileOperations(projectRoot, 'project');
const { assertSafe: assertSafeTarget, relative, remove, write } = projectFiles;
const findExactLine = (value, line) => {
  let index = value.indexOf(line);
  while (index !== -1) {
    const isLineStart = index === 0 || value[index - 1] === '\n' || value[index - 1] === '\r';
    const lineEnd = index + line.length;
    const isLineEnd = lineEnd === value.length
      || value[lineEnd] === '\n'
      || (value[lineEnd] === '\r' && (lineEnd + 1 === value.length || value[lineEnd + 1] === '\n'));
    if (isLineStart && isLineEnd) return index;
    index = value.indexOf(line, index + 1);
  }
  return -1;
};

const marker = (name, contents) => `<!-- agent-config:begin ${name} -->\n${contents.trim()}\n<!-- agent-config:end ${name} -->\n`;
const replaceManagedBlock = (existing, name, contents) => {
  const start = `<!-- agent-config:begin ${name} -->`;
  const end = `<!-- agent-config:end ${name} -->`;
  const startIndex = findExactLine(existing, start);
  const endIndex = findExactLine(existing, end);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) return null;
  return `${existing.slice(0, startIndex)}${marker(name, contents)}${existing.slice(endIndex + end.length).replace(/^\r?\n/, '')}`;
};
const lineMarker = (name, contents) => `# agent-config:begin ${name}\n${contents.trim()}\n# agent-config:end ${name}\n`;
const replaceLineManagedBlock = (existing, name, contents) => {
  const start = `# agent-config:begin ${name}`;
  const end = `# agent-config:end ${name}`;
  const startIndex = findExactLine(existing, start);
  const endIndex = findExactLine(existing, end);
  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) return null;
  return `${existing.slice(0, startIndex)}${lineMarker(name, contents)}${existing.slice(endIndex + end.length).replace(/^\r?\n/, '')}`;
};

const sharedPolicy = read(path.join(sourceRoot, 'policy/shared-policy.md'));
// Human and checkout-only markdown is not installed as agent policy:
// README.md, adapters/*/README.md, docs/, cloud-agent-install.md, and this
// repository's AGENTS.md (tooling-repo guidance). policy/shared-policy.md is the
// body of ~/.agents/AGENTS.md (user) and of the project AGENTS.md managed block;
// it is not copied into .agents/policy/.
const listSkillFiles = (directory) => {
  const files = [];
  const visit = (current, prefix) => {
    const entries = fs.readdirSync(current, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const relativePath = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) visit(path.join(current, entry.name), relativePath);
      else if (entry.isFile()) files.push(relativePath);
    }
  };
  visit(directory, '');
  return files;
};
const skillsRoot = path.join(sourceRoot, 'skills');
const portableSkills = fs.readdirSync(skillsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    name: entry.name,
    files: listSkillFiles(path.join(skillsRoot, entry.name))
  }))
  .filter((skill) => skill.files.includes('SKILL.md'))
  .sort((left, right) => left.name.localeCompare(right.name));
const portableSkillFiles = portableSkills.flatMap(({ name, files }) => files.map((file) => ({
  name,
  file,
  source: path.join(sourceRoot, 'skills', name, ...file.split('/'))
})));
const policyRoot = path.join(sourceRoot, 'policy');
const policyPacks = fs.readdirSync(policyRoot, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'shared-policy.md')
  .map((entry) => ({
    name: entry.name.slice(0, -'.md'.length),
    source: path.join(policyRoot, entry.name)
  }))
  .sort((left, right) => left.name.localeCompare(right.name));
const agentsSourceDirectory = path.join(sourceRoot, 'agents');
const roleFiles = exists(agentsSourceDirectory)
  ? fs.readdirSync(agentsSourceDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => ({ name: entry.name, source: path.join(agentsSourceDirectory, entry.name) }))
    .sort((left, right) => left.name.localeCompare(right.name))
  : [];
const managedSourceFiles = [
  'policy/shared-policy.md',
  ...policyPacks.map(({ name }) => `policy/${name}.md`),
  ...roleFiles.map(({ name }) => `agents/${name}`),
  ...portableSkillFiles.map(({ name, file }) => `skills/${name}/${file}`)
];
const revision = sha256(managedSourceFiles.map((file) => read(path.join(sourceRoot, file))).join('\n--- agent-config source boundary ---\n')).slice(0, 12);
const userHome = os.homedir();
// Personal model choices live beside the user lock so they stay out of shared checkouts and
// committed project installs; project installs render only the repository defaults.
const skillModels = loadModels({
  sourceRoot,
  overrideFile: userScope ? path.join(userHome, '.agent-config', 'models.json') : null
});
// Routing resolves every harness to this copy, so Claude Code's models have to be named
// here too. The .claude/skills copy stays the Claude-only text for native discovery.
const sharedSkillHarnesses = ['claude', 'codex', 'cursor', 'antigravity', 'opencode'];
const renderSkill = (source, harnesses) => renderModels(read(source), harnesses, skillModels);
const isInsideDirectory = (parent, child) => {
  const rel = path.relative(parent, child);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`);
};
const configuredCodexHome = process.env.CODEX_HOME
  ? path.resolve(process.env.CODEX_HOME)
  : path.join(userHome, '.codex');
const configuredOpencodeHome = process.env.OPENCODE_CONFIG_DIR
  ? path.resolve(process.env.OPENCODE_CONFIG_DIR)
  : process.env.XDG_CONFIG_HOME && path.isAbsolute(process.env.XDG_CONFIG_HOME)
    ? path.join(path.resolve(process.env.XDG_CONFIG_HOME), 'opencode')
    : path.join(userHome, '.config', 'opencode');
const userFiles = createFileOperations(userHome, 'user home');
const codexFiles = isInsideDirectory(userHome, configuredCodexHome)
  ? userFiles
  : createFileOperations(configuredCodexHome, 'Codex home');
const opencodeFiles = isInsideDirectory(userHome, configuredOpencodeHome)
  ? userFiles
  : createFileOperations(configuredOpencodeHome, 'OpenCode config');
// Codex keeps a managed block in ~/.codex/AGENTS.md. The same shared-policy body is
// also written to ~/.agents/AGENTS.md so ~/.agents/... pointers resolve. Packs and
// skills are standalone files under ~/.agents/.
const userPolicy = sharedPolicy;
const packagePath = path.join(projectRoot, 'package.json');
const packageJson = !userScope && exists(packagePath) ? JSON.parse(read(packagePath)) : null;
const dependencies = {
  ...(packageJson?.dependencies ?? {}),
  ...(packageJson?.devDependencies ?? {})
};
const sourceRoots = ['src', 'app', 'apps', 'pages', 'components', 'packages', 'lib', 'server', 'api', 'bin', 'scripts', 'test', 'tests', '.github/workflows']
  .map((directory) => path.join(projectRoot, directory))
  .filter((directory) => exists(directory) && fs.statSync(directory).isDirectory());
const ignoredSourceDirectories = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt']);
const sourceFiles = [];
const collectSourceFiles = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredSourceDirectories.has(entry.name)) collectSourceFiles(path.join(directory, entry.name));
    } else if (entry.isFile()) {
      sourceFiles.push(path.join(directory, entry.name));
    }
  }
};
for (const directory of sourceRoots) collectSourceFiles(directory);
if (!userScope && exists(projectRoot)) {
  for (const entry of fs.readdirSync(projectRoot, { withFileTypes: true })) {
    if (entry.isFile()) sourceFiles.push(path.join(projectRoot, entry.name));
  }
}
for (const file of sourceFiles.filter((file) => path.basename(file) === 'package.json' && file !== packagePath)) {
  const manifest = JSON.parse(read(file));
  Object.assign(dependencies, manifest.dependencies, manifest.devDependencies);
}
const codeExtensions = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts', '.vue'];
const verificationInput = (file) => codeExtensions.includes(path.extname(file))
  || ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb'].includes(path.basename(file))
  || /^tsconfig(?:\..+)?\.json$|\.config\.(?:json|ya?ml)$/.test(path.basename(file))
  || relative(file).split(path.sep).join('/').startsWith('.github/workflows/');
const hasExtension = (...extensions) => sourceFiles.some((file) => extensions.includes(path.extname(file)));
const sourceContains = (pattern) => sourceFiles.some((file) => {
  if (!codeExtensions.includes(path.extname(file))) return false;
  return pattern.test(read(file));
});
const hasTypeScriptSource = hasExtension('.ts', '.tsx', '.mts', '.cts') || sourceFiles.some((file) => path.extname(file) === '.vue' && /<script\b[^>]*\blang\s*=\s*["']ts["']/.test(read(file)));
const hasVueSource = hasExtension('.vue') || sourceContains(/from\s*['"]vue(?:\/|['"])/);
const hasReactSource = Boolean(dependencies.react || dependencies['react-dom'] || dependencies.next)
  && (hasExtension('.tsx', '.jsx') || sourceContains(/from\s*['"]react(?:\/|['"])/) || sourceContains(/require\(\s*['"]react(?:\/|['"])/));
const domainModuleParts = new Map();
for (const file of sourceFiles) {
  const match = file.match(/^(.*[\\/]domain[\\/].*)\.(model|interface|service|mock)\.ts$/);
  if (match) domainModuleParts.set(match[1], (domainModuleParts.get(match[1]) ?? new Set()).add(match[2]));
}
const hasDomainConvention = [...domainModuleParts.values()].some((parts) => parts.size === 4);
const isVue = hasVueSource;
const isReact = hasReactSource;
const isTypeScript = hasTypeScriptSource;
const declaredRuntime = typeof packageJson?.packageManager === 'string'
  ? /^(npm|pnpm|yarn|bun)@/.exec(packageJson.packageManager)?.[1]
  : undefined;
const runtime = declaredRuntime
  ?? (exists(path.join(projectRoot, 'bun.lockb')) || exists(path.join(projectRoot, 'bun.lock')) ? 'bun'
    : exists(path.join(projectRoot, 'pnpm-lock.yaml')) ? 'pnpm'
      : exists(path.join(projectRoot, 'yarn.lock')) ? 'yarn'
        : 'npm');
const runScript = (name) => `${runtime} run ${name}`;
const scripts = packageJson?.scripts ?? {};
const firstScript = (...names) => names.find((name) => scripts[name]);
const commands = {};
const candidates = {
  format: ['format:check'],
  lint: ['lint'],
  typecheck: ['typecheck', 'check:types'],
  unit: ['test:unit', 'test'],
  component: ['test:component', 'cypress:component'],
  e2e: ['test:e2e', 'cypress:e2e'],
  build: ['build'],
  fast: ['verify:fast', 'verify'],
  full: ['verify:full'],
  mutation: ['test:mutation:domain', 'test:mutation']
};
for (const [key, names] of Object.entries(candidates)) {
  const name = firstScript(...names);
  if (name) commands[key] = runScript(name);
}

const configured = (...names) => names.filter((name) => commands[name]);
const requiredChecks = (...specific) => [...new Set(configured(
  ...specific,
  ...(commands.fast ? ['fast'] : ['format', 'lint', 'typecheck', 'unit'])
))];
const config = {
  version: 1,
  runtime,
  commands,
  routing: [
    ...(isTypeScript ? [{
      match: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
      required: requiredChecks('unit'),
      recommended: configured('mutation')
    }] : []),
    ...(isReact ? [{
      match: ['**/*.tsx', '**/*.jsx'],
      required: requiredChecks('component')
    }] : []),
    ...(isVue ? [{
      match: ['**/*.vue'],
      required: requiredChecks('component')
    }] : []),
    {
      match: ['src/domain/**', 'packages/domain/**', 'src/lib/permissions/**'],
      required: requiredChecks('unit'),
      recommended: configured('mutation')
    },
    {
      match: ['**/*'],
      required: requiredChecks(...(commands.full ? ['full'] : ['build']))
    }
  ]
};

const target = (...segments) => path.join(projectRoot, ...segments);
const policyFile = target('AGENTS.md');
const claudeFile = target('CLAUDE.md');
const cursorRuleDirectory = target('.cursor', 'rules');
const lockFile = target('.agents', 'agent-config.lock.json');
const configFile = target('.agents', 'agent-config.json');
const prettierIgnoreFile = target('.prettierignore');
const prettierIgnoreContents = '.agents/\n.claude/skills/\n.cursor/rules/\nAGENTS.md\nCLAUDE.md';
const policyDirectory = target('.agents', 'policy');
const agentsDirectory = target('.agents', 'agents');
const skillsDirectory = target('.agents', 'skills');
const legacyGeneratedFileHashes = new Map([
  ['.cursor/rules/10-agent-config-typescript.mdc', '9a85ebe11e8c80867e17dab4fe8275f4881b2f2a2e722367c9bd0ee86543815d'],
  ['.cursor/rules/20-agent-config-domain-module.mdc', '61a6642ed1ba8bcb688ecdc2be987c42f90f277ff72dfb5985ed91b4876c51e7'],
  ['.cursor/rules/30-agent-config-vue-primevue.mdc', '124883ad626885aa3d0244eee7cbad3d854cf9e4c7777834ddb1ed395baf92c2'],
  ['.agents/scripts/agent-check.mjs', '48536eb05c360225af97230a10edb66dfa352e01c316d19e06b761d935b74fa0']
]);
const legacyGeneratedFiles = [...legacyGeneratedFileHashes.keys()].map((file) => target(...file.split('/')));
const projectPackDetector = {
  routing: true,
  typescript: isTypeScript,
  react: isReact,
  'domain-module': hasDomainConvention,
  'vue-primevue': isVue
};
const projectPackEnabled = Object.fromEntries(policyPacks.map(({ name }) => [
  name,
  // Packs without a detector install in every project so a new policy/*.md cannot
  // silently skip the project installer.
  projectPackDetector[name] ?? true
]));
const managedFiles = [
  ...policyPacks.map(({ name, source }) => [path.join(policyDirectory, `${name}.md`), read(source), projectPackEnabled[name]]),
  ...roleFiles.map(({ name, source }) => [path.join(agentsDirectory, name), read(source), true]),
  ...portableSkillFiles.flatMap(({ name, file, source }) => [
    [path.join(skillsDirectory, name, file), renderSkill(source, sharedSkillHarnesses), true],
    [target('.claude', 'skills', name, file), renderSkill(source, ['claude']), true]
  ])
];

const claudeBridgePolicy = 'Read and follow `AGENTS.md`.\n\nProject-specific quality routing is in `.agents/agent-config.json`. Before reporting implementation work complete, run the required verification for the changed files.';
const cursorBridgePolicy = 'Read and follow the repository `AGENTS.md`.\n\nUse `.agents/agent-config.json` to identify the required verification for changed files. Repository-specific rules take precedence over global preferences.';
const cursorBridgeFile = target('.cursor', 'rules', '00-agent-config.mdc');

const userPolicyFile = path.join(configuredCodexHome, 'AGENTS.md');
const opencodeUserPolicyFile = path.join(configuredOpencodeHome, 'AGENTS.md');
const userAgentsFile = path.join(userHome, '.agents', 'AGENTS.md');
const claudeUserFile = path.join(userHome, '.claude', 'CLAUDE.md');
const cursorPluginDirectory = path.join(userHome, '.cursor', 'plugins', 'local', 'agent-config');
const cursorPluginManifest = path.join(cursorPluginDirectory, '.cursor-plugin', 'plugin.json');
const cursorUserRule = path.join(cursorPluginDirectory, 'rules', '00-agent-config.mdc');
const antigravityPluginDirectory = path.join(userHome, '.gemini', 'config', 'plugins', 'agent-config');
const antigravityPluginManifest = path.join(antigravityPluginDirectory, 'plugin.json');
const antigravityUserRule = path.join(antigravityPluginDirectory, 'rules', 'AGENTS.md');
const userLockFile = path.join(userHome, '.agent-config', 'agent-config.lock.json');
const userPolicyIntro = 'This managed block is the portable personal baseline shared by Codex, Claude Code, Cursor, Antigravity, and OpenCode. Repository-specific instructions take precedence when they conflict.';
const claudeUserBridge = `@${userAgentsFile}\n\nRepository-specific instructions take precedence over this personal baseline.`;
const cursorUserRuleContents = `---
description: Load the personal cross-harness agent policy.
alwaysApply: true
---

Before doing any work, read and follow \`~/.agents/AGENTS.md\`.

Repository-specific instructions take precedence when they conflict. If the file cannot be read, report that before continuing.`;
const antigravityUserRuleContents = 'Before doing any work, read and follow `~/.agents/AGENTS.md`.\n\nRepository-specific instructions take precedence when they conflict. If the file cannot be read, report that before continuing.\n';
const cursorCodexReviewAgent = read(path.join(sourceRoot, 'skills/codex-review/cursor-agent.md'));
const cursorPluginManifestContents = `${JSON.stringify({
  name: 'agent-config',
  version: '1.0.0',
  description: 'Personal cross-harness agent policy bridge.'
}, null, 2)}\n`;
const userStandaloneFiles = [
  ...(userScope ? discoverAgents(sourceRoot, userHome) : []),
  { key: 'cursor:plugin-manifest', destination: cursorPluginManifest, contents: cursorPluginManifestContents },
  { key: 'cursor:user-rule', destination: cursorUserRule, contents: cursorUserRuleContents },
  {
    key: 'cursor:agent:codex-review.md',
    destination: path.join(userHome, '.cursor', 'agents', 'codex-review.md'),
    contents: cursorCodexReviewAgent
  },
  { key: 'antigravity:plugin-manifest', destination: antigravityPluginManifest, contents: cursorPluginManifestContents },
  { key: 'antigravity:user-rule', destination: antigravityUserRule, contents: antigravityUserRuleContents },
  { key: 'agents:AGENTS.md', destination: userAgentsFile, contents: sharedPolicy },
  ...policyPacks.map(({ name, source }) => ({
    key: `policy:${name}`,
    destination: path.join(userHome, '.agents', 'policy', `${name}.md`),
    contents: read(source)
  })),
  ...portableSkillFiles.flatMap(({ name, file, source }) => [
    {
      key: name === 'fullstack-typescript-quality' && file === 'SKILL.md'
        ? 'portable-skill'
        : `skill:${name}:${file}`,
      destination: path.join(userHome, '.agents', 'skills', name, file),
      contents: renderSkill(source, sharedSkillHarnesses)
    },
    {
      key: name === 'fullstack-typescript-quality' && file === 'SKILL.md'
        ? 'claude:portable-skill'
        : `claude:skill:${name}:${file}`,
      destination: path.join(userHome, '.claude', 'skills', name, file),
      contents: renderSkill(source, ['claude'])
    },
    {
      key: `antigravity:skill:${name}:${file}`,
      destination: path.join(antigravityPluginDirectory, 'skills', name, file),
      contents: renderSkill(source, ['antigravity'])
    }
  ])
];

const writeBridge = (file, name, contents, header = '') => {
  if (!exists(file)) {
    write(file, `${header}${marker(name, contents)}`);
    console.log(`Created ${relative(file)}`);
    return true;
  }
  const replacement = replaceManagedBlock(read(file), name, contents);
  if (replacement === null) {
    console.warn(`Preserved unmanaged ${relative(file)}; add the ${name} managed block manually.`);
    return false;
  }
  if (read(file) !== replacement) {
    write(file, replacement);
    console.log(`Updated ${relative(file)}`);
  }
  return true;
};

const displayUserFile = (file) => {
  const homeRelative = path.relative(userHome, file);
  return !path.isAbsolute(homeRelative) && homeRelative !== '..' && !homeRelative.startsWith(`..${path.sep}`)
    ? path.join('~', homeRelative)
    : file;
};
const writePrettierIgnore = () => {
  if (!exists(prettierIgnoreFile)) {
    write(prettierIgnoreFile, lineMarker('prettier-ignore', prettierIgnoreContents));
    console.log(`Created ${relative(prettierIgnoreFile)}`);
    return true;
  }
  const replacement = replaceLineManagedBlock(read(prettierIgnoreFile), 'prettier-ignore', prettierIgnoreContents);
  if (replacement === null) {
    console.warn(`Preserved unmanaged ${relative(prettierIgnoreFile)}; add the prettier-ignore managed block manually.`);
    return false;
  }
  if (read(prettierIgnoreFile) !== replacement) {
    write(prettierIgnoreFile, replacement);
    console.log(`Updated ${relative(prettierIgnoreFile)}`);
  }
  return true;
};

const readLock = () => {
  if (!exists(lockFile)) return null;
  try {
    return JSON.parse(read(lockFile));
  } catch {
    return null;
  }
};
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTrustedLock = (lock) => lock?.source === 'Ked57/agent-config'
  && [1, 2].includes(lock.version)
  && typeof lock.revision === 'string'
  && /^[a-f0-9]{12}$/.test(lock.revision)
  && typeof lock.installedAt === 'string'
  && !Number.isNaN(Date.parse(lock.installedAt))
  && typeof lock.detected?.runtime === 'string'
  && typeof lock.detected?.typescript === 'boolean'
  && typeof lock.detected?.vue === 'boolean'
  && (lock.detected.react === undefined || typeof lock.detected.react === 'boolean')
  && Array.isArray(lock.managedFiles)
  && lock.managedFiles.every((file) => typeof file === 'string')
  && new Set(lock.managedFiles).size === lock.managedFiles.length
  && (lock.version === 1 || (isRecord(lock.hashes)
    && Object.keys(lock.hashes).length === lock.managedFiles.length
    && lock.managedFiles.every((file) => /^[a-f0-9]{64}$/.test(lock.hashes[file]))));
const isTrustedUserLock = (lock) => lock?.source === 'Ked57/agent-config'
  && lock.scope === 'user'
  && lock.version === 1
  && typeof lock.revision === 'string'
  && /^[a-f0-9]{12}$/.test(lock.revision)
  && typeof lock.installedAt === 'string'
  && !Number.isNaN(Date.parse(lock.installedAt))
  && Array.isArray(lock.managedFiles)
  && lock.managedFiles.every((file) => typeof file === 'string')
  && new Set(lock.managedFiles).size === lock.managedFiles.length;
const matchesGlob = (file, glob) => {
  let pattern = '';
  for (let index = 0; index < glob.length; index += 1) {
    const character = glob[index];
    if (character === '*' && glob[index + 1] === '*') {
      index += 1;
      if (glob[index + 1] === '/') { pattern += '(?:.*/)?'; index += 1; }
      else pattern += '.*';
    } else if (character === '*') pattern += '[^/]*';
    else if (character === '?') pattern += '[^/]';
    else pattern += character.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${pattern}$`).test(file);
};
const validateProjectConfig = (value) => {
  const errors = [];
  if (!isRecord(value)) return ['root must be a JSON object'];
  if (value.version !== 1) errors.push('version must be 1');
  if (value.runtime !== undefined && (typeof value.runtime !== 'string' || !value.runtime.trim())) {
    errors.push('runtime must be a non-empty string when provided');
  }
  if (!isRecord(value.commands)) {
    errors.push('commands must be an object');
  } else {
    for (const [name, commandValue] of Object.entries(value.commands)) {
      if (!name || typeof commandValue !== 'string' || !commandValue.trim()) {
        errors.push(`commands.${name || '<empty>'} must be a non-empty string`);
        continue;
      }
      const scriptCommand = /^(?:npm|pnpm|yarn|bun)\s+run\s+(?:"([^"]+)"|'([^']+)'|([^\s"';&|<>`$]+))$/.exec(commandValue.trim());
      if (scriptCommand) {
        const script = scriptCommand[1] ?? scriptCommand[2] ?? scriptCommand[3];
        if (!Object.hasOwn(scripts, script) || typeof scripts[script] !== 'string' || !scripts[script].trim()) {
          errors.push(`commands.${name} references missing package script: ${script}`);
        }
      } else {
        console.warn(`Unverified command ${name}: ${commandValue}; check its task-runner contract and execute it separately.`);
      }
    }
  }
  if (!Array.isArray(value.routing)) {
    errors.push('routing must be an array');
    return errors;
  }
  const commandNames = new Set(isRecord(value.commands) ? Object.keys(value.commands) : []);
  for (const [index, route] of value.routing.entries()) {
    if (!isRecord(route)) {
      errors.push(`routing[${index}] must be an object`);
      continue;
    }
    for (const field of ['match', 'required']) {
      if (!Array.isArray(route[field]) || (field === 'match' && route[field].length === 0)
        || route[field].some((item) => typeof item !== 'string' || !item)) {
        errors.push(`routing[${index}].${field} must be ${field === 'match' ? 'a non-empty' : 'an'} array of non-empty strings`);
      }
    }
    for (const field of ['except', 'recommended']) {
      if (route[field] !== undefined && (!Array.isArray(route[field])
        || route[field].some((item) => typeof item !== 'string' || !item))) {
        errors.push(`routing[${index}].${field} must be an array of non-empty strings when provided`);
      }
    }
    for (const field of ['required', 'recommended']) {
      if (!Array.isArray(route[field])) continue;
      for (const name of route[field]) {
        if (typeof name === 'string' && !commandNames.has(name)) {
          errors.push(`routing[${index}].${field} references unknown command: ${name}`);
        }
      }
    }
  }
  if (errors.length === 0) {
    for (const file of sourceFiles.filter(verificationInput)) {
      const name = relative(file).split(path.sep).join('/');
      const covered = value.routing.some((route) => route.required.length
        && route.match.some((glob) => matchesGlob(name, glob))
        && !(route.except ?? []).some((glob) => matchesGlob(name, glob)));
      if (!covered) errors.push(`No required verification for ${name}; update the project-owned routing map.`);
    }
  }
  return errors;
};

const install = () => {
  if (!exists(projectRoot) || !fs.statSync(projectRoot).isDirectory()) throw new Error(`Project directory not found: ${projectRoot}`);
  let safe = true;
  const previousLock = readLock();
  const trustedPreviousLock = isTrustedLock(previousLock);
  const ownedManagedFiles = new Set(trustedPreviousLock ? previousLock.managedFiles : []);
  const nextManagedFiles = [];
  const currentManagedFiles = new Set(managedFiles.filter(([, , enabled]) => enabled).map(([file]) => relative(file)));
  const obsoleteSkills = [...ownedManagedFiles].filter((file) => !currentManagedFiles.has(file)
    && /^\.(agents|claude)\/skills\//.test(file.split(path.sep).join('/'))).map((file) => {
    const parts = file.split(path.sep);
    if (parts.some((part) => !part || part === '.' || part === '..')
      || !/^\.(agents|claude)\/skills\/[a-z][a-z0-9-]*\/[a-zA-Z0-9_./-]+$/.test(parts.join('/'))) {
      throw new Error(`Invalid obsolete skill path: ${file}`);
    }
    const destination = target(...parts);
    assertSafeTarget(destination);
    return { file, destination };
  });

  const policyBlock = marker('shared-policy', sharedPolicy);
  if (!exists(policyFile)) {
    write(policyFile, `# Agent instructions\n\n${policyBlock}\n## Project architecture\n\nAdd repository-specific architecture, commands, and conventions here.\n`);
    console.log(`Created ${relative(policyFile)}`);
  } else {
    const replacement = replaceManagedBlock(read(policyFile), 'shared-policy', sharedPolicy);
    if (replacement === null) {
      console.warn(`Preserved unmanaged ${relative(policyFile)}; add the shared-policy managed block manually.`);
      safe = false;
    } else if (read(policyFile) !== replacement) {
      write(policyFile, replacement);
      console.log(`Updated ${relative(policyFile)}`);
    }
  }

  safe = writeBridge(claudeFile, 'claude-bridge', claudeBridgePolicy, '# Claude Code project entry point\n\n') && safe;
  safe = writeBridge(cursorBridgeFile, 'cursor-bridge', cursorBridgePolicy, '---\ndescription: Load shared project agent guidance.\nalwaysApply: true\n---\n\n') && safe;
  safe = writePrettierIgnore() && safe;

  for (const { file, destination } of obsoleteSkills) {
    if (!exists(destination)) continue;
    if (previousLock.version === 2 && sha256(read(destination)) === previousLock.hashes[file]) {
      remove(destination);
      console.log(`Removed obsolete ${file}`);
    } else {
      console.warn(`Preserved obsolete ${file}; no unchanged installed hash proves ownership.`);
    }
  }

  for (const legacyFile of legacyGeneratedFiles) {
    const name = relative(legacyFile).split(path.sep).join('/');
    const expectedHash = legacyGeneratedFileHashes.get(name);
    if (ownedManagedFiles.has(name) && exists(legacyFile)) {
      if (sha256(read(legacyFile).replace(/\r\n/g, '\n')) === expectedHash) {
        remove(legacyFile);
        console.log(`Removed legacy managed ${name}`);
      } else {
        console.warn(`Preserved changed legacy ${name}; it no longer matches the agent-config-generated content.`);
      }
    }
  }

  for (const [destination, contents, enabled] of managedFiles) {
    const name = relative(destination);
    if (!enabled) {
      if (ownedManagedFiles.has(name) && exists(destination)) {
        if (sha256(read(destination)) === sha256(contents)) {
          remove(destination);
          console.log(`Removed no-longer-applicable ${name}`);
        } else {
          console.warn(`Preserved changed ${name}; it no longer applies but does not match the agent-config-generated content.`);
        }
      }
      continue;
    }
    if (exists(destination) && !ownedManagedFiles.has(name)) {
      console.warn(`Preserved unmanaged ${name}; move it or merge it manually before agent-config can manage this path.`);
      safe = false;
      continue;
    }
    const action = exists(destination) ? 'Synced' : 'Created';
    write(destination, contents);
    nextManagedFiles.push(name);
    console.log(`${action} ${name}`);
  }

  if (!exists(configFile)) {
    write(configFile, `${JSON.stringify(config, null, 2)}\n`);
    console.log(`Created ${relative(configFile)}`);
  } else {
    console.log(`Preserved project-owned ${relative(configFile)}`);
  }

  if (exists(lockFile) && !trustedPreviousLock) {
    console.warn(`Preserved unmanaged ${relative(lockFile)}; move it or merge it manually before agent-config can manage this path.`);
    safe = false;
  } else {
    const lock = {
      version: 2,
      source: 'Ked57/agent-config',
      revision,
      installedAt: new Date().toISOString(),
      detected: { runtime, typescript: isTypeScript, react: isReact, vue: isVue },
      managedFiles: nextManagedFiles,
      hashes: Object.fromEntries(nextManagedFiles.map((file) => [file, sha256(read(target(file)))]))
    };
    write(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
    console.log(`Wrote ${relative(lockFile)}`);
  }

  if (!safe) process.exitCode = 2;
};

const status = () => {
  console.log(`Project: ${projectRoot}`);
  console.log(`Detected: runtime=${runtime}, typescript=${isTypeScript}, react=${isReact}, vue=${isVue}, domainConvention=${hasDomainConvention}`);
  console.log(`Source policy revision: ${revision}`);
  const statusFiles = [policyFile, claudeFile, cursorBridgeFile, prettierIgnoreFile, configFile, lockFile, ...managedFiles.filter(([, , enabled]) => enabled).map(([destination]) => destination)];
  for (const file of statusFiles) {
    console.log(`${exists(file) ? 'present' : 'missing'} ${relative(file)}`);
  }
};

const check = () => {
  const expected = [
    policyFile,
    claudeFile,
    cursorBridgeFile,
    prettierIgnoreFile,
    configFile,
    ...managedFiles.filter(([, , enabled]) => enabled).map(([destination]) => destination),
    lockFile
  ];
  const missing = expected.filter((file) => !exists(file));
  if (missing.length) {
    for (const file of missing) console.error(`Missing ${relative(file)}`);
    process.exitCode = 1;
    return;
  }

  try {
    for (const file of expected) assertSafeTarget(file);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  let projectConfig;
  try {
    projectConfig = JSON.parse(read(configFile));
  } catch (error) {
    console.error(`Invalid ${relative(configFile)}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  const configErrors = validateProjectConfig(projectConfig);
  if (configErrors.length) {
    for (const error of configErrors) console.error(`Invalid ${relative(configFile)}: ${error}`);
    process.exitCode = 1;
    return;
  }

  const stale = [];
  if (!read(policyFile).includes(marker('shared-policy', sharedPolicy).trim())) stale.push(relative(policyFile));
  if (!read(claudeFile).includes(marker('claude-bridge', claudeBridgePolicy).trim())) stale.push(relative(claudeFile));
  if (!read(cursorBridgeFile).includes(marker('cursor-bridge', cursorBridgePolicy).trim())) stale.push(relative(cursorBridgeFile));
  if (!read(prettierIgnoreFile).includes(lineMarker('prettier-ignore', prettierIgnoreContents).trim())) stale.push(relative(prettierIgnoreFile));
  for (const [destination, contents, enabled] of managedFiles) {
    if (enabled && read(destination) !== contents) stale.push(relative(destination));
  }
  if (stale.length) {
    for (const file of stale) console.error(`Outdated managed content: ${file}`);
    process.exitCode = 1;
    return;
  }

  const lock = readLock();
  if (!isTrustedLock(lock)) {
    console.error(`Invalid managed lock metadata: ${relative(lockFile)}`);
    process.exitCode = 1;
    return;
  }
  if (lock.revision !== revision) {
    console.error(`Outdated agent-config policy: installed ${lock.revision}, source ${revision}`);
    process.exitCode = 1;
    return;
  }
  const installedManagedFiles = [...lock.managedFiles].sort();
  const expectedManagedFiles = managedFiles
    .filter(([, , enabled]) => enabled)
    .map(([destination]) => relative(destination))
    .sort();
  if (JSON.stringify(installedManagedFiles) !== JSON.stringify(expectedManagedFiles)) {
    console.error(`Invalid managed file ownership in ${relative(lockFile)}; run sync to repair it.`);
    process.exitCode = 1;
    return;
  }
  console.log(`agent-config check passed for ${projectRoot}`);
};

const readUserLock = () => {
  if (!exists(userLockFile)) return null;
  try {
    return JSON.parse(read(userLockFile));
  } catch {
    return null;
  }
};

const userOperationFor = (file) => {
  if (isInsideDirectory(configuredCodexHome, file)) return codexFiles;
  if (isInsideDirectory(configuredOpencodeHome, file)) return opencodeFiles;
  return userFiles;
};
const userDestinationForKey = (key) => {
  const current = userStandaloneFiles.find((file) => file.key === key);
  if (current) return current.destination;
  if (key === 'portable-skill' || key === 'claude:portable-skill') {
    return path.join(userHome, key.startsWith('claude:') ? '.claude' : '.agents', 'skills', 'fullstack-typescript-quality', 'SKILL.md');
  }
  const agent = /^(?:(codex|claude|cursor):)?agent:([a-z][a-z0-9-]*)\.(md|toml)$/.exec(key);
  if (agent && agent[3] === (agent[1] === 'codex' ? 'toml' : 'md')) return path.join(agent[1] === 'codex' ? configuredCodexHome : path.join(userHome, `.${agent[1] ?? 'agents'}`), 'agents', `${agent[2]}.${agent[3]}`);
  const policy = /^policy:([a-z][a-z0-9-]*)$/.exec(key);
  if (policy) return path.join(userHome, '.agents', 'policy', `${policy[1]}.md`);
  const skill = /^(claude:|antigravity:)?skill:([a-z][a-z0-9-]*):([a-zA-Z0-9_./-]+)$/.exec(key);
  if (skill && skill[3].split('/').every((part) => part && part !== '.' && part !== '..')) {
    if (skill[1] === 'antigravity:') return path.join(antigravityPluginDirectory, 'skills', skill[2], skill[3]);
    return path.join(userHome, skill[1] ? '.claude' : '.agents', 'skills', skill[2], skill[3]);
  }
  throw new Error(`Invalid managed ownership key: ${key}`);
};
const planUser = () => {
  if (!exists(userHome) || !fs.statSync(userHome).isDirectory()) throw new Error(`User home directory not found: ${userHome}`);
  // Inspect root components too: an explicitly configured root can itself be a
  // junction, and checking only its descendants would miss that escape.
  const inspectPath = (file) => {
    let current = path.parse(file).root;
    const parts = file.slice(current.length).split(path.sep).filter(Boolean);
    for (const [index, part] of parts.entries()) {
      current = path.join(current, part);
      try {
        const stat = fs.lstatSync(current);
        if (stat.isSymbolicLink()) throw new Error(`Refusing symlinked configuration path: ${current}`);
        if (index < parts.length - 1 && !stat.isDirectory()) throw new Error(`Configuration parent is not a directory: ${current}`);
        if (index === parts.length - 1 && !stat.isFile()) throw new Error(`Configuration destination is not a regular file: ${current}`);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    userOperationFor(file).assertSafe(file);
  };
  if (configuredCodexHome === path.parse(configuredCodexHome).root || configuredCodexHome === userHome || (process.env.CODEX_HOME && !path.isAbsolute(process.env.CODEX_HOME))) throw new Error('CODEX_HOME must be an absolute dedicated configuration directory');
  if (configuredOpencodeHome === path.parse(configuredOpencodeHome).root || configuredOpencodeHome === userHome || (process.env.OPENCODE_CONFIG_DIR && !path.isAbsolute(process.env.OPENCODE_CONFIG_DIR))) throw new Error('OPENCODE_CONFIG_DIR must be an absolute dedicated configuration directory');
  inspectPath(userLockFile);
  const previous = readUserLock();
  const trustedV2 = previous?.version === 2
    && isTrustedUserLock({ ...previous, version: 1 })
    && typeof previous.codexHome === 'string' && path.isAbsolute(previous.codexHome)
    && isRecord(previous.hashes)
    && Object.keys(previous.hashes).length === previous.managedFiles.length
    && previous.managedFiles.every((key) => /^[a-f0-9]{64}$/.test(previous.hashes[key]));
  if (exists(userLockFile) && !(isTrustedUserLock(previous) || trustedV2)) throw new Error('Invalid managed user lock metadata');
  const owned = new Set(previous?.managedFiles ?? []);
  // Ownership belongs to the installation root as well as the role name. A new
  // CODEX_HOME must not inherit permission to overwrite another installation.
  if (previous?.version === 2 && path.resolve(previous.codexHome) !== configuredCodexHome) {
    for (const key of owned) if (key.startsWith('codex:agent:')) owned.delete(key);
  }
  for (const key of owned) inspectPath(userDestinationForKey(key));
  const actions = [];
  const add = (destination, contents) => {
    inspectPath(destination);
    const before = exists(destination) ? read(destination) : null;
    actions.push({ destination, before, contents, action: before === contents ? 'unchanged' : before === null ? 'created' : 'updated' });
  };
  const block = (file, name, contents, header) => {
    inspectPath(file);
    const existing = exists(file) ? read(file) : null;
    if (existing === null) return add(file, `${header}${marker(name, contents)}`);
    const start = `<!-- agent-config:begin ${name} -->`;
    const end = `<!-- agent-config:end ${name} -->`;
    const occurrences = (token) => existing.split(token).length - 1;
    if (occurrences(start) > 1 || occurrences(end) > 1) throw new Error(`Duplicate managed block: ${file}`);
    const replacement = replaceManagedBlock(existing, name, contents);
    if (replacement !== null) return add(file, replacement);
    if (existing.includes(start) || existing.includes(end)) throw new Error(`Invalid managed block: ${file}`);
    add(file, `${existing.trimEnd()}\n\n${marker(name, contents)}`);
  };
  if (opencodeUserPolicyFile.toLowerCase() === userPolicyFile.toLowerCase()) throw new Error(`Duplicate destination: ${opencodeUserPolicyFile}`);
  block(userPolicyFile, 'user-policy', `${userPolicyIntro}\n\n${userPolicy}`, '# Personal agent instructions\n\n');
  block(opencodeUserPolicyFile, 'user-policy', `${userPolicyIntro}\n\n${userPolicy}`, '# Personal agent instructions\n\n');
  block(claudeUserFile, 'claude-user-bridge', claudeUserBridge, '# Claude Code personal instructions\n\n');
  const destinations = new Set([userPolicyFile.toLowerCase(), opencodeUserPolicyFile.toLowerCase(), claudeUserFile.toLowerCase(), userLockFile.toLowerCase()]);
  for (const { key, destination, contents } of userStandaloneFiles) {
    if (destinations.has(destination.toLowerCase())) throw new Error(`Duplicate destination: ${destination}`);
    destinations.add(destination.toLowerCase());
    inspectPath(destination);
    if (exists(destination) && !owned.has(key) && read(destination) !== contents) throw new Error(`Preserved unmanaged ${displayUserFile(destination)}; move or merge it before synchronization.`);
    add(destination, contents);
  }
  const keys = userStandaloneFiles.map(({ key }) => key);
  for (const key of owned) {
    if (keys.includes(key)) continue;
    const destination = userDestinationForKey(key);
    if (!exists(destination)) continue;
    const before = read(destination);
    const isAgent = /^(?:(codex|claude|cursor):)?agent:/.test(key);
    const isPolicy = /^policy:[a-z][a-z0-9-]*$/.test(key);
    const isSkill = /^(claude:|antigravity:)?skill:/.test(key) || key === 'portable-skill' || key === 'claude:portable-skill';
    const hasMarker = /^(?:# agent-config:managed|<!-- agent-config:managed -->)$/m.test(before.replace(/\r\n/g, '\n'));
    const hashMatches = previous.version === 2 && sha256(before) === previous.hashes[key];
    const removable = hashMatches && (isSkill || isPolicy || (isAgent && hasMarker));
    actions.push({ destination, before, contents: removable ? null : before, action: removable ? 'removed' : 'preserved' });
  }
  const lock = {
    version: 2,
    source: 'Ked57/agent-config',
    scope: 'user',
    codexHome: configuredCodexHome,
    revision: sha256(userStandaloneFiles.map(({ key, contents }) => `${key}\n${contents}`).join('\n') + userPolicy).slice(0, 12),
    installedAt: previous?.installedAt ?? new Date().toISOString(),
    managedFiles: keys,
    hashes: Object.fromEntries(userStandaloneFiles.map(({ key, contents }) => [key, sha256(contents)]))
  };
  add(userLockFile, `${JSON.stringify(lock, null, 2)}\n`);
  // A missing destination may still be a parent needed by another planned
  // file. Detect those collisions before execution creates any directories.
  const normalizeDestination = (file) => process.platform === 'win32' ? file.toLowerCase() : file;
  const plannedFiles = new Set(actions.map(({ destination }) => normalizeDestination(destination)));
  for (const { destination } of actions) {
    let parent = path.dirname(normalizeDestination(destination));
    while (parent !== path.dirname(parent)) {
      if (plannedFiles.has(parent)) throw new Error(`Conflicting configuration destinations: ${parent} is a parent of ${destination}`);
      parent = path.dirname(parent);
    }
  }
  return actions;
};
const showUserActions = (actions, preview = false) => {
  for (const { action, destination, before, contents } of actions) {
    if (action === 'unchanged') continue;
    console.log(`${action} ${displayUserFile(destination)}`);
    if (preview && action !== 'preserved') {
      console.log(`--- ${before === null ? '/dev/null' : displayUserFile(destination)}\n+++ ${contents === null ? '/dev/null' : displayUserFile(destination)}`);
      const lines = (value) => value ? value.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') : [];
      const oldLines = lines(before);
      const newLines = lines(contents);
      console.log(`@@ -${oldLines.length ? 1 : 0},${oldLines.length} +${newLines.length ? 1 : 0},${newLines.length} @@`);
      for (const line of oldLines) console.log(`-${line}`);
      if (before && !before.endsWith('\n')) console.log('\\ No newline at end of file');
      for (const line of newLines) console.log(`+${line}`);
      if (contents && !contents.endsWith('\n')) console.log('\\ No newline at end of file');
    }
  }
  console.log(['created', 'updated', 'removed', 'unchanged', 'preserved'].map((action) => `${action}=${actions.filter((item) => item.action === action).length}`).join(' '));
};
const runExternalCommand = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8', env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr || result.stdout || `exit ${result.status}`}`);
  }
  return result;
};
const installUser = () => {
  const actions = planUser();
  if (!dryRun) for (const { action, destination, contents } of actions) {
    const operations = userOperationFor(destination);
    if (action === 'created' || action === 'updated') operations.write(destination, contents);
    else if (action === 'removed') operations.remove(destination);
  }
  showUserActions(actions, dryRun);
  for (const line of installExternalPlugins({ userHome, opencodeConfigDir: configuredOpencodeHome, dryRun, update: updatePlugins, run: runExternalCommand })) console.log(line);
};
const statusUser = () => {
  console.log(`User home: ${userHome}\nCodex home: ${configuredCodexHome}\nOpenCode config: ${configuredOpencodeHome}`);
  for (const { destination, action } of planUser()) console.log(`${action === 'unchanged' ? 'present' : action} ${displayUserFile(destination)}`);
};
const checkUser = () => {
  const actions = planUser();
  const drift = actions.filter(({ action }) => !['unchanged', 'preserved'].includes(action));
  if (drift.length) {
    showUserActions(drift);
    process.exitCode = 1;
  } else console.log(`agent-config user check passed for ${userHome}`);
};

try {
  if (command === 'init' || command === 'sync') userScope ? installUser() : install();
  else if (command === 'check') userScope ? checkUser() : check();
  else if (command === 'status') userScope ? statusUser() : status();
  else if (command === 'help') {
    console.log(`${usage}\n\ninit/sync installs managed configuration without overwriting project-owned instructions or routing. Use --user for personal configuration shared across repositories. Add --dry-run to sync --user to preview file diffs without writing. sync --user also installs the external plugins declared in bin/external-plugins.mjs on every harness that plugin supports. Set AGENT_CONFIG_EXTERNAL_PLUGINS=skip to update policy files without contacting those marketplaces.`);
  } else {
    console.error(`Unknown command: ${command}\n${usage}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
