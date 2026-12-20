const fs = require('node:fs'), assert = require('node:assert/strict');
const {gunzipSync} = require('node:zlib'), {createHash} = require('node:crypto');
const p = JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
assert.equal(p.end,'ZORA_PACK_END');
const data = gunzipSync(Buffer.from(p.gzipBase64.join(''),'base64'),{maxOutputLength:1500000});
const sha = x => createHash('sha256').update(x).digest('hex');
assert.equal(data.length,1343171);
assert.equal(sha(data),'0239f4bb48367f78cf364c2601b7ff90dac1b03ce41208798419e1d167e613cf');
assert.equal(sha(p.qaAdapter),p.qaAdapterSha256);
const r = JSON.parse(data);
assert.equal(r.end,'ZORA_1700_END');
assert.equal(Object.keys(r.tasks).length,1700);
assert.equal(Object.keys(r.supportFiles).length,19);
assert.equal(Object.keys(r.pythonStdinAdapters).length,99);
for(const k of 'C CPP JAVA PY HTML CSS JS TS PHP CS RB GO RS KT SQL PLS TSQL'.split(' ')){
 for(let i=1;i<=100;i++){
  const id=k+'-'+String(i).padStart(3,'0');
  const t=r.tasks[id];
  assert(t?.code?.trim() && t.examples?.length===3,id);
 }
}
const out=fs.mkdtempSync('zora-qa-');
fs.writeFileSync(out+'/references.json',data,{flag:'wx',mode:0o600});
fs.writeFileSync(out+'/qa-archive.mjs',p.qaAdapter,{flag:'wx',mode:0o600});
console.log(out);
