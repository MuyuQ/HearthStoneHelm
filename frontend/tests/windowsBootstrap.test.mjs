import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  isWindowsStorePythonAlias,
  findWindowsUv,
  findRealWindowsPython,
  buildWindowsEnvProbeFallback,
  buildWindowsBootstrapPsCommand,
  buildWindowsBootstrapPsArgs,
} = require('../../desktop/windows-bootstrap.cjs');

test('isWindowsStorePythonAlias detects WindowsApps python stubs regardless of slashes or case', () => {
  assert.equal(
    isWindowsStorePythonAlias('C:\\Users\\Alice\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe'),
    true
  );
  assert.equal(
    isWindowsStorePythonAlias('c:/users/alice/appdata/local/microsoft/windowsapps/python3.exe'),
    true
  );
  assert.equal(
    isWindowsStorePythonAlias('C:\\Users\\Alice\\AppData\\Local\\Programs\\Python\\Python312\\python.exe'),
    false
  );
  assert.equal(
    isWindowsStorePythonAlias('D:\\HearthStoneHelm\\.venv\\Scripts\\python.exe'),
    false
  );
});

test('findRealWindowsPython skips WindowsApps stubs in PATH and picks real Python', () => {
  const storeStub = 'C:\\Users\\Alice\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe';
  const realPy = 'D:\\Python312\\python.exe';
  const existing = new Set([storeStub.toLowerCase(), realPy.toLowerCase()]);
  const existsSync = (p) => existing.has(String(p).toLowerCase());

  const env = {
    LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local',
    ProgramFiles: 'C:\\Program Files',
    Path: 'C:\\Users\\Alice\\AppData\\Local\\Microsoft\\WindowsApps;D:\\Python312',
  };

  assert.equal(
    findRealWindowsPython({ projectRoot: 'C:\\App\\runtime', env, existsSync, pathMod: path.win32 }),
    realPy
  );

  // When only the WindowsApps stub exists, return null (never return the 9009 stub!)
  const onlyStore = new Set([storeStub.toLowerCase()]);
  assert.equal(
    findRealWindowsPython({
      projectRoot: 'C:\\App\\runtime',
      env,
      existsSync: (p) => onlyStore.has(String(p).toLowerCase()),
      pathMod: path.win32,
    }),
    null
  );
});

test('findWindowsUv discovers uv in .local/bin, .cargo/bin, WinGet Links, and PATH', () => {
  const wingetUv = 'C:\\Users\\Alice\\AppData\\Local\\Microsoft\\WinGet\\Links\\uv.exe';
  const existing = new Set([wingetUv.toLowerCase()]);
  const found = findWindowsUv({
    homeDir: 'C:\\Users\\Alice',
    env: { LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local', Path: '' },
    existsSync: (p) => existing.has(String(p).toLowerCase()),
    pathMod: path.win32,
  });
  assert.equal(found, wingetUv);
});

test('buildWindowsEnvProbeFallback reports pending components cleanly on a virgin Windows PC', () => {
  const res = buildWindowsEnvProbeFallback({
    projectRoot: 'C:\\Users\\Alice\\AppData\\Roaming\\hearthstonehelm-desktop\\runtime-workspace',
    homeDir: 'C:\\Users\\Alice',
    env: { LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local', ProgramFiles: 'C:\\Program Files', Path: '' },
    existsSync: () => false,
    readdirSync: () => [],
    pathMod: path.win32,
  });
  assert.equal(res.ok, true);
  assert.equal(res.ready, false);
  assert.equal(res.pilot_ready, false);
  assert.ok(res.components.length >= 4);
  assert.equal(res.components[0].key, 'uv');
  assert.equal(res.components[0].ready, false);
});

test('buildWindowsBootstrapPsCommand guards against Store alias 9009 and embeds domestic PyPI mirror wheel bootstrap', () => {
  const script = buildWindowsBootstrapPsCommand({
    scriptArgs: ['scripts\\env_bootstrap.py', '--mirror', 'ustc', '--force-sync'],
    mirror: 'ustc',
  });
  assert.match(script, /Test-IsStoreAlias/);
  assert.match(script, /Microsoft\\\\WindowsApps/);
  assert.match(script, /Test-RealPython/);
  assert.match(script, /sys\.version_info >= \(3, 10\)/);
  assert.match(script, /pypi\.mirrors\.ustc\.edu\.cn\/simple\/uv\//);
  assert.match(script, /pypi\.tuna\.tsinghua\.edu\.cn\/simple\/uv\//);
  assert.match(script, /win_amd64\\\.whl/);
  assert.match(script, /UV_PYTHON_INSTALL_MIRROR/);
  assert.match(script, /astral\.sh\/uv\/install\.ps1/);
  assert.match(script, /winget/);
  // Must NOT overwrite PowerShell automatic variable $matches
  assert.doesNotMatch(script, /\$matches\s*=/);

  const psArgs = buildWindowsBootstrapPsArgs({
    scriptArgs: ['scripts\\env_bootstrap.py', '--mirror', 'tuna', '--force-sync'],
    mirror: 'tuna',
  });
  assert.equal(psArgs[0], '-NoProfile');
  assert.equal(psArgs[3], '-EncodedCommand');
  const decoded = Buffer.from(psArgs[4], 'base64').toString('utf16le');
  assert.match(decoded, /scripts\\env_bootstrap\.py/);
  assert.match(decoded, /pypi\.tuna\.tsinghua\.edu\.cn\/simple\/uv\//);
});
