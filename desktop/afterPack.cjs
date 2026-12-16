const { execFileSync } = require('child_process');
const path = require('path');

function detectDefaultLocalIdentity() {
  try {
    const out = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
      encoding: 'utf8',
    });
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/"(Apple Development:[^"]+)"/);
      if (m && m[1]) return m[1];
    }
  } catch {
    // Fall back to ad-hoc signing on machines without a local Apple Development cert
  }
  return '-';
}

exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin') return;
  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);

  const identity = (
    process.env.CODE_SIGN_IDENTITY ||
    process.env.HS_SIGN_IDENTITY ||
    detectDefaultLocalIdentity()
  ).trim();
  const keychain = (process.env.RELEASE_KEYCHAIN_PATH || '').trim();
  const useHardenedRuntime =
    process.env.CODE_SIGN_HARDENED_RUNTIME === '1' ||
    identity.startsWith('Developer ID Application:');

  const args = ['--force', '--deep', '--sign', identity];
  if (keychain) {
    args.push('--keychain', keychain);
  }
  if (useHardenedRuntime) {
    args.push('--options', 'runtime', '--timestamp');
  }
  args.push(appPath);

  console.log(`[afterPack] codesign (${identity}) -> ${appPath}`);
  execFileSync('codesign', args, { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], {
    stdio: 'inherit',
  });
};
