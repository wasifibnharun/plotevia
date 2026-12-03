import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function collectRuntimeDependencies(rootDir) {
  const rootPkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
  const seen = new Set();

  function visit(pkgName) {
    if (seen.has(pkgName)) return;
    seen.add(pkgName);
    const pkgJsonPath = join(rootDir, 'node_modules', ...pkgName.split('/'), 'package.json');
    if (!existsSync(pkgJsonPath)) {
      throw new Error(`Missing installed runtime package for notices: ${pkgName}`);
    }
    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    for (const dep of Object.keys(pkgJson.dependencies ?? {})) {
      visit(dep);
    }
  }

  for (const dep of Object.keys(rootPkg.dependencies ?? {})) {
    visit(dep);
  }

  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

function findLicenseFile(pkgDir) {
  for (const candidate of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license', 'License.txt']) {
    const p = join(pkgDir, candidate);
    if (existsSync(p)) {
      return readFileSync(p, 'utf8').trim();
    }
  }
  return null;
}

/**
 * Generates `dist/LICENSE.txt` and `dist/THIRD_PARTY_NOTICES.txt` from the
 * repository license and the complete transitive runtime dependency tree.
 */
export async function generateDistNotices(rootDir, outDir = resolve(rootDir, 'dist')) {
  mkdirSync(outDir, { recursive: true });

  const rootLicensePath = join(rootDir, 'LICENSE');
  if (!existsSync(rootLicensePath)) {
    throw new Error(`Missing root LICENSE file at ${rootLicensePath}`);
  }
  const rootLicenseText = readFileSync(rootLicensePath, 'utf8').trimEnd() + '\n';
  writeFileSync(join(outDir, 'LICENSE.txt'), rootLicenseText, 'utf8');

  const noticePackages = collectRuntimeDependencies(rootDir);

  const sections = [
    'Plotevia — Third-Party Open-Source Software Notices',
    '====================================================',
    '',
    'This static web bundle distributes open-source libraries under the licenses',
    'reproduced below.',
    '',
  ];

  for (const pkg of noticePackages) {
    const pkgDir = join(rootDir, 'node_modules', ...pkg.split('/'));
    const pkgJsonPath = join(pkgDir, 'package.json');
    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    const licenseText = findLicenseFile(pkgDir);
    if (!licenseText) {
      throw new Error(`Missing LICENSE file inside ${dirname(pkgJsonPath)}`);
    }

    sections.push('------------------------------------------------------------------------');
    sections.push(`${pkg}@${pkgJson.version ?? 'unknown'} — License: ${pkgJson.license ?? 'See below'}`);
    sections.push('------------------------------------------------------------------------');
    sections.push(licenseText);
    sections.push('');
  }

  writeFileSync(join(outDir, 'THIRD_PARTY_NOTICES.txt'), sections.join('\n'), 'utf8');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = process.cwd();
  await generateDistNotices(root, resolve(root, 'dist'));
}
