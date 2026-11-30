import { once } from 'node:events';
import { passwordHash } from '../server/auth.mjs';
const input=process.stdin;
if(!input.isTTY) throw new Error('Run this from an interactive terminal.');
process.stderr.write('New admin password: ');
input.setRawMode(true);
input.resume();
let password='';
try {
  while(true) {
    const [chunk]=await once(input,'data');
    const chars=chunk.toString('utf8');
    if(chars==='\x03'){process.exitCode=130;break;}
    if(chars==='\r'||chars==='\n') {
      if(password.length<12||password.length>256) throw new Error('Use 12 to 256 characters.');
      console.log('\n'+passwordHash(password));
      break;
    }
    if(chars==='\x7f'||chars==='\b') password=password.slice(0,-1);
    else if(!/[\x00-\x1f]/.test(chars)) password+=chars;
  }
} finally {
  input.setRawMode(false);
  input.pause();
}
