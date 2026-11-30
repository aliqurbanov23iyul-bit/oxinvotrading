import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
for(const directory of ['server','scripts','test']) {
  for(const name of readdirSync(directory).filter(file=>file.endsWith('.mjs'))) {
    const result=spawnSync(process.execPath,['--check',join(directory,name)],{stdio:'inherit'});
    if(result.status!==0) process.exit(result.status||1);
  }
}
console.log('Node syntax checks passed');
