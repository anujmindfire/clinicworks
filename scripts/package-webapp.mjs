import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'artifacts', 'webapp');
const zipPath = path.join(rootDir, 'artifacts', 'webapp.zip');

const ensureExists = (targetPath, label) => {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing required build output (${label}): ${targetPath}. Run "npm run build" first.`);
  }
};

ensureExists(path.join(rootDir, 'packages', 'shared', 'dist', 'index.js'), '@clinicworks/shared dist');
ensureExists(path.join(rootDir, 'apps', 'backend', 'dist', 'server.js'), '@clinicworks/backend dist');
ensureExists(path.join(rootDir, 'apps', 'frontend', 'dist', 'index.html'), '@clinicworks/frontend dist');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const sharedPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'packages', 'shared', 'package.json'), 'utf8'),
);
const backendPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'apps', 'backend', 'package.json'), 'utf8'),
);

const mergedDependencies = {
  ...sharedPkg.dependencies,
  ...backendPkg.dependencies,
};
delete mergedDependencies['@clinicworks/shared'];

const deployPkg = {
  name: 'clinicworks-webapp',
  version: backendPkg.version || '1.0.0',
  private: true,
  engines: {
    node: '>=24.0.0',
  },
  scripts: {
    start: 'node apps/backend/dist/server.js',
  },
  dependencies: mergedDependencies,
};

fs.writeFileSync(path.join(outDir, 'package.json'), `${JSON.stringify(deployPkg, null, 2)}\n`);

// Copy backend dist and frontend static dist
fs.cpSync(path.join(rootDir, 'apps', 'backend', 'dist'), path.join(outDir, 'apps', 'backend', 'dist'), {
  recursive: true,
});
fs.cpSync(path.join(rootDir, 'apps', 'frontend', 'dist'), path.join(outDir, 'apps', 'frontend', 'dist'), {
  recursive: true,
});

// Install production dependencies cleanly
execSync('npm install --omit=dev --no-audit --no-fund', {
  cwd: outDir,
  stdio: 'inherit',
});

// Materialize @clinicworks/shared directly inside node_modules (no workspace symlinks)
const sharedTargetDir = path.join(outDir, 'node_modules', '@clinicworks', 'shared');
fs.rmSync(sharedTargetDir, { recursive: true, force: true });
fs.mkdirSync(sharedTargetDir, { recursive: true });
fs.cpSync(path.join(rootDir, 'packages', 'shared', 'dist'), path.join(sharedTargetDir, 'dist'), {
  recursive: true,
});
fs.copyFileSync(
  path.join(rootDir, 'packages', 'shared', 'package.json'),
  path.join(sharedTargetDir, 'package.json'),
);

// Create zip archive if zip CLI is available
fs.rmSync(zipPath, { force: true });
try {
  execSync(`zip -qr "${zipPath}" .`, { cwd: outDir, stdio: 'inherit' });
  console.log(`Packaged Web App artifact: ${zipPath}`);
} catch {
  console.log(`Packaged Web App directory (zip CLI unavailable): ${outDir}`);
}
