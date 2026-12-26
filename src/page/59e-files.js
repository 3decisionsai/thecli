
/* ---------- files in and out of Linux ---------- */
/* A file travels over the machine's console as base64 text, in both directions. It never leaves the tab. */
const FMAX=10*1024*1024,nap=ms=>new Promise(r=>setTimeout(r,ms));
function b64enc(b){let s='';for(let i=0;i<b.length;i+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000));return btoa(s)}
function vmJob(line,onOut){const v=VM,id=++v.n,ch=vch();let fin;const p=new Promise(done=>{fin=done;v.jobs[id]={ch,out:onOut||(()=>{}),done};try{v.f.contentWindow.postMessage({vm:1,op:'run',ch,id,line},'*')}catch(e){delete v.jobs[id];done({failed:1})}});
  p.cancel=()=>{if(v.jobs[id]){try{v.f.contentWindow.postMessage({vm:1,op:'key',ch,text:'\x03'},'*')}catch(e){}setTimeout(()=>{if(v.jobs[id]){delete v.jobs[id];fin({code:130})}},1500)}};return p}
function vmFree(x,nm){if(!VM||!VM.ok){x.err(nm+': turn Linux on first. Type: linux');return false}if(vbusy(vch())){x.err(nm+': this tab is busy with another command.');return false}return true}
async function vmPut(x,name,bytes){if(VM.qp)await VM.qp;if(!vmFree(x,'upload'))return 1;const v=VM,safe=String(name).replace(/[^\w.+-]+/g,'_').replace(/^[-.]+/,'')||'file',kch=vch(),key=t=>v.f.contentWindow.postMessage({vm:1,op:'key',ch:kch,text:t},'*');
  if(v.full){const cwd=String(await vmQuery('pwd')||'').trim();if(/^\/[\w.+\/-]*$/.test(cwd)){const id=++v.n,copy=bytes.slice().buffer;
      const r=await new Promise(done=>{v.jobs[id]={out(){},done};try{v.f.contentWindow.postMessage({vm:1,op:'put',id,path:(cwd==='/'?'':cwd)+'/'+safe,buf:copy},'*',[copy])}catch(e){delete v.jobs[id];done({failed:1})}});
      if(r.put){const n=parseInt(String(await vmQuery('wc -c < '+safe)||'').trim(),10);if(n===bytes.length){v.cmds=null;x.print(safe+'  '+num(bytes.length)+' bytes, in the current Linux folder');return 0}}}}
  /* The console holds about 4,000 characters at a time, so the file goes in small parts and the machine answers "ok" after each one. */
  let st=null;if(x.tty){st=el('div','o m','');x.blk.append(st);follow(x.blk)}let got='',oks=0,wake=null;
  const job=vmJob('rm -f '+safe+'; while read -r n && [ "$n" -gt 0 ]; do head -n "$n" | base64 -d >> '+safe+'; echo ok; done; wc -c < '+safe,s=>{got+=s;const k=(got.match(/ok\r?\n/g)||[]).length;if(k>oks){oks=k;if(wake)wake()}});
  let over=false;job.then(()=>{over=true;if(wake)wake()});x.signal.addEventListener('abort',()=>{job.cancel();if(wake)wake()},{once:true});
  const text=b64enc(bytes),lines=[];for(let i=0;i<text.length;i+=76)lines.push(text.slice(i,i+76));let sent=0,stalled=false;
  for(let i=0;i<lines.length&&!x.signal.aborted&&!over;i+=48){const part=lines.slice(i,i+48);key(part.length+'\n'+part.join('\n')+'\n');sent++;
    if(st)st.textContent='uploading '+safe+': '+Math.round(Math.min(i+48,lines.length)/lines.length*100)+'%';
    await new Promise(res=>{if(oks>=sent)return res();const tm=setTimeout(()=>{stalled=true;res()},15000);wake=()=>{if(oks>=sent||over||x.signal.aborted){clearTimeout(tm);wake=null;res()}}});if(stalled)break}
  if(stalled)job.cancel();else if(!x.signal.aborted&&!over)key('0\n');await job;if(st)st.remove();if(x.signal.aborted)throw new Int();v.cmds=null;
  const n=parseInt((got.match(/(\d+)\s*$/)||[])[1],10);if(n!==bytes.length){x.err('upload: '+safe+' arrived incomplete ('+(isNaN(n)?0:n)+' of '+bytes.length+' bytes). Try again.');return 1}
  x.print(safe+'  '+num(bytes.length)+' bytes, in the current Linux folder');return 0}
let dropped=null;
C('upload','files','Put a file from this device into Linux.',async(a,x)=>{if(!vmFree(x,'upload'))return 1;let files=dropped;dropped=null;
  if(!files){const fi=el('input','hide');fi.type='file';fi.multiple=true;D.body.append(fi);const b=el('button','b','choose files');b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fi.click()});const bar=el('div','bar');bar.append(b);x.node(bar,'');follow(x.blk);
    files=await new Promise(res=>{fi.addEventListener('change',()=>res([...fi.files]));fi.addEventListener('cancel',()=>res([]));x.signal.addEventListener('abort',()=>res(null),{once:true});try{fi.click()}catch(e){}});fi.remove();bar.remove();if(files==null)throw new Int()}
  if(!files.length){x.print('No file chosen.');return 0}let bad=0;
  const cap=VM.full?FMAX:2*1024*1024;
  for(const f of files.slice(0,10)){if(f.size>cap){x.err('upload: '+cut(f.name,40)+' is larger than '+(VM.full?'10 MB.':'2 MB. linux full takes files up to 10 MB.'));bad=1;continue}bad=(await vmPut(x,f.name,new Uint8Array(await f.arrayBuffer())))||bad}return bad},{u:'upload'});
