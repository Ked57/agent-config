import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { baseEnv } from '../env.mjs';

export const OPENCODE_AUTH_ENV = 'AGENT_CONFIG_EVAL_OPENCODE_API_KEY';
export const PROBE_MODEL = null;

const SECRET_KEY = /(?:api[_-]?key|token|secret|password|authorization|credential)/i;
const AUTH_TEXT = /authentication|unauthorized|forbidden|invalid (?:api[-_ ]?key|token)|token (?:has )?(?:expired|revoked)|revoked/i;
const LIMIT_TEXT = /rate[ _-]?limit|usage[ _-]?limit|too many requests/i;
const TRANSIENT_TEXT = /overloaded|internal server error|service unavailable|api_error|session export failed/i;

const jsonLines = (text) => String(text ?? '').split('\n').filter((line) => line.trim()).flatMap((line) => {
  try {
    return [JSON.parse(line)];
  } catch {
    return [];
  }
});

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const readText = (file) => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const sorted = (values) => [...new Set(values)].sort();

function liveConfigFile(env, home) {
  return path.join(env.OPENCODE_CONFIG_DIR ? path.resolve(env.OPENCODE_CONFIG_DIR) : path.join(home, '.config', 'opencode'), 'opencode.json');
}

function modelReference(value) {
  if (value && typeof value === 'object') return `${value.providerID}/${value.model}${value.variant ? `#${value.variant}` : ''}`;
  return String(value ?? '');
}

