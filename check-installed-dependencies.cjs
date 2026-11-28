const fs = require('node:fs');
const path = require('node:path');
const lock = require('./package-lock.json');
const root = lock.packages[''];
const missing = [];

for (const name of Object.keys({ ...root.dependencies, ...root.devDependencies })) {
  const expected = lock.packages['node_modules/' + name]?.version;
  const manifest = require.resolve.paths(name)
    .map((folder) => path.join(folder, name, 'package.json'))
    .find((file) => fs.existsSync(file));
  const actual = manifest && JSON.parse(fs.readFileSync(manifest, 'utf8')).version;
  if (expected !== actual) missing.push(name);
}

if (missing.length) {
  console.error('Missing or mismatched installed dependencies: ' + missing.join(', '));
  process.exitCode = 1;
} else {
  console.log('Found installed packages matching the dependency lockfile.');
}
