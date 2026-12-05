import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const hostLabel = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
const registry = `(?:(?:${hostLabel}\\.)+${hostLabel}(?::[0-9]+)?|localhost(?::[0-9]+)?|${hostLabel}:[0-9]+)`;
const component = '[a-z0-9]+(?:(?:[.]|_{1,2}|-+)[a-z0-9]+)*';
const from = new RegExp(`^FROM[ \\t]+((${registry}/${component}(?:/${component})*)(?::[A-Za-z0-9_][A-Za-z0-9_.-]{0,127})?@sha256:[0-9a-f]{64})$`);

async function pinnedBase(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  if (!entries.some(entry => entry.name === 'Dockerfile')) return undefined;
  for (const entry of entries) {
    if (entry.name === 'python' && entry.isDirectory()) continue;
    if (entry.isFile() && ['Dockerfile', '.dockerignore', 'runtime.json'].includes(entry.name)) continue;
    return undefined;
  }
  const recipe = await readFile(join(dir, 'Dockerfile'), 'utf8');
  const match = from.exec(recipe.trim());
  return match && match[2].length <= 255 ? match[1] : undefined;
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string' && !value.includes('\0');

function parseRuntime(bytes) {
  const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!object(manifest) || Object.keys(manifest).some(k => !['workdir', 'command', 'env', 'readyLog', 'ports', 'arduinoBridge'].includes(k))) {
    throw new Error('runtime.json contains unsupported fields');
  }
  const { workdir, command, env = {}, readyLog = '', ports = [], arduinoBridge = false } = manifest;
  if (!string(workdir) || !workdir.startsWith('/')) throw new Error('runtime.json workdir must be an absolute Linux path');
  if (!Array.isArray(command) || !command.length || !command.every(arg => string(arg) && arg.length)) {
    throw new Error('runtime.json command must be a nonempty array of nonempty strings');
  }
  if (!object(env)) throw new Error('runtime.json env must be an object');
  if (!string(readyLog)) throw new Error('runtime.json readyLog must be a string without NUL');
  const flags = ['--workdir', workdir];
  for (const [name, value] of Object.entries(env)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || !string(value)) throw new Error('Invalid runtime.json env name or value');
    flags.push('--env', `${name}=${value}`);
  }
  if (!Array.isArray(ports) || ports.some(port => !Number.isInteger(port) || port < 1024 || port > 65535) ||
      new Set(ports).size !== ports.length) throw new Error('runtime.json ports must contain distinct TCP ports from 1024 to 65535');
  if (typeof arduinoBridge !== 'boolean') throw new Error('runtime.json arduinoBridge must be a boolean');
  for (const port of ports) flags.push('--publish', `${port}:${port}/tcp`);
  flags.push('--entrypoint', command[0]);
  return { flags, args: command.slice(1), readyLog, arduinoBridge };
}

export async function checkLinuxBuildInputs(linuxDir) {
  const dockerfile = await readFile(join(linuxDir, 'Dockerfile'), 'utf8');
  const instructions = dockerfile.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  if (instructions.length !== 1 || !/^FROM\s/i.test(instructions[0])) return;
  let requirements;
  try {
    requirements = await readFile(join(linuxDir, 'requirements.txt'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  if (requirements.split(/\r?\n/).some(line => line.trim() && !line.trimStart().startsWith('#'))) {
    throw new Error('The Linux Dockerfile must copy and install requirements.txt. A FROM-only Dockerfile does not install dependencies.');
  }
}

export async function readRuntime(linuxDir) {
  let bytes;
  try {
    bytes = await readFile(join(linuxDir, 'runtime.json'));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
  const runtime = parseRuntime(bytes);
  return { key: createHash('sha256').update(bytes).digest('hex'), ...runtime, base: await pinnedBase(linuxDir) };
}