function modelParts(reference) {
  const match = /^([^/#]+)\/([^/#]+)(?:#(.+))?$/.exec(modelReference(reference));
  if (!match) throw new Error(`OpenCode model must be provider/model: ${modelReference(reference)}`);
  return { providerID: match[1], modelID: match[2], variant: match[3] ?? null };
}

function secretValue(value, env, home) {
  if (typeof value !== 'string') return null;
  const fromEnv = /^\{env:([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(value);
  if (fromEnv) return env[fromEnv[1]] ?? null;
  const fromFile = /^\{file:(.+)\}$/.exec(value);
  if (fromFile) {
    const requested = fromFile[1].replace(/^~\//, '');
    const file = path.isAbsolute(fromFile[1]) ? fromFile[1] : path.join(home, requested);
    try {
      return fs.readFileSync(file, 'utf8').trim();
    } catch {
      return null;
    }
  }
  return value;
}

function hasSecret(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => SECRET_KEY.test(key) || hasSecret(child));
}

export function opencodeAuthEnv(env = process.env, home = os.homedir(), providerID = 'strata', provider = null) {
  const variable = providerID.replace(/[^A-Za-z0-9]/g, '_').toUpperCase();
  const direct = env[OPENCODE_AUTH_ENV] ?? env.OPENCODE_API_KEY ?? env[`${variable}_API_KEY`];
  if (direct) return { [OPENCODE_AUTH_ENV]: direct };
  const configDir = env.OPENCODE_CONFIG_DIR ? path.resolve(env.OPENCODE_CONFIG_DIR) : path.join(home, '.config', 'opencode');
  try {
    const key = fs.readFileSync(path.join(configDir, `${providerID}.key`), 'utf8').trim();
    if (key) return { [OPENCODE_AUTH_ENV]: key };
  } catch {
  }
  const configured = provider?.settings?.apiKey ?? provider?.options?.apiKey;
  const key = secretValue(configured, env, home);
  if (key) return { [OPENCODE_AUTH_ENV]: key };
  throw new Error(`No OpenCode credentials for ${providerID}: set OPENCODE_API_KEY, ${variable}_API_KEY, or provide the provider key file.`);
}

function sanitizeSecrets(value, key = '') {
  if (key && /api[_-]?key/i.test(key)) return `{env:${OPENCODE_AUTH_ENV}}`;
  if (key && SECRET_KEY.test(key)) return undefined;
  if (Array.isArray(value)) return value.map((entry) => sanitizeSecrets(entry)).filter((entry) => entry !== undefined);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).flatMap(([childKey, child]) => {
      const clean = sanitizeSecrets(child, childKey);
      return clean === undefined ? [] : [[childKey, clean]];
    }));
  }
  return value;
}

function providerConfig(live, reference, mcpConfig = null) {
  const { providerID, modelID, variant } = modelParts(reference);
  const provider = live.providers?.[providerID] ?? live.provider?.[providerID];
  if (!provider) throw new Error(`OpenCode provider ${providerID} is not present in the live config`);
  const settings = sanitizeSecrets({ ...(provider.options ?? {}), ...(provider.settings ?? {}) });
  const model = provider.models?.[modelID] ? { [modelID]: sanitizeSecrets(provider.models[modelID]) } : {};
  const config = {
    $schema: 'https://opencode.ai/config.json',
    model: `${providerID}/${modelID}${variant ? `#${variant}` : ''}`,
    update: 'disable',
    share: 'disabled',
    providers: {
      [providerID]: {
        package: provider.package,
        name: provider.name,
        settings,
        models: model
      }
    },
    plugins: [],
    mcp: { servers: {} }
  };
  if (mcpConfig) {
    const claude = readJson(mcpConfig);
    config.mcp = {
      servers: Object.fromEntries(Object.entries(claude.mcpServers ?? {}).map(([name, server]) => [name, {
        type: 'local',
        command: [server.command, ...(server.args ?? [])],
        environment: server.env ?? {}
      }]))
    };
  }
  return config;
}

export function writeEvalConfig({ home, model = null, mcpConfig = null, liveEnv = process.env }) {
  const liveHome = liveEnv.HOME ?? os.homedir();
  const live = readJson(liveConfigFile(liveEnv, liveHome));
  const reference = modelReference(model ?? live.model);
  const { providerID } = modelParts(reference);
  const provider = live.providers?.[providerID] ?? live.provider?.[providerID];
  if (!provider) throw new Error(`OpenCode provider ${providerID} is not present in the live config`);
  const auth = hasSecret(provider.options ?? {}) || hasSecret(provider.settings ?? {})
    ? opencodeAuthEnv(liveEnv, liveHome, providerID, provider)
    : {};
  const config = providerConfig(live, reference, mcpConfig);
  const directory = path.join(home, '.config', 'opencode');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'opencode.json'), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  return { auth, config, model: config.model };
}

function openCodeEnv(home, tmp) {
  return {
    OPENCODE_CONFIG_DIR: path.join(home, '.config', 'opencode'),
    OPENCODE_DB: path.join(home, '.opencode', 'opencode.db'),
    XDG_CONFIG_HOME: path.join(home, '.config'),
    XDG_DATA_HOME: path.join(home, '.local', 'share'),
    XDG_CACHE_HOME: path.join(home, '.cache'),
    ...(tmp ? { TMPDIR: tmp, TMP: tmp, TEMP: tmp } : {})
  };
}

function runProcess({ args, cwd, env, stdoutFile = null, stderrFile = null, timeoutMs }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const out = stdoutFile ? fs.openSync(stdoutFile, 'w') : 'pipe';
    const err = stderrFile ? fs.openSync(stderrFile, 'w') : 'pipe';
    const child = spawn('opencode', args, { cwd, env, stdio: ['ignore', out, err], detached: true });
    let stdout = '';
    let stderr = '';
    let settled = false;
    if (out === 'pipe') child.stdout.on('data', (chunk) => { stdout += chunk; });
    if (err === 'pipe') child.stderr.on('data', (chunk) => { stderr += chunk; });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch {
      }
    }, timeoutMs);
    const finish = (code, signal = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { process.kill(-child.pid, 'SIGKILL'); } catch {
      }
      if (typeof out === 'number') fs.closeSync(out);
      if (typeof err === 'number') fs.closeSync(err);
      resolve({ exitCode: code, signal, timedOut, wallMs: Date.now() - started, stdout, stderr });
    };
    child.on('error', () => finish(-1));
    child.on('close', finish);
  });
}

