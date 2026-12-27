
/* ---------- the Node box: real npm, npx and node in a sandboxed frame ---------- */
/* A full Node runtime (almostnode, MIT) runs inside a sandboxed frame with its own empty origin.
   The frame cannot read this page. The page and the frame exchange text messages only. */
const PATHN=location.pathname.replace(/\/+$/,''),GB='node box';
let BOX=null;
function boxReset(){const b=BOX;if(!b)return;BOX=null;clearTimeout(b.t);for(const k of Object.keys(b.jobs))b.jobs[k].done({code:130});b.f.remove()}
function boxStart(){if(BOX)return BOX.ready;const f=el('iframe','hide');f.setAttribute('sandbox','allow-scripts');f.setAttribute('title','node box');f.src='/node/box?v=12'+(MODE==='embed'?'&embed=1':'')+((W.crossOriginIsolated===true)?'&iso=1':'');
  const b={f,n:0,jobs:{}};b.ready=new Promise((res,rej)=>{b.res=res;b.t=setTimeout(()=>{rej(new Error('the Node box did not start.'));if(BOX===b)boxReset()},40000)});b.ready.catch(()=>{});BOX=b;D.body.append(f);return b.ready}
W.addEventListener('message',e=>{const b=BOX;if(!b||e.source!==b.f.contentWindow||!e.data||e.data.box!==1)return;const d=e.data;if(d.ready){clearTimeout(b.t);b.res();return}const j=b.jobs[d.id];if(!j)return;if(typeof d.out==='string')j.out(d.out);if(d.done){delete b.jobs[d.id];j.done(d)}});
const ansi=s=>String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g,'').replace(/\r(?!\n)/g,'\n');
async function boxRun(x,msg,quiet){let st=null;if(x.tty){st=el('div','o m',BOX?'':'starting the Node box ...');x.blk.append(st);follow(x.blk)}
  try{await Promise.race([boxStart(),new Promise((_,rej)=>{if(x.signal.aborted)rej(new Int());x.signal.addEventListener('abort',()=>rej(new Int()),{once:true})})])}catch(e){if(st)st.remove();if(e instanceof Int)throw e;x.err(x.name+': '+e.message);return 1}
  const b=BOX,id=++b.n,NOISE=/^(Resolving |\s+Downloading |\s+Transforming |\s+Transformed |Installing \d)/;let text='',live=null,pending='';
  const emit=l=>{if(text.length>MAXTEXT)return;text+=l+'\n';if(x.tty){if(!live){live=el('div','o');x.blk.insertBefore(live,st)}live.textContent=text.replace(/\n$/,'');follow(x.blk)}};
  const feed=s=>{pending+=ansi(s);const p=pending.split('\n');pending=p.pop();for(const l of p){if(quiet&&NOISE.test(l)){if(st)st.textContent=cut(l.trim(),Math.max(20,cols()-2))}else emit(l)}};
  const post=m=>{try{b.f.contentWindow.postMessage(Object.assign({box:1,id},m),'*')}catch(e){}};
  const res=await new Promise(done=>{const tm=setTimeout(()=>{post({op:'abort'});delete b.jobs[id];done({code:124,timeout:1})},120000);
    b.jobs[id]={out:feed,done:d=>{clearTimeout(tm);done(d)}};
    x.signal.addEventListener('abort',()=>{post({op:'abort'});setTimeout(()=>{if(b.jobs[id]){delete b.jobs[id];clearTimeout(tm);done({code:130})}},1000)},{once:true});post(msg)});
  if(pending){if(!(quiet&&NOISE.test(pending)))emit(pending);pending=''}
  if(!text&&(res.stdout||res.stderr))for(const l of ansi(String(res.stdout||'')+String(res.stderr||'')).replace(/\n$/,'').split('\n'))if(!(quiet&&NOISE.test(l)))emit(l);
  if(st)st.remove();if(text)x.buf.push(text.replace(/\n$/,''));x.res=res;if(res.timeout)x.err(x.name+': stopped after 120 seconds.');if(x.signal.aborted)throw new Int();return res.code||0}
C('box',GB,'Run a shell command inside the Node box.',async(a,x)=>{if(!a.length)return usage(x);
  if(a.length===1&&a[0]==='reset'){boxReset();return x.print('The Node box is empty again.')}
  return boxRun(x,a.length===1?{op:'sh',cmd:a[0]}:{op:'run',argv:a})},{u:"box <command>   example: box 'ls /node_modules | head'"});
