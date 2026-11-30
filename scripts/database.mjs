import {database,saveBackup} from '../server/db.mjs';
import {fileURLToPath} from 'node:url';
const db=database(fileURLToPath(new URL('../data/oxinvo.sqlite',import.meta.url)));
try {
  if(process.argv[2]==='backup') console.log(await saveBackup(db,fileURLToPath(new URL('../backups',import.meta.url))));
  else {
    const check=db.prepare('PRAGMA integrity_check').get().integrity_check;
    console.log('SQLite integrity:',check);
    if(check!=='ok') process.exitCode=1;
  }
} finally {db.close();}