function projectRoots(cwd) {
  const roots = [];
  for (let directory = cwd; ; directory = path.dirname(directory)) {
    roots.push(directory);
    if (fs.existsSync(path.join(directory, '.git'))) break;
    if (path.dirname(directory) === directory) return [cwd];
  }
  return roots;
}

function filesBelow(directory, predicate, maxDepth = 6) {
  const found = [];
  if (!fs.existsSync(directory)) return found;
  const visit = (current, depth) => {
    if (depth > maxDepth) return;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['node_modules', '.git'].includes(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        const skillFile = path.join(full, 'SKILL.md');
        if (entry.name !== 'skills' && entry.name !== 'skill' && fs.existsSync(skillFile)) {
          if (predicate(skillFile, depth + 1)) found.push(skillFile);
          continue;
        }
        visit(full, depth + 1);
      } else if (entry.isFile() && predicate(full, depth)) found.push(full);
    }
  };
  visit(directory, 0);
  return found;
}

function skillIds(root) {
  const ids = [];
  for (const file of filesBelow(root, (file, depth) => (depth === 0 && file.endsWith('.md')) || path.basename(file) === 'SKILL.md')) {
    const relative = path.relative(root, file);
    ids.push(depthName(relative));
  }
  return ids;
}

function depthName(relative) {
  if (path.basename(relative) === 'SKILL.md') return path.basename(path.dirname(relative));
  return path.basename(relative, path.extname(relative));
}

function componentNames(roots, extensions = ['.md']) {
  const names = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isFile() && extensions.some((extension) => entry.name.endsWith(extension))) names.push(path.basename(entry.name, path.extname(entry.name)));
    }
  }
  return sorted(names);
}

function pluginNames(roots) {
  const plugins = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.(?:cjs|mjs|js|ts)$/.test(entry.name)) continue;
      plugins.push({ name: path.basename(entry.name, path.extname(entry.name)), path: path.join(root, entry.name), source: 'opencode', version: null });
    }
  }
  return plugins.sort((a, b) => a.name.localeCompare(b.name));
}

function globalRoots(home, kind) {
  if (kind === 'skills') return [path.join(home, '.claude', 'skills'), path.join(home, '.agents', 'skills'), path.join(home, '.config', 'opencode', 'skills'), path.join(home, '.config', 'opencode', 'skill')];
  if (kind === 'agents') return [path.join(home, '.config', 'opencode', 'agents'), path.join(home, '.config', 'opencode', 'agent')];
  if (kind === 'commands') return [path.join(home, '.config', 'opencode', 'commands'), path.join(home, '.config', 'opencode', 'command')];
  return [path.join(home, '.config', 'opencode', 'plugins')];
}

function projectRootsFor(home, cwd, kind) {
  const roots = [...globalRoots(home, kind)];
  for (const directory of projectRoots(cwd)) {
    if (kind === 'skills') roots.push(path.join(directory, '.opencode', 'skills'), path.join(directory, '.opencode', 'skill'), path.join(directory, '.claude', 'skills'), path.join(directory, '.agents', 'skills'));
    else if (kind === 'agents' || kind === 'commands') roots.push(path.join(directory, '.opencode', `${kind === 'agents' ? 'agents' : 'commands'}`), path.join(directory, '.opencode', kind === 'agents' ? 'agent' : 'command'));
    else roots.push(path.join(directory, '.opencode', 'plugins'));
  }
  return roots;
}