/* vmGet reads one file out of Linux as bytes, or returns a message that says why it could not. */
async function vmGet(x,path){if(VM&&VM.qp)await VM.qp;if(!vmFree(x,x.name))return null;const p=vmq(path),sz=await vmQuery('[ -f '+p+' ] && wc -c < '+p+' || echo none');
  const n=parseInt(String(sz||'').trim(),10);if(isNaN(n)){x.err(x.name+': '+cut(path,60)+' is not a file in Linux.');return null}if(n>FMAX){x.err(x.name+': that file is larger than 10 MB.');return null}
  let st=null;if(x.tty){st=el('div','o m','reading '+cut(path,40)+' ...');x.blk.append(st);follow(x.blk)}let t='';const job=vmJob('base64 '+p,s=>{t+=s});x.signal.addEventListener('abort',()=>job.cancel(),{once:true});await job;if(st)st.remove();if(x.signal.aborted)throw new Int();
  let bin;try{bin=atob(t.replace(/[^A-Za-z0-9+/=]/g,''))}catch(e){x.err(x.name+': the file could not be read.');return null}const b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
  if(b.length!==n){x.err(x.name+': the file arrived incomplete. Try again.');return null}return b}
C('download','files','Save a file from Linux to this device.',async(a,x)=>{if(!a.length)return usage(x);const b=await vmGet(x,a[0]);if(!b)return 1;
  const name=String(a[0]).split('/').filter(Boolean).pop()||'file';download(name,new Blob([b]));x.print('Saved '+name+', '+num(b.length)+' bytes');return 0},{u:'download <file>'});
/* ---------- one file, any sandbox: Linux, the Python box, the Node box ---------- */
const PLACES={linux:1,python:1,node:1,cli:1},PNAME={py:'python',js:'node',vm:'linux',box:'node',sample:'cli'};
function place(t,dflt){const m=/^([a-z]+):(.*)$/i.exec(t);if(m){const k=PNAME[m[1].toLowerCase()]||m[1].toLowerCase();if(PLACES[k])return{k,p:m[2]}}return dflt?{k:dflt,p:t}:null}
async function placeGet(x,e){const q=mkctx(false,null,x.blk,x.signal);q.name=x.name;
  if(e.k==='linux')return vmGet(x,e.p);
  if(e.k==='cli'){const n=node(e.p);if(typeof n!=='string'){x.err(x.name+': '+cut(e.p,60)+' is not one of the sample files.');return null}return enc(n)}
  const st=e.k==='python'?await pyRun(q,{op:'fsget',path:e.p}):await boxRun(q,{op:'fsget',path:e.p.startsWith('/')?e.p:'/'+e.p},true);
  if(st||!q.res||!q.res.buf){x.err(x.name+': '+cut(e.p,60)+' is not a file in the '+(e.k==='python'?'Python':'Node')+' box.');return null}return new Uint8Array(q.res.buf)}
async function placePut(x,e,bytes){const q=mkctx(false,null,x.blk,x.signal);q.name=x.name;
  if(e.k==='cli'){x.err(x.name+': the sample files stay fixed. Copy to linux:, python: or node:.');return 1}
  if(e.k==='linux'){const base=e.p.split('/').filter(Boolean).pop(),st=await vmPut(x,base,bytes);if(!st&&e.p.includes('/')){const safe=String(base).replace(/[^\w.+-]+/g,'_').replace(/^[-.]+/,'')||'file';await vmQuery('mv -- '+safe+' '+vmq(e.p))}return st}
  const buf=bytes.slice().buffer,st=e.k==='python'?await pyRun(q,{op:'fsput',path:e.p,buf}):await boxRun(q,{op:'fsput',path:e.p.startsWith('/')?e.p:'/'+e.p,buf},true);
  if(st){x.err(x.name+': the file could not be written to the '+(e.k==='python'?'Python':'Node')+' box.');return 1}x.print(e.p+'  '+num(bytes.length)+' bytes, in the '+(e.k==='python'?'Python':'Node')+' box');return 0}
async function xcp(x,from,to){if(!from||!to)return usage(x);if(!to.p||to.p.endsWith('/'))to.p+=from.p.split('/').filter(Boolean).pop()||'file';const b=await placeGet(x,from);if(!b)return 1;if(b.length>FMAX)return x.err(x.name+': that file is larger than 10 MB.');return placePut(x,to,b)}
C('xcp','files','Copy a file between Linux, the Python box and the Node box.',(a,x)=>a.length===2?xcp(x,place(a[0]),place(a[1])):usage(x),{u:'xcp <linux|python|node|cli>:<file> <linux|python|node>:[file]'});
C('copyto','files','Copy a Linux file into the Python box or the Node box.',(a,x)=>a.length===2&&PLACES[PNAME[a[0]]||a[0]]?xcp(x,{k:'linux',p:a[1]},{k:PNAME[a[0]]||a[0],p:''}):usage(x),{u:'copyto <python|node> <file>'});
C('copyfrom','files','Copy a file from the Python box or the Node box into Linux.',(a,x)=>a.length===2&&PLACES[PNAME[a[0]]||a[0]]?xcp(x,{k:PNAME[a[0]]||a[0],p:a[1]},{k:'linux',p:''}):usage(x),{u:'copyfrom <python|node> <file>'});
term.addEventListener('dragover',e=>{if(VM&&VM.ok&&e.dataTransfer&&[...e.dataTransfer.types].includes('Files'))e.preventDefault()});
term.addEventListener('drop',e=>{if(!VM||!VM.ok||!e.dataTransfer||!e.dataTransfer.files.length)return;e.preventDefault();dropped=[...e.dataTransfer.files];submit('upload')});
