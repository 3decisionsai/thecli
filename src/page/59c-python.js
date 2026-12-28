
/* ---------- Python: real CPython (Pyodide) in a sandboxed frame ---------- */
let PY=null;
function pyReset(){const p=PY;if(!p)return;PY=null;clearTimeout(p.t);for(const k of Object.keys(p.jobs))p.jobs[k].done({code:130});p.f.remove()}
W.addEventListener('message',e=>{const p=PY;if(!p||e.source!==p.f.contentWindow||!e.data||e.data.py!==1)return;const d=e.data;
  if(d.loaded){clearTimeout(p.t);p.res();return}if(d.stage){p.note(cut(String(d.stage),60));return}
  if(d.fail){for(const k of Object.keys(p.jobs)){const j=p.jobs[k];delete p.jobs[k];j.out('Python could not start in this browser.\n');j.done({code:1})}return}
  const j=p.jobs[d.id];if(!j)return;if(typeof d.out==='string')j.out(d.out);if(d.done){delete p.jobs[d.id];j.done(d)}});
function pyUp(){if(PY)return PY.ready;const f=el('iframe','hide');f.setAttribute('sandbox','allow-scripts');f.setAttribute('title','python box');f.src='/py/py?v=5'+(MODE==='embed'?'&embed=1':'')+((W.crossOriginIsolated===true)?'&iso=1':'');
  const p={f,n:0,jobs:{},note(){}};p.ready=new Promise((res,rej)=>{p.res=res;p.t=setTimeout(()=>{rej(new Error('the Python box did not start.'));if(PY===p)pyReset()},40000)});p.ready.catch(()=>{});PY=p;D.body.append(f);return p.ready}
async function pyRun(x,msg,ms){let st=null;if(x.tty){st=el('div','o m','');x.blk.append(st);follow(x.blk)}
  try{await Promise.race([pyUp(),new Promise((_,rej)=>{if(x.signal.aborted)rej(new Int());x.signal.addEventListener('abort',()=>rej(new Int()),{once:true})})])}catch(e){if(st)st.remove();if(e instanceof Int)throw e;x.err(x.name+': '+e.message);return 1}
  const p=PY,id=++p.n,post=m=>{try{p.f.contentWindow.postMessage(Object.assign({py:1,id},m),'*')}catch(e){}};let text='',live=null;p.note=t=>{if(st)st.textContent=t};
  const out=s=>{if(st)st.textContent='';if(text.length>MAXTEXT)return;text+=String(s);if(x.tty){if(!live){live=el('div','o');x.blk.insertBefore(live,st)}live.textContent=text.replace(/\n$/,'');follow(x.blk)}};
  const stop=why=>{post({op:'stop'});const j=p.jobs[id];if(j){delete p.jobs[id];j.done({code:why,stopped:1})}};
  const res=await new Promise(done=>{const tm=setTimeout(()=>stop(124),ms||30000);p.jobs[id]={out,done:d=>{clearTimeout(tm);done(d)}};
    x.signal.addEventListener('abort',()=>{if(p.jobs[id])stop(130)},{once:true});post(msg)});
  if(st)st.remove();if(text)x.buf.push(text.replace(/\n$/,''));
  if(res.stopped){x.print(res.code===124?'Python was stopped after '+Math.round((ms||30000)/1000)+' seconds. Its variables are gone; the next run starts fresh.':'Python was stopped. Its variables are gone; the next run starts fresh.','m')}
  x.res=res;if(x.signal.aborted)throw new Int();return res.code||0}
const PIPRE=/^[A-Za-z0-9][A-Za-z0-9._-]*(\[[\w,-]+\])?((==|>=|<=|~=)[\w.*]+)?$/;
async function pipCmd(a,x){const sub=(a[0]||'').toLowerCase(),names=a.slice(1).filter(t=>!t.startsWith('-'));
  if(sub==='install'){if(!names.length)return x.err('usage: pip install <name>');const bad=names.find(n=>!PIPRE.test(n));if(bad)return x.err('pip: "'+cut(bad,40)+'" is not a package name.');
    const st=await pyRun(x,{op:'pip',names:names.slice(0,5)},120000);
    if(st)x.mute('Packages with native code need a browser build.');x.src('Pyodide and PyPI');return st}
  if(sub==='list'||sub==='freeze')return pyRun(x,{op:'run',mode:'exec',code:'import micropip\nprint(micropip.list())'},60000).catch(e=>{throw e});
  x.print('pip here: pip install <name>. Install pure Python packages and browser builds in this tab.');return sub?1:0}
C('python python3 py',GV,'Real Python, in a sandboxed box in this tab.',async(a,x)=>{
  if(a[0]==='-V'||a[0]==='--version')return pyRun(x,{op:'version'});
  if(a[0]==='-m'&&(a[1]==='pip'||a[1]==='pip3'))return pipCmd(a.slice(2),x);
  if(a[0]==='-c')return a[1]==null?usage(x):pyRun(x,{op:'run',mode:'exec',code:a.slice(1).join(' ')});
  if(a.length){const n=node(a[0]);/* A file that is not among the sample files is looked for inside the Python box, where xcp and copyto put files. */
    if(typeof n!=='string')return pyRun(x,{op:'run',mode:'exec',code:'import runpy\nrunpy.run_path('+JSON.stringify(String(a[0]))+', run_name="__main__")'});return pyRun(x,{op:'run',mode:'exec',code:n})}
  if(x.stdin!=null)return pyRun(x,{op:'run',mode:'exec',code:x.stdin});
  if(!x.tty)return usage(x);
  const st=await pyRun(x,{op:'version'});if(st)return st;x.mute('exit() or Ctrl+C leaves.');
  for(;;){const l=await x.read('>>> ');if(l==null||/^\s*(exit|quit)(\(\))?\s*$/.test(l))break;if(!l.trim())continue;
    /* A whole command typed at this prompt, such as: python -c "print(1)", is run as the code inside it. */
    const whole=/^\s*python3?\s+-c\s+(?:"([\s\S]*)"|'([\s\S]*)'|(\S[\s\S]*))\s*$/.exec(l);if(whole){await pyRun(x,{op:'run',mode:'exec',code:(whole[1]!=null?whole[1].replace(/\\"/g,'"'):whole[2]!=null?whole[2]:whole[3])});x.status=0;continue}
    if(/^\s*python3?\s*$/.test(l))continue;
    await pyRun(x,{op:'run',mode:'single',code:l});x.status=0}
  x.print('left python')},{u:'python [-c "<code>"] [file]'});
C('pip pip3',GV,'Install a Python package in this tab.',(a,x)=>pipCmd(a,x),{u:'pip install <name>'});