function instructionFiles(home, cwd, rawText) {
  const files = new Set();
  const add = (file) => {
    if (file && fs.existsSync(file) && fs.statSync(file).isFile()) files.add(file);
  };
  const global = path.join(home, '.config', 'opencode', 'AGENTS.md');
  add(fs.existsSync(global) ? global : path.join(home, '.claude', 'CLAUDE.md'));
  const roots = projectRoots(cwd);
  for (const directory of roots) {
    const agents = path.join(directory, 'AGENTS.md');
    add(fs.existsSync(agents) ? agents : path.join(directory, 'CLAUDE.md'));
  }
  for (const event of jsonLines(rawText)) {
    if (event.type !== 'tool_use') continue;
    const input = event.part?.state?.input ?? {};
    const candidate = input.file_path ?? input.path;
    if (typeof candidate === 'string' && /(?:^|\/)(?:AGENTS|CLAUDE)(?:\.local)?\.md$/.test(candidate)) add(path.isAbsolute(candidate) ? candidate : path.resolve(cwd, candidate));
  }
  return [...files].sort();
}

function projectMcpNames(cwd) {
  const names = new Set();
  for (const directory of projectRoots(cwd)) {
    for (const name of ['opencode.json', 'opencode.jsonc']) {
      const file = path.join(directory, name);
      if (!fs.existsSync(file)) continue;
      try {
        const config = readJson(file);
        for (const server of Object.keys(config.mcp?.servers ?? config.mcp ?? {})) names.add(server);
      } catch {
      }
    }
  }
  return [...names].sort();
}

export function initFor({ home, cwd, model, mcpServers = [] }) {
  const skillRoots = projectRootsFor(home, cwd, 'skills');
  const skills = sorted(skillRoots.flatMap(skillIds));
  const agents = componentNames(projectRootsFor(home, cwd, 'agents'));
  const commands = componentNames(projectRootsFor(home, cwd, 'commands'));
  const plugins = pluginNames(projectRootsFor(home, cwd, 'plugins'));
  return {
    type: 'system',
    subtype: 'init',
    cwd,
    model,
    skills,
    plugins,
    agents,
    mcp_servers: mcpServers,
    slash_commands: commands,
    memory_paths: {
      opencode: path.join(home, '.config', 'opencode'),
      database: path.join(home, '.opencode')
    }
  };
}

function toolBlock(event) {
  const part = event.part ?? {};
  const rawName = String(part.tool ?? part.name ?? 'tool');
  const names = { read: 'Read', shell: 'Bash', bash: 'Bash', skill: 'Skill', write: 'Write', edit: 'Edit', task: 'Task', agent: 'Agent' };
  const name = names[rawName] ?? rawName;
  const input = part.state?.input ?? {};
  const normalized = { ...input };
  if (name === 'Read' && input.path && !input.file_path) normalized.file_path = input.path;
  if (name === 'Skill' && !input.skill) normalized.skill = input.id ?? input.name;
  return { name, input: normalized };
}

function assistantToolEvent(event, model) {
  const { name, input } = toolBlock(event);
  return { type: 'assistant', opencodeNormalized: true, message: { model, content: [{ type: 'tool_use', name, input }] } };
}

function finalText(session, rawEvents) {
  let text = '';
  for (const message of session?.messages ?? []) {
    if (message.type !== 'assistant') continue;
    for (const block of message.content ?? []) if (block.type === 'text') text = block.text ?? text;
  }
  if (text) return text;
  for (const event of rawEvents) if (event.type === 'text') text = event.part?.text ?? text;
  return text;
}

