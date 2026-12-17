import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const REAL_ENV_MODULE = fileURLToPath(new URL('../src/config/env.js', import.meta.url));
const require = createRequire(import.meta.url);
const DOTENV_URL = pathToFileURL(require.resolve('dotenv')).href;
const ZOD_URL = pathToFileURL(require.resolve('zod')).href;

const REQUIRED_FAKE_ENV = Object.freeze({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/fabfoods_env_test',
  CLIENT_ORIGIN: 'http://localhost:5173',
  ACCESS_TOKEN_SECRET: 'test-access-token-secret-32-chars!!',
  REFRESH_TOKEN_PEPPER: 'test-refresh-token-pepper-32-chars!',
});

const BEHAVIOR_KEYS = Object.freeze([
  ...Object.keys(REQUIRED_FAKE_ENV),
  'LOG_LEVEL',
  'EMAIL_FROM_NAME',
  'EMAIL_LOGO_URL',
  'PUBLIC_BASE_URL',
]);

function snapshotEnv() {
  return { ...process.env };
}

function restoreEnv(snapshot) {
  for (const key of Object.keys(process.env)) {
    if (!(key in snapshot)) delete process.env[key];
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (process.env[key] !== value) process.env[key] = value;
  }
}

function readRequiredEnvKeysFromSource() {
  const source = readFileSync(REAL_ENV_MODULE, 'utf8');
  const match = source.match(/export const REQUIRED_ENV_KEYS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  if (!match) {
    throw new Error('Could not locate REQUIRED_ENV_KEYS in src/config/env.js');
  }
  const keys = [...match[1].matchAll(/'([A-Z0-9_]+)'/g)].map((entry) => entry[1]);
  if (keys.length === 0) {
    throw new Error('REQUIRED_ENV_KEYS was found but no keys were parsed from src/config/env.js');
  }
  return keys;
}

function resolveEnvExamplePath() {
  const candidates = [
    fileURLToPath(new URL('../.env.example', import.meta.url)),
    fileURLToPath(new URL('../../.env.example', import.meta.url)),
  ];

  for (const candidate of candidates) {
    try {
      readFileSync(candidate, 'utf8');
      return candidate;
    } catch {
      // try next candidate
    }
  }

  return candidates[0];
}

function writeEnvFile(filePath, entries) {
  writeFileSync(
    filePath,
    `${Object.entries(entries)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n')}\n`,
    'utf8',
  );
}

function copyEnvLoaderToTemp(moduleDir) {
  const source = readFileSync(REAL_ENV_MODULE, 'utf8');
  const dotenvPattern = /from ['"]dotenv['"];/;
  const zodPattern = /from ['"]zod['"];/;
  if (!dotenvPattern.test(source) || !zodPattern.test(source)) {
    throw new Error(
      'Expected dotenv and zod import specifiers were not found in src/config/env.js; update the test import rewrite deliberately.',
    );
  }

  // The copied loader runs from a temp directory, so bare package imports are rewritten
  // to absolute file URLs resolved from this repository. This avoids reading real .env files.
  const rewritten = source
    .replace(dotenvPattern, `from '${DOTENV_URL}';`)
    .replace(zodPattern, `from '${ZOD_URL}';`);

  const modulePath = path.join(moduleDir, 'env.js');
  writeFileSync(modulePath, rewritten, 'utf8');
  return modulePath;
}

function makeTempEnvWorkspace() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fabfoods-env-'));
  try {
    // Mirror <workspace>/backend/src/config/env.js so all three configured dotenv
    // paths resolve inside this temp workspace (including ../../../.env).
    const moduleDir = path.join(root, 'workspace', 'backend', 'src', 'config');
    mkdirSync(moduleDir, { recursive: true });
    const modulePath = copyEnvLoaderToTemp(moduleDir);

    return {
      root,
      modulePath,
      srcEnvPath: path.join(root, 'workspace', 'backend', 'src', '.env'),
      repoRootEnvPath: path.join(root, 'workspace', 'backend', '.env'),
      monorepoRootEnvPath: path.join(root, 'workspace', '.env'),
    };
  } catch (error) {
    rmSync(root, { recursive: true, force: true });
    throw error;
  }
}

async function importFreshEnvModule(modulePath, label) {
  vi.resetModules();
  const url = pathToFileURL(modulePath);
  url.searchParams.set('case', label);
  return import(url.href);
}

function clearBehaviorKeys() {
  for (const key of BEHAVIOR_KEYS) {
    delete process.env[key];
  }
}

describe('environment example', () => {
  it('documents every required environment key', () => {
    const contents = readFileSync(resolveEnvExamplePath(), 'utf8');

    for (const key of readRequiredEnvKeysFromSource()) {
      expect(contents).toMatch(new RegExp(`^${key}=`, 'm'));
    }
  });

  it('does not contain real-looking production secrets', () => {
    const contents = readFileSync(resolveEnvExamplePath(), 'utf8');

    expect(contents).not.toMatch(/mongodb\+srv:\/\/.+@/);
  });
});

describe('environment loading', () => {
  it('declares standalone and monorepo dotenv paths in precedence order without overriding existing values', () => {
    const envSource = readFileSync(REAL_ENV_MODULE, 'utf8');

    expect(envSource).toContain('export const ENV_FILE_PATHS = Object.freeze([');
    expect(envSource.indexOf('srcEnvPath,')).toBeLessThan(envSource.indexOf('repoRootEnvPath,'));
    expect(envSource.indexOf('repoRootEnvPath,')).toBeLessThan(
      envSource.indexOf('monorepoRootEnvPath,'),
    );
    expect(envSource).toContain("path.resolve(currentDir, '../.env')");
    expect(envSource).toContain("path.resolve(currentDir, '../../.env')");
    expect(envSource).toContain("path.resolve(currentDir, '../../../.env')");
    expect(envSource).toContain('for (const envPath of ENV_FILE_PATHS)');
    expect(envSource).toContain('dotenv.config({ path: envPath });');
    expect(envSource).not.toContain('override: true');
  });
});

describe('environment loading precedence', () => {
  let tempRoot;
  let envSnapshot;

  afterEach(() => {
    try {
      if (envSnapshot) restoreEnv(envSnapshot);
    } finally {
      envSnapshot = undefined;
      vi.resetModules();
      if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
      tempRoot = undefined;
    }
  });

  it('loads the first existing dotenv file first and never overrides existing process env or earlier values', async () => {
    envSnapshot = snapshotEnv();
    const workspace = makeTempEnvWorkspace();
    tempRoot = workspace.root;

    clearBehaviorKeys();
    for (const [key, value] of Object.entries(REQUIRED_FAKE_ENV)) {
      process.env[key] = value;
    }
    process.env.LOG_LEVEL = 'warn';

    writeEnvFile(workspace.srcEnvPath, {
      LOG_LEVEL: 'debug',
      EMAIL_FROM_NAME: 'from-src-env',
    });
    writeEnvFile(workspace.repoRootEnvPath, {
      LOG_LEVEL: 'error',
      EMAIL_FROM_NAME: 'from-repo-root-env',
      EMAIL_LOGO_URL: 'https://example.test/repo-root-logo.png',
    });
    writeEnvFile(workspace.monorepoRootEnvPath, {
      LOG_LEVEL: 'error',
      EMAIL_FROM_NAME: 'from-monorepo-root-env',
      EMAIL_LOGO_URL: 'https://example.test/monorepo-logo.png',
      PUBLIC_BASE_URL: 'https://example.test/monorepo-public',
    });

    const mod = await importFreshEnvModule(workspace.modulePath, 'all-present');

    expect(mod.ENV_FILE_PATHS).toEqual([
      workspace.srcEnvPath,
      workspace.repoRootEnvPath,
      workspace.monorepoRootEnvPath,
    ]);
    expect(process.env.LOG_LEVEL).toBe('warn');
    expect(process.env.EMAIL_FROM_NAME).toBe('from-src-env');
    expect(process.env.EMAIL_LOGO_URL).toBe('https://example.test/repo-root-logo.png');
    expect(process.env.PUBLIC_BASE_URL).toBe('https://example.test/monorepo-public');
    expect(mod.env.LOG_LEVEL).toBe('warn');
    expect(mod.env.EMAIL_FROM_NAME).toBe('from-src-env');
    expect(mod.env.EMAIL_LOGO_URL).toBe('https://example.test/repo-root-logo.png');
    expect(mod.env.PUBLIC_BASE_URL).toBe('https://example.test/monorepo-public');
  });

  it('loads the third monorepo-root dotenv file when earlier dotenv files are absent', async () => {
    envSnapshot = snapshotEnv();
    const workspace = makeTempEnvWorkspace();
    tempRoot = workspace.root;

    clearBehaviorKeys();
    writeEnvFile(workspace.monorepoRootEnvPath, {
      ...REQUIRED_FAKE_ENV,
      LOG_LEVEL: 'info',
      EMAIL_FROM_NAME: 'from-monorepo-root-only',
    });

    const mod = await importFreshEnvModule(workspace.modulePath, 'monorepo-only');

    expect(mod.ENV_FILE_PATHS[2]).toBe(workspace.monorepoRootEnvPath);
    expect(process.env.EMAIL_FROM_NAME).toBe('from-monorepo-root-only');
    expect(process.env.LOG_LEVEL).toBe('info');
    expect(process.env.MONGODB_URI).toBe(REQUIRED_FAKE_ENV.MONGODB_URI);
    expect(mod.env.EMAIL_FROM_NAME).toBe('from-monorepo-root-only');
    expect(mod.env.LOG_LEVEL).toBe('info');
  });
});
