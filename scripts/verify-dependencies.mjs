import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const require=createRequire(import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
for(const [name,version] of Object.entries({...manifest.dependencies,...manifest.devDependencies})) {
  let file;
  for(const path of require.resolve.paths(name)||[]) {
    const possible=join(path,name,'package.json');
    if(existsSync(possible)){file=possible;break;}
  }
  if(!file||JSON.parse(readFileSync(file,'utf8')).version!==version) {
    console.log('Locked dependency installation required:',name);
    process.exit(1);
  }
}
console.log('Verified installed versions for all direct dependencies');