function resultEvent({ session, rawEvents, model, exitCode, timedOut, wallMs }) {
  const info = session?.info ?? {};
  const actual = info.model?.providerID && info.model.id ? `${info.model.providerID}/${info.model.id}` : null;
  const mismatch = actual && actual !== model.split('#')[0];
  const success = exitCode === 0 && !timedOut && info.outcome === 'succeeded' && !mismatch;
  const tokens = info.tokens ?? {};
  const turns = session ? (session.messages ?? []).filter((message) => message.type === 'assistant').length : rawEvents.filter((event) => event.type === 'step_finish').length;
  const duration = info.time?.updated && info.time?.created ? info.time.updated - info.time.created : wallMs;
  return {
    type: 'result',
    subtype: success ? 'success' : 'error',
    is_error: !success,
    num_turns: turns,
    duration_ms: duration,
    total_cost_usd: info.cost ?? null,
    result: mismatch ? `Expected ${model}, received ${actual}` : finalText(session, rawEvents),
    model: mismatch ? actual : model,
    usage: {
      input_tokens: tokens.input ?? 0,
      output_tokens: tokens.output ?? 0,
      reasoning_tokens: tokens.reasoning ?? 0,
      cache_read_input_tokens: tokens.cache?.read ?? 0,
      cache_creation_input_tokens: tokens.cache?.write ?? 0
    }
  };
}

export function normalizeTranscript({ rawText, session, init, exitCode, timedOut, wallMs }) {
  const rawEvents = jsonLines(rawText);
  const model = init.model;
  const events = [init];
  for (const event of rawEvents) {
    events.push(event);
    if (event.type === 'tool_use') events.push(assistantToolEvent(event, model));
  }
  events.push(resultEvent({ session, rawEvents, model, exitCode, timedOut, wallMs }));
  return `${events.map((event) => JSON.stringify(event)).join('\n')}\n`;
}

export function writeSessionLog({ home, session, cwd, rawText }) {
  if (!session?.info?.id) return;
  const events = [];
  for (const message of session.messages ?? []) {
    if (message.type === 'user') events.push({ type: 'user', message: { role: 'user', content: message.text ?? '' } });
  }
  const files = instructionFiles(home, cwd, rawText);
  if (files.length) events.push({ type: 'attachment', attachment: { type: 'instructions', files: files.map((file) => ({ path: file, type: 'User', content: readText(file) })) } });
  events.push({ type: 'cost-state', totalCostUSD: session.info.cost ?? 0 });
  const directory = path.join(home, '.opencode', 'sessions');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, `${session.info.id}.jsonl`), `${events.map((event) => JSON.stringify(event)).join('\n')}\n`);
}

export function parseTranscript(text) {
  const events = jsonLines(text);
  const normalizedTools = events.some((event) => event.opencodeNormalized && event.type === 'assistant');
  const result = {
    model: null,
    events: { reads: [], commands: [], skills: [] },
    toolCalls: 0,
    toolsByName: {},
    turns: null,
    durationMs: null,
    costUsd: null,
    usage: null,
    resultText: '',
    subtype: null,
    isError: null
  };
  const tool = (name, input = {}) => {
    result.toolCalls += 1;
    result.toolsByName[name] = (result.toolsByName[name] ?? 0) + 1;
    if (name === 'Bash' && input.command) result.events.commands.push(String(input.command));
    if (name === 'Read' && (input.file_path || input.path)) result.events.reads.push(String(input.file_path ?? input.path));
    if (name === 'Skill' && (input.skill || input.id)) result.events.skills.push(String(input.skill ?? input.id));
  };
  for (const event of events) {
    if (event.type === 'system' && event.subtype === 'init') result.model = event.model ?? result.model;
    if (event.type === 'assistant') {
      for (const block of event.message?.content ?? []) if (block.type === 'tool_use') tool(block.name, block.input ?? {});
    } else if (event.type === 'tool_use' && !normalizedTools) {
      const { name, input } = toolBlock(event);
      tool(name, input);
    } else if (event.type === 'text' && !result.resultText) result.resultText = event.part?.text ?? '';
    if (event.type === 'result') {
      const usage = event.usage ?? {};
      result.usage = {
        inputTokens: usage.input_tokens ?? 0,
        outputTokens: usage.output_tokens ?? 0,
        reasoningTokens: usage.reasoning_tokens ?? 0,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: usage.cache_creation_input_tokens ?? 0
      };
      result.costUsd = event.total_cost_usd ?? null;
      result.durationMs = event.duration_ms ?? null;
      result.turns = event.num_turns ?? null;
      result.resultText = event.result ?? result.resultText;
      result.subtype = event.subtype ?? null;
      result.isError = event.is_error ?? null;
      result.model = event.model ?? result.model;
    }
  }
  return result;
}

