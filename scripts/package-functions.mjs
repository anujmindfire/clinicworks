import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'artifacts', 'functions');
const zipPath = path.join(rootDir, 'artifacts', 'functions.zip');

const ensureExists = (targetPath, label) => {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing required build output (${label}): ${targetPath}. Run "npm run build" first.`);
  }
};

ensureExists(path.join(rootDir, 'packages', 'shared', 'dist', 'index.js'), '@clinicworks/shared dist');
ensureExists(path.join(rootDir, 'apps', 'functions', 'dist', 'index.js'), '@clinicworks/functions dist');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const sharedPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'packages', 'shared', 'package.json'), 'utf8'),
);
const functionsPkg = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'apps', 'functions', 'package.json'), 'utf8'),
);

const mergedDependencies = {
  ...sharedPkg.dependencies,
  ...functionsPkg.dependencies,
};
delete mergedDependencies['@clinicworks/shared'];

const deployPkg = {
  name: 'clinicworks-functions',
  version: functionsPkg.version || '1.0.0',
  private: true,
  main: 'dist/index.js',
  engines: {
    node: '>=24.0.0',
  },
  dependencies: mergedDependencies,
};

fs.writeFileSync(path.join(outDir, 'package.json'), `${JSON.stringify(deployPkg, null, 2)}\n`);
fs.copyFileSync(
  path.join(rootDir, 'apps', 'functions', 'host.json'),
  path.join(outDir, 'host.json'),
);
fs.cpSync(path.join(rootDir, 'apps', 'functions', 'dist'), path.join(outDir, 'dist'), {
  recursive: true,
});

// Install production dependencies cleanly
execSync('npm install --omit=dev --no-audit --no-fund', {
  cwd: outDir,
  stdio: 'inherit',
});

// Materialize @clinicworks/shared directly inside node_modules (Windows Consumption zip deploy does not follow workspace symlinks)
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
  console.log(`Packaged Function App artifact: ${zipPath}`);
} catch {
  console.log(`Packaged Function App directory (zip CLI unavailable): ${outDir}`);
}
