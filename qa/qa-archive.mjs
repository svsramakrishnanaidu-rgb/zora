// Offline QA only. Node 24+ and Playwright with Chromium. Run the reviewed archive only.
// Never pass learner code here. This process imports trusted local modules and is NOT a sandbox.
// Archived example syntax is used only in this file. No application state or XP is accessed.
import {readFileSync as read, writeFileSync as write, mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const archiveHash='0239f4bb48367f78cf364c2601b7ff90dac1b03ce41208798419e1d167e613cf';
const number=Number;
const words=s=>s==='empty'||s===''?[]:s.split(/\s+/);
const raw=s=>s.startsWith('"')?JSON.parse(s):s;
const numlist=s=>words(s).map(number);
const tuples=(s,sep,...types)=>words(s).map(w=>w.split(sep).map((x,i)=>types[i](x)));
const repeat=s=>s.split(/,\s*/).flatMap(x=>x.endsWith(' twice')?[x.slice(0,-6),x.slice(0,-6)]:[x]);
const label=s=>s==='blank'?'':s;
const flat=v=>Array.isArray(v)?'['+v.map(flat).join(',')+']':String(v);
const delay=(x,t)=>new Promise(r=>setTimeout(()=>r(x),t));
// Decode inputs without consulting any expected answer.
export function decodeArgs(n,s,file){
 const p=s.split(' / '),[a,b]=p,w=words(s);
 if(n===1||n>=11&&n<=20)return p.map(raw);
 if(n>=2&&n<=10||[34,64,66,74,76,83,85].includes(n))return p.map(number);
 if(n>=21&&n<=30||[75,78].includes(n))return [JSON.parse(a),...p.slice(1).map(x=>n===24?raw(x):number(x))];
 switch(n){
 case 31:case 91:return [+w[0],label(w[1]),+w[2]];
 case 32:case 37:return [tuples(a,'=',Number,String),n===32?+b:numlist(b)];
 case 33:return s==='missing'?[]:[s.split('=')[1]==='true'];
 case 35:return [tuples(s,':',String,Number)];
 case 36:case 40:case 79:return [tuples(s,':',Number,Number)];
 case 38:{const [x,y]=words(a),[k,v]=b.split('=');return [x,+y,k==='none'?{}:{[k]:k==='count'?+v:v}]}
 case 39:case 61:return w;
 case 41:case 42:return [s==='undefined'?undefined:JSON.parse(s)];
 case 43:return [s==='no owner'?{}:{owner:s==='owner=null'?null:{name:s.split('=')[1]}}];
 case 44:return [{title:w[0],...(w[1]==='missing'?{}:{days:+w[1]})}];
 case 45:return [{score:+w[0]},+w[2]];
 case 46:case 49:case 72:case 84:case 90:return [w];
 case 47:return [w.map(t=>{const [state,x]=t.split(':');return {done:state==='done',minutes:+x}})];
 case 48:case 82:case 89:return [numlist(s)];
 case 56:case 62:case 69:return [s];
 case 57:return [w.includes('B'),w.includes('C')];
 case 58:return [async()=>{if(w[0]==='reject')throw Error('rejected'); return w.slice(1).join(' ')}];
 case 59:return [()=>delay('A',s==='B finishes first'?10:0),()=>s==='one rejects'?Promise.reject(Error('rejected')):delay('B',s==='B finishes first'?0:10)];
 case 63:return s==='missing'?[]:[+s];
 case 65:return [label(w[0]),+w[1]];
 case 67:return [repeat(s).flatMap(v=>v.match(/\d+/g).map(Number))];
 case 68:return s==='absent'?[]:[s];
 case 70:return [w[0],w[1],!w.includes('invalid')];
 case 71:return [s.split(/,\s*/).map(x=>{const [op,id,v]=words(x);return [op,+id,v]})];
 case 73:return [...JSON.parse(a),+b];
 case 77:return [repeat(s).map(words)];
 case 80:return [file,(s.match(/-?\d+/g)??[]).map(Number)];
 case 81:return [Number(s.replace(/ms$/,''))];
 case 86:return [s==='no write'?[]:[[!s.startsWith('failed'),w.at(-1)]]];
 case 87:return [tuples(s,':',Number,String)];
 case 88:return w[0]==='both'?[+w[1],+w[1]]:[+w[1],+w[3]];
 case 92:return [s==='empty'?[]:w[1].split(',').map(Number)];
 case 93:return [tuples(s,':',Number,String,Number)];
 case 94:{const row=[1,'QA',2];return [s.startsWith('repeat')?[row,[...row]]:s.startsWith('invalid')?[[0,'',-1]]:[row]]}
 case 95:return [file,+w[0].slice(1),+w[2]];
 case 96:return [+s,{title:'draft',count:3}];
 case 97:return [tuples(s,':',String,String)];
 case 98:return [w[0]==='online',+w[1]];
 case 99:return [w.map(x=>x==='pass')];
 default:throw Error('No archived argument decoder for '+n);
 }
}
export async function runExample(mod,n,s,file){
 let v;
 if(n===50) v=mod.doubleMinutes(+s);
 else if(n===60){
   const pending=new Map(),shown=[];
   const start=mod.search(k=>new Promise(resolve=>pending.set(k,resolve)),x=>shown.push(x));
   const A=start('A'),B=s==='A only'?null:start('B');
   if(B && s.endsWith('first')){pending.get('B')('B');await B}
   pending.get('A')('A');await A;
   if(B && !s.endsWith('first')){pending.get('B')('B');await B}
   assert.equal(shown.length,1);
   v=shown[0];
 }else{
   const args=decodeArgs(n,s,file);
   v=await mod.solve(...args);
   if(n===96){assert.deepEqual(v.draft,{title:'draft',count:3});v=v.message}
 }
 if([37,38,46,59,68,77,87,90].includes(n))return flat(v);
 return Array.isArray(v)?JSON.stringify(v):String(v);
}
export async function runDOM(browser,code,n,s){
 const page=await browser.newPage();
 try{
  await page.route('**/*',r=>r.abort());
  return await page.evaluate(async({code,n,s})=>{
   const u=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   const {solve}=await import(u);URL.revokeObjectURL(u);
   const add=tag=>document.body.appendChild(document.createElement(tag));
   const check=x=>{if(!x)throw Error('DOM assertion failed')};
   if(n===51){
    const h=add('h1'),v=s==='empty'?'':s;h.textContent='old';solve(h,v);
    check(h.textContent===v&&!h.children.length);
    return v===''?'blank heading':v.includes('<')?'literal tags visible':h.textContent;
   }
   if(n===52){
    const t=add('template'),l=add('ul'),labels=s==='empty'?[]:s.split(' ');
    t.innerHTML='<li></li>'; l.innerHTML='<li>old</li>';solve(t,l,labels);
    check([...l.children].every((el,i)=>el.localName==='li'&&el.textContent===labels[i]));
    check(l.children.length===labels.length);
    return l.children.length+' rows';
   }
   if(n===53)return String(solve(add('button'),parseInt(s,10)));
   if(n===54){
    const l=add('div'),seen=[];
    l.innerHTML='<button id="A">A</button><button id="B"><i></i>B</button>';
    solve(l,x=>seen.push(x));
    (s==='list gap'?l:l.querySelector(s.startsWith('icon')?'i':'#'+s.split(' ')[1])).click();
    check(seen.length===1);return seen[0];
   }
   if(n===55){
    const form=add('form');for(const key of ['A','B']){
     const x=document.createElement('input');x.type='checkbox';x.name='topic';x.value=key;
     x.checked=s.split(' and ').includes(key);form.append(x);
    }
    return '['+solve(form).join(',')+']';
   }
   throw Error('Unsupported browser task');
  },{code,n,s});
 }finally{await page.close()}
}
async function main(){
 const bytes=read(process.argv[2]);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),archiveHash,'Use the exact unpacked archive');
 const {tasks}=JSON.parse(bytes);
 const dir=mkdtempSync(join(tmpdir(),'zora-qa-'));
 const results=[];let browser,launchError;
 try{
  try{
   if(process.env.SKIP_DOM==='1') throw Error('DOM checks disabled via SKIP_DOM. These cases remain blocked.');
   const {chromium}=createRequire(import.meta.url)('playwright');
   browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  }catch(e){launchError=String(e).slice(0,250)}
  for(const lang of ['JS','TS'])for(let n=1;n<100;n++){
   if(lang==='TS'&&n>=41&&n<=60)continue;
   const id=lang+'-'+String(n).padStart(3,'0');
   const {code,examples}=tasks[id];
   const dom=n>=51&&n<=55;
   const path=join(dir,id+(lang==='TS'?'.mts':'.mjs'));
   if(!dom)write(path,code);
   for(const [index,{input,expected}] of examples.entries()){
    const res={id,index:index+1};
    if(dom&&!browser){results.push({...res,status:'blocked',reason:launchError});continue}
    try{
     const file=join(dir,id+'-'+index+'.json');
     const out=dom?await runDOM(browser,code,n,input):await runExample(await import(pathToFileURL(path).href+'?case='+index),n,input,file);
     const want=n===93?expected.split(' / ').join('\n'):raw(expected);
     assert.equal(out,want);
     results.push({...res,status:'passed'});
    }catch(e){results.push({...res,status:'failed',reason:String(e).slice(0,280)})}
   }
  }
 }finally{await browser?.close();rmSync(dir,{recursive:true,force:true})}
 const errors=results.filter(x=>x.status!=='passed');
 const summary={tasks:new Set(results.map(x=>x.id)).size,cases:results.length,passed:results.length-errors.length,failed:errors.filter(x=>x.status==='failed').length,blocked:errors.filter(x=>x.status==='blocked').length};
 console.log(summary);if(errors.length)console.log(errors.filter(r=>r.status==='failed').slice(0,12),errors.find(r=>r.status==='blocked')??'');
 if(process.argv[3])write(process.argv[3],JSON.stringify({summary,results},null,2),{flag:'wx'});
 if(errors.length||results.length!==534)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();