export function providerFailure(output = '', stderr = '') {
  const events = jsonLines(output);
  const result = [...events].reverse().find((event) => event.type === 'result') ?? null;
  if (result && !result.is_error && result.subtype === 'success') return null;
  const error = events.find((event) => event.type === 'error')?.error;
  const text = [error?.data?.message, error?.message, result?.result, result?.error, result?.api_error, stderr].filter(Boolean).join('\n');
  const status = result?.api_error_status ?? error?.data?.statusCode ?? Number(/(?:^|\D)(401|403|429|500|502|503|504)(?:\D|$)/.exec(text)?.[1] ?? 0);
  if (status === 401 || status === 403 || AUTH_TEXT.test(text)) return { kind: 'auth', message: text.trim().split('\n')[0].slice(0, 300), resets: null };
  if (status === 429 || LIMIT_TEXT.test(text)) return { kind: 'usage-limit', message: text.trim().split('\n')[0].slice(0, 300), resets: null };
  if (status >= 500 || TRANSIENT_TEXT.test(text)) return { kind: 'transient', message: text.trim().split('\n')[0].slice(0, 300), resets: null };
  const parsed = parseTranscript(output);
  const below = (value, max) => typeof value === 'number' && value <= max;
  const noWork = !(result?.total_cost_usd > 0) && parsed.toolCalls === 0
    && (result ? below(result.num_turns, 1) || below(result.duration_ms, 20000) : events.some((event) => event.type === 'system' && event.subtype === 'init') && !events.some((event) => event.type === 'assistant' || event.type === 'tool_use'));
  if ((!result || result.is_error) && noWork) return { kind: 'transient', message: 'session ended without usable work', resets: null };
  return null;
}

async function mcpStatus({ home, cwd, tmp, env, names }) {
  if (!names.length) return [];
  const result = await runProcess({ args: ['api', '--standalone', 'get', '/api/mcp'], cwd, env, timeoutMs: 60000 });
  let data = [];
  if (result.exitCode === 0) {
    try {
      const response = JSON.parse(result.stdout);
      data = Array.isArray(response.data) ? response.data : [];
    } catch {
    }
  }
  return names.map((name) => {
    const server = data.find((entry) => entry.name === name);
    return { name, status: server?.status ?? 'unknown' };
  });
}

