import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync,existsSync,copyFileSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=realpathSync.native(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
const suppliedDesktop=process.argv[3];
const desktop=basename(dirname(root))==='oxinvotrading'&&basename(dirname(dirname(dirname(root))))==='OneDrive'
  ? dirname(dirname(root)) : suppliedDesktop;
assert.ok(desktop&&existsSync(desktop),'Windows Desktop directory not found');
const input=readFileSync(process.argv[2]);
assert.equal(input.readUInt32LE(0),76);
let flags=input.readUInt32LE(20),offset=76;
if(flags&1)offset+=2+input.readUInt16LE(offset);
if(flags&2)offset+=input.readUInt32LE(offset);
const dataStart=offset;
const unicode=Boolean(flags&128);
const fields=new Map();
for(const flag of [4,8,16,32,64]){
  if(!(flags&flag))continue;
  const count=input.readUInt16LE(offset)*(unicode?2:1);
  offset+=2;
  fields.set(flag,input.subarray(offset,offset+count).toString(unicode?'utf16le':'latin1'));
  offset+=count;
}
fields.set(16,root);
fields.set(32,'"'+join(root,'control','web-center.mjs')+'" "--desktop='+desktop+'"');
flags|=128|16|32;
const prefix=Buffer.from(input.subarray(0,dataStart));
prefix.writeUInt32LE(flags,20);
const data=[4,8,16,32,64].filter(flag=>fields.has(flag)).flatMap(flag=>{
  const value=Buffer.from(fields.get(flag),'utf16le');
  const length=Buffer.alloc(2);
  length.writeUInt16LE(value.length/2);
  return [length,value];
});
const link=Buffer.concat([prefix,...data,input.subarray(offset)]);
assert.ok(link.includes(Buffer.from(join(root,'control','web-center.mjs'),'utf16le')));
const name='OXINVO Control Center.lnk';
const output=join(root,name);
writeFileSync(output,link);
try {copyFileSync(output,join(desktop,name));console.log('Desktop shortcut created.');}
catch {console.log('Desktop shortcut will be installed on first normal Windows launch.');}
console.log('Windows shortcut contains the exact Unicode project path.');