async function executeSession({ home, cwd, tmp, prompt, model = null, transcriptPath = null, stderrPath = null, timeoutMs, env = {}, mcpConfig = null, writeSession = true }) {
  fs.mkdirSync(cwd, { recursive: true });
  fs.mkdirSync(tmp, { recursive: true });
  fs.mkdirSync(path.dirname(openCodeEnv(home, tmp).OPENCODE_DB), { recursive: true });
  const { auth, model: modelRef } = writeEvalConfig({ home, model, mcpConfig });
  const childEnv = { ...env, ...baseEnv(home, tmp), ...openCodeEnv(home, tmp), ...auth };
  const args = ['run', '--standalone', '--format', 'json', '--archived', '--model', modelRef, '--', prompt];
  const result = await runProcess({ args, cwd, env: childEnv, stdoutFile: transcriptPath, stderrFile: stderrPath, timeoutMs });
  const rawText = transcriptPath ? readText(transcriptPath) : result.stdout;
  let stderr = stderrPath ? readText(stderrPath) : result.stderr;
  const rawEvents = jsonLines(rawText);
  const sessionID = rawEvents.map((event) => event.sessionID ?? event.part?.sessionID).find(Boolean) ?? null;
  let session = null;
  let exportError = null;
  if (sessionID) {
    const exportPath = path.join(tmp, `session-${sessionID}.json`);
    const exportStderr = path.join(tmp, `session-${sessionID}.stderr.log`);
    const exported = await runProcess({ args: ['session', 'export', '--standalone', sessionID], cwd, env: childEnv, stdoutFile: exportPath, stderrFile: exportStderr, timeoutMs: 60000 });
    if (exported.exitCode === 0) {
      try {
        session = readJson(exportPath);
      } catch {
        exportError = `OpenCode session export returned invalid JSON (exit ${exported.exitCode})`;
      }
    } else exportError = `OpenCode session export failed (exit ${exported.exitCode})`;
    if (exportError) {
      stderr += `\n${exportError}\n`;
      if (stderrPath) fs.appendFileSync(stderrPath, `${exportError}\n`);
    }
  }
  const explicitMcp = mcpConfig ? Object.keys(readJson(mcpConfig).mcpServers ?? {}) : [];
  const mcpServers = await mcpStatus({ home, cwd, tmp, env: childEnv, names: [...new Set([...explicitMcp, ...projectMcpNames(cwd)])] });
  const init = initFor({ home, cwd, model: modelRef, mcpServers });
  const transcript = normalizeTranscript({ rawText, session, init, exitCode: result.exitCode, timedOut: result.timedOut, wallMs: result.wallMs });
  if (transcriptPath) fs.writeFileSync(transcriptPath, transcript);
  if (writeSession && session) writeSessionLog({ home, session, cwd, rawText });
  return { ...result, stdout: rawText, stderr, transcript, session, init };
}

export const opencodeProvider = {
  name: 'opencode',
  parseTranscript,
  providerFailure,
  transcriptFile: 'transcript.jsonl',
  claudePlugins: false,
  sessionRoot: (home) => path.join(home, '.opencode', 'sessions'),

  async runAgent(options) {
    return executeSession({ ...options, writeSession: true });
  },

  async probe({ home, cwd, tmp, transcriptPath, model = PROBE_MODEL, timeoutMs = 3 * 60 * 1000 }) {
    const result = await executeSession({ home, cwd, tmp, prompt: 'Reply with the single word ok.', model, transcriptPath, stderrPath: path.join(tmp, 'probe-stderr.log'), timeoutMs, writeSession: true });
    const parsed = parseTranscript(result.transcript);
    if (result.exitCode !== 0 || parsed.subtype !== 'success') throw new Error(`OpenCode probe failed: ${parsed.resultText || result.stderr.trim().split('\n')[0] || `exit ${result.exitCode}`}`);
    return result.transcript;
  },

  async ask({ home, prompt, model, effort, timeoutMs = 10 * 60 * 1000 }) {
    fs.mkdirSync(home, { recursive: true });
    const callHome = fs.mkdtempSync(path.join(home, 'opencode-'));
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-judge-cwd-'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-judge-tmp-'));
    try {
      const result = await executeSession({ home: callHome, cwd, tmp, prompt, model, transcriptPath: null, stderrPath: null, timeoutMs, writeSession: false });
      const parsed = parseTranscript(result.transcript);
      const failure = providerFailure(result.transcript, result.stderr);
      if (failure) throw Object.assign(new Error(`OpenCode judge stopped by the provider (${failure.kind}): ${failure.message}`), { providerFailure: failure });
      if (result.exitCode !== 0 || parsed.subtype !== 'success') throw new Error(`OpenCode judge exited ${result.exitCode}: ${parsed.resultText || result.stderr.trim().split('\n')[0] || 'no result'}`);
      return { text: parsed.resultText, costUsd: parsed.costUsd ?? 0 };
    } finally {
      fs.rmSync(callHome, { recursive: true, force: true });
      fs.rmSync(cwd, { recursive: true, force: true });
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
};
