
/* ---------- the Linux machine: a real Linux on the v86 emulator, in a sandboxed frame ---------- */
/* The machine's web requests travel through the page and the site relay. The page sends it one line at a time over its serial console
   and prints what comes back as text. Programs that redraw the whole screen need a full terminal. */
MACH.vm={label:'Linux VM',desc:'a real Linux running in your tab (BusyBox, about 13 MB to load)',uname:'Linux',os:'real Linux in a sandboxed emulator',alias:{}};
let VM=null;
/* On the isolated page, each box frame is asked for with iso=1, so it comes with the header that lets it load there. */
const ISOQ=(W.crossOriginIsolated===true)?'&iso=1':'';
const VMPASS=/^\s*(machine|machines|vm|linux|tab|tabs|upload|download|colour|color|xcp|copyto|copyfrom|clear|cls|theme|share|shot|save)\b/;
function vmReset(){const v=VM;if(!v)return;if(typeof tabsReset==='function')tabsReset();VM=null;clearTimeout(v.t);for(const k of Object.keys(v.jobs))v.jobs[k].done({code:130});v.f.remove()}
W.addEventListener('message',e=>{const v=VM;if(!v||e.source!==v.f.contentWindow||!e.data||e.data.vm!==1)return;const d=e.data,post=m=>v.f.contentWindow.postMessage(Object.assign({vm:1},m),'*');
  if(d.loaded){if(v.kind==='64'||v.kind==='64s')post({op:'boot'});else if(v.name!==null)idb('get',vkey(v.kind,v.name||'main')).then(b=>b instanceof ArrayBuffer?b:b&&b.arrayBuffer?b.arrayBuffer():null).catch(()=>null).then(st=>{v.restored=!!st;try{v.f.contentWindow.postMessage({vm:1,op:'boot',state:st},'*',st?[st]:[])}catch(e){}});else post({op:'boot'});return}
  if(typeof d.progress==='number'){v.alive();const mb=n=>(Math.max(0,+n||0)/1048576).toFixed(1);if(!v.t0)v.t0=Date.now();v.say(+d.total>2e6?'loading Linux: '+mb(d.got)+' of '+mb(d.total)+' MB ('+clamp(d.progress,0,100)+'%)':'loading the Linux machine: starting ...');return}
  if(d.stage){v.alive();if(!v.t0)v.t0=Date.now();v.say(v.kind==='64'||v.kind==='64s'?'starting Linux 64 ... '+Math.round((Date.now()-v.t0)/1000)+' s':'booting Linux ...');return}
  if(d.net){vmNet(v,d);return}
  if(d.fail){v.rej(new Error('the Linux machine could not start: '+cut(String(d.fail),120)));return}
  if(d.ready){v.ok=true;clearTimeout(v.t);v.res();return}
  if(d.chready){v.chok[d.chready]=true;return}
  if(d.bg){if(typeof tabBg==='function')tabBg(d.ch,String(d.out));return}
  const j=v.jobs[d.id];if(!j)return;if(typeof d.out==='string')j.out(d.out);if(d.done){delete v.jobs[d.id];j.done(d)}});
/* Web requests made inside the machine arrive here and leave through the site's relay, with its limits. */
async function vmNet(v,d){const post=(m,tr)=>{try{v.f.contentWindow.postMessage(Object.assign({vm:1,op:'net',rid:d.rid},m),'*',tr||[])}catch(e){}},fail=(st,msg)=>{const b=enc(msg+'\n').buffer;post({status:st,headers:{'content-type':'text/plain'},buf:b},[b])};
  let u;try{u=new URL(String(d.url||''))}catch(e){return fail(400,'That is not a web address.')}
  let method=String(d.method||'GET').toUpperCase();if(!['GET','HEAD','POST'].includes(method))return fail(405,'This machine sends GET, HEAD and POST web requests.');
  const hd={};for(const k of Object.keys(d.headers||{}).slice(0,20))if(!/^(host|connection|content-length|accept-encoding)$/i.test(k))hd[k]=String(d.headers[k]).slice(0,2000);let body=typeof d.body==='string'?d.body:undefined,body64=d.bodyBuf instanceof ArrayBuffer&&d.bodyBuf.byteLength<=700000?b64enc(new Uint8Array(d.bodyBuf)):undefined;
  try{for(let hop=0;hop<6;hop++){if(u.protocol==='http:'){u.protocol='https:';if(u.port==='80')u.port=''}
      const r=await fetch('/relay',{method:'POST',headers:HOSTED?{'content-type':'application/json','x-thecli-mode':'hosted'}:{'content-type':'application/json'},body:JSON.stringify({url:u.href,method,headers:hd,body:method==='POST'&&!body64?body:undefined,body64:method==='POST'?body64:undefined,raw:true}),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
      const st=r.headers.get('x-relay-status');if(!st){let m='';try{m=(await r.json()).error}catch(e){}return fail(r.status===429?429:502,m||'The relay is available on thecli.ai.')}
      let h={};try{h=JSON.parse(decodeURIComponent(r.headers.get('x-relay-headers')||'%7B%7D'))}catch(e){}
      if(+st>=300&&+st<400&&h.location&&hop<5){try{u=new URL(h.location,u.href)}catch(e){return fail(502,'The address redirected to a place this machine cannot read.')}if(+st===303){method='GET';body=undefined;body64=undefined}await r.arrayBuffer();continue}
      const buf=await r.arrayBuffer();for(const k of ['content-length','content-encoding','transfer-encoding','connection'])delete h[k];return post({status:+st,headers:h,buf},[buf])}
    fail(502,'Too many redirects.')}catch(e){fail(502,'The relay could not be reached.')}}
/* What the full machine keeps between visits lives in this browser's own storage, under the site's name. */
/* Saved machines are kept under vm3:<kind>:<name>. A small list of their sizes and dates is kept beside them. */
const vkey=(kind,name)=>'vm3:'+kind+':'+name,VMETA='vm3:list',VAUTO='vm3:autosave',SNAME=/^[a-z0-9][a-z0-9_-]{0,23}$/;
function idb(op,key,val){if(HOSTED)return Promise.reject(new Error('saving is off in '+MODE+' mode'));return new Promise((res,rej)=>{let r;try{r=indexedDB.open('thecli',1)}catch(e){return rej(e)}r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result;try{const tx=db.transaction('kv',op==='get'?'readonly':'readwrite'),s=tx.objectStore('kv');
    // Keep the snapshot and its listing together. A quota error rolls both back.
    let q;
    if(op==='save'){
      q=s.get(VMETA);
      q.onsuccess=()=>{try{
        const list=q.result||{};list[key]={bytes:val.byteLength,at:Date.now()};
        s.put(val,key);s.put(list,VMETA)
      }catch(e){tx.abort()}};
    }else q=op==='get'?s.get(key):op==='put'?s.put(val,key):s.delete(key);
    tx.oncomplete=()=>{db.close();res(q.result)};tx.onerror=tx.onabort=()=>{db.close();rej(tx.error)}}catch(e){db.close();rej(e)}}})}
async function vmUp(x,kind,name){if(kind===true)kind='full';if(VM&&kind&&(VM.kind!==kind||(name&&VM.name!==name)))vmReset();if(VM&&VM.ok)return 0;kind=kind||(VM?VM.kind:'small');const full=kind!=='small';let st=null;if(x.tty){st=el('div','o m',VM&&VM.last||(kind==='64'||kind==='64s'?'loading Linux 64 (about 120 MB) ...':full?'loading the full Linux (about 25 MB the first time) ...':'loading Linux (about 10 MB the first time) ...'));x.blk.append(st);follow(x.blk)}
  if(!VM){const f=el('iframe','hide'),is64=kind==='64'||kind==='64s';f.setAttribute('title','linux machine');
    /* The 64-bit machine needs shared memory, which a browser gives only to a frame of the same site on an isolated page. The others run in a sandboxed frame with an empty origin. */
    if(is64){f.setAttribute('allow','cross-origin-isolated');f.src='/vm64/engine?v=17'+(kind==='64s'?'&small=1':'')}
    else{f.setAttribute('sandbox','allow-scripts');f.src='/vm/vm?v=12'+(full?'&full=1':'')+(kind==='big'?'&mem=512':'')+(MODE==='embed'?'&embed=1':'')+ISOQ}const v={f,n:0,jobs:{},chok:{0:true},ok:false,full:!!full,kind,name:name||'main',last:'',note(){}};v.say=t=>{v.last=t;v.note(t)};
    v.ready=new Promise((res,rej)=>{v.res=res;v.rej=rej});v.ready.catch(()=>{});v.alive=()=>{clearTimeout(v.t);if(!v.ok)v.t=setTimeout(()=>v.rej(new Error('the Linux machine stopped loading. Check the connection and run: linux')),90000)};v.alive();VM=v;D.body.append(f)}
  const v=VM;v.note=t=>{if(st)st.textContent=t};
  try{await Promise.race([v.ready,new Promise((_,rej)=>{if(x.signal.aborted)rej(new Int());x.signal.addEventListener('abort',()=>rej(new Int()),{once:true})})])}
  catch(e){if(st)st.remove();if(e instanceof Int)throw e;if(VM===v)vmReset();x.err('vm: '+e.message);return 1}
  if(st)st.remove();return 0}
/* Colour codes from programs. By default they become the page's grays: bold is bright, dim is muted. colour on shows the real colours. */
const SGR=/\x1b\[([0-9;]*)m/g,PAL=['#6b6b6b','#e06c75','#98c379','#e5c07b','#61afef','#c678dd','#56b6c2','#c8c8c8','#8a8a8a','#f28b94','#b5e39b','#f2d59b','#8cc7ff','#dc9ef0','#7fd3de','#ffffff'];
function sgrDraw(node,raw){node.textContent='';let st={},last=0,m;SGR.lastIndex=0;
  const put=t=>{if(!t)return;const k=(st.r?'sr ':'')+(st.b?'sb ':'')+(st.d||(!S.colour&&st.f===8)?'sd':''),c=S.colour&&st.f!=null?PAL[st.f]:'';if(!k&&!c){node.append(t);return}const sp=D.createElement('span');if(k)sp.className=k.trim();if(c)sp.style.color=c;sp.textContent=t;node.append(sp)};
  while((m=SGR.exec(raw))){put(raw.slice(last,m.index));last=SGR.lastIndex;const ps=(m[1]||'0').split(';');
    for(let i=0;i<ps.length;i++){const n=+ps[i]||0;if(n===0)st={};else if(n===1)st.b=1;else if(n===2)st.d=1;else if(n===7)st.r=1;else if(n===22){st.b=0;st.d=0}else if(n===27)st.r=0;else if(n>=30&&n<=37)st.f=n-30;else if(n===39)st.f=null;else if(n>=90&&n<=97)st.f=n-82;else if(n===38||n===48)break}}
  put(raw.slice(last))}
C('colour color','system views','Show the colours programs print in Linux, or keep the grays.',(a,x)=>{const k=(a[0]||'').toLowerCase();if(k==='on')S.colour=true;else if(k==='off')S.colour=false;else if(k)return usage(x);x.print('Colour is '+(S.colour?'on: Linux programs show their own colours.':'off: bold and dim show as grays.'));return 0},{u:'colour [on|off]'});
const vch=()=>typeof TABS!=='undefined'?TABS[CUR].ch:0,vbusy=ch=>!!VM&&Object.values(VM.jobs).some(j=>(j.ch||0)===ch);
async function vmRun(x,line){if(await vmUp(x))return 1;if(VM.qp)await VM.qp;if(/^\s*(apk|rm|mv|ln|cp|chmod)\b/.test(line))VM.cmds=null;
  const v=VM,id=++v.n,tab=typeof TABS!=='undefined'?TABS[CUR]:null,ch=tab?tab.ch:0,post=m=>{try{v.f.contentWindow.postMessage(Object.assign({vm:1,ch},m),'*')}catch(e){}};let text='',raw='',live=null,away=false,cr=false;
  /* A carriage return sends the cursor back to the start of the line, so a progress line redraws in place. */
  const out=s=>{if(text.length>MAXTEXT)return;let t=String(s).replace(/\r\n/g,'\n');if(cr){if(t[0]!=='\n')raw=raw.slice(0,raw.lastIndexOf('\n')+1);cr=false}if(t.endsWith('\r')){cr=true;t=t.slice(0,-1)}
    raw=(raw+t).split('\n').map(l=>l.slice(l.lastIndexOf('\r')+1)).join('\n');raw=raw.replace(/\x1b\[[0-9;?]*[A-LN-Za-ln-z]/g,'').replace(/\x1b[()#][0-9A-Za-z]|\x1b[=>78]/g,'');text=raw.replace(SGR,'');if(x.tty){if(!live){live=el('div','o');x.blk.append(live)}sgrDraw(live,raw.replace(/\n$/,''));if(!away)follow(x.blk)}};
  /* The machine's console does not echo, so the page shows what was typed. */
  const feed=(t,shown)=>{out(shown+'\n');post({op:'key',text:t})};
  const res=await new Promise(done=>{const fin=d=>{clearTimeout(tm);if(S.vmIn===feed)S.vmIn=null;if(tab&&tab.job&&tab.job.id===id){tab.job=null;if(typeof tabDraw==='function')tabDraw()}done(d)};
    /* A command typed at the prompt runs until it ends or is stopped. One used in a pipe gets two minutes. */
    const tm=x.tty?0:setTimeout(()=>{post({op:'key',text:'\x03'});setTimeout(()=>{if(v.jobs[id]){delete v.jobs[id];fin({timeout:1})}},1500)},120000);
    v.jobs[id]={ch,out,done:fin};if(x.tty){S.vmIn=feed;if(tab)tab.job={id,feed,stop:()=>post({op:'key',text:'\x03'}),leave:()=>{away=true;done({away:1})}}}
    x.signal.addEventListener('abort',()=>{if(!v.jobs[id]||away)return;post({op:'key',text:'\x03'});setTimeout(()=>{if(v.jobs[id]){delete v.jobs[id];fin({code:130})}},1500)},{once:true});
    /* Programs print colour codes only when the shell's TERM says the screen takes them. */
    const want=S.colour?'xterm-256color':'dumb';v.term=v.term||{};const pre=v.term[ch]===want?'':'export TERM='+want+'; ';v.term[ch]=want;
    post({op:'run',id,line:pre+String(line).slice(0,MAXIN)})});
  if(res.away)return 0;
  if(text)x.buf.push(text.replace(/\n+$/,''));
  if(res.notready){x.err('vm: this tab is still starting. Try again in a moment.');return 1}
  if(res.busy){x.err('vm: this tab is still running its last command. Ctrl+C stops it.');return 1}
  if(res.timeout)x.err('vm: stopped after 120 seconds.');if(x.signal.aborted)throw new Int();return res.timeout?124:0}
const vmq=s=>/^[\w@%+=:,./-]+$/.test(s)?s:"'"+String(s).replace(/'/g,"'\\''")+"'";
C('vm','system views','Run a command in the real Linux machine.',async(a,x)=>{if(!a.length){x.print('vm <command> runs one line in a real Linux inside this tab. Example: vm uname -a');x.print("Quote a line with pipes: vm 'ls /bin | head'. machine vm sends every line there. vm reset starts it fresh.");return 0}
  if(a.length===1&&a[0]==='reset'){vmReset();if(S.machine==='vm')setMachine('cli');return x.print('The Linux machine is off. It starts fresh on the next vm command.')}
  return vmRun(x,a.length===1?a[0]:a.map(vmq).join(' '))},{u:"vm <command>   example: vm 'uname -a; ls /'"});
/* In machine vm mode, a typed line goes to the Linux shell whole, pipes and all. */
async function vmLine(t,blk,signal){const x=mkctx(true,null,blk,signal);x.name='vm';
  if(/^\s*(exit|logout|quit)\s*$/.test(t)&&typeof TABS!=='undefined'&&CUR>0){tabClose(CUR);S.status=0;return ''}
  if(/^\s*(exit|logout|quit)\s*$/.test(t)){S.status=await vmAuto(x);if(!S.status){setMachine('cli');x.print('Back in thecli.')}return x.buf.join('\n')}
  if(/^\s*help\s*$/.test(t)){x.head('Linux');
    if(VM&&VM.full){x.row('apk add <name>','install a tool, such as python3, git, gcc, htop');x.row('vi, nano, top, less','open on a full screen');}
    else{x.row('linux full','a bigger Linux with a package manager (about 25 MB)','linux full');x.row('vi, top, less','open on a full screen');}
    x.row('linux save [name]','keep this machine in this browser');x.row('linux saves','list kept machines','linux saves');x.row('linux autosave on','save when you exit');
    x.row('tab new','another shell in a second tab','tab new');x.row('command &','run in the background; Ctrl+Z pauses, fg resumes');x.row('upload','put a file from this device into Linux','upload');x.row('download <file>','save a file from Linux to this device');x.row('curl <address>','web requests, through the rate-limited relay');if(VM&&VM.full)x.row('git clone <address>','works after apk add git');x.row('copyto python <file>','hand a file to the Python box');x.row('colour on','show program colours','colour on');x.row('exit','back to thecli','exit');x.row('linux off','turn the machine off','linux off');S.status=0;return x.buf.join('\n')}
  if(SCRRE.test(t)){S.status=await vmScreen(x,t);return ''}
  /* The 64-bit machine's network carries web requests only: it has no name lookups or pings of its own. thecli's commands answer in their place. */
  if(VM&&VM.ok&&(VM.kind==='64'||VM.kind==='64s')){const nm=/^\s*(ping|dig|host|nslookup|whois|traceroute)(\s|$)/.exec(t);if(nm&&CM[nm[1]])return await runLine(t,blk,signal,true)}
  /* python, pip, npm, npx and node are thecli commands. If the machine has no program of that name, thecli runs the line. */
  const hm=/^\s*(python3?|py|pip3?|npm|npx|node|brandfacts|bfp)(\s|$)/.exec(t);
  if(hm&&VM&&VM.ok){const q=mkctx(false,null,blk,signal);q.name='vm';await vmRun(q,'command -v '+hm[1]+' >/dev/null 2>&1; echo $?');
    if(q.buf.join('').trim()!=='0'){
      /* python <file>: the file is in Linux, so it is copied into the Python box first. */
      const pf=/^\s*(python3?|py)\s+([^-\s][^\s]*)/.exec(t);if(pf){const c2=mkctx(false,null,blk,signal);c2.name='python';const b=await vmGet(c2,pf[2]).catch(()=>null);if(b){const c3=mkctx(false,null,blk,signal);await pyRun(c3,{op:'fsput',path:pf[2].split('/').pop(),buf:b.slice().buffer});t=t.replace(pf[2],pf[2].split('/').pop())}}return await runLine(t,blk,signal,true)}}
  S.status=await vmRun(x,t);return x.buf.join('\n')}
const KINDS={small:'Linux',full:'Full Linux',big:'Big Linux','64':'Linux 64','64s':'Linux 64'};
async function vmMeta(){try{return (await idb('get',VMETA))||{}}catch(e){return {}}}
async function vmOn(x,kind,name){const st=await vmUp(x,kind,name);if(st)return st;setMachine('vm');const k=VM.kind;
  x.print(VM.restored?KINDS[k]+' is on, as you saved it'+(VM.name!=='main'?' ('+VM.name+')':'')+'.':k==='small'?'Linux is on. exit turns it off. linux full is a bigger one with a package manager.':k==='64'||k==='64s'?'Linux 64 is on. exit turns it off.':KINDS[k]+' is on. apk add <name> installs tools. linux save keeps it.');return 0}
C('linux','system views','Turn on a real Linux in this tab. exit turns it off.',async(a,x)=>{const k=(a[0]||'').toLowerCase(),n=(a[1]||'').toLowerCase();
  /* linux 64: a 64-bit Linux. It needs an isolated page, which is what /linux64 is: the same terminal with stricter headers. A phone gets the small machine. */
  if(k==='64'&&a.length<=2&&(!n||n==='small'||n==='full')){if(W.crossOriginIsolated!==true){if(MODE==='embed')return x.err('linux: the 64-bit Linux runs on '+SITE+'/linux64');x.print('Opening the 64-bit Linux ...');W.location.href='/linux64';return 0}
    const hand=/iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)||(typeof navigator.deviceMemory==='number'&&navigator.deviceMemory<4);
    return vmOn(x,n==='small'||(hand&&n!=='full')?'64s':'64')}
  if(k==='full'&&a.length===1)return vmOn(x,'full');
  if(k==='big'&&a.length===1)return vmOn(x,'big');
  if(k==='small'&&a.length===1)return vmOn(x,'small');
  if(k==='save'&&a.length<=2){if(!VM||!VM.ok)return x.err('linux: turn Linux on first.');if(VM.kind==='64'||VM.kind==='64s')return x.err('linux: Linux 64 is not kept between visits.');if(n&&!SNAME.test(n))return x.err('linux: a save name is letters, digits, - and _, up to 24.');return vmSave(x,n||VM.name||'main')}
  if(k==='saves'&&a.length===1){const m=await vmMeta(),ks=Object.keys(m).sort();if(!ks.length)return x.print('No saved machines. linux save keeps the one that is on.');x.head('saved machines');
    for(const q of ks){const [,kind,name]=q.split(':');x.row('linux load '+name,KINDS[kind]+', '+(m[q].bytes/1048576).toFixed(0)+' MB, '+rel(m[q].at),'linux load '+name)}return 0}
  if(k==='load'&&a.length===2){const m=await vmMeta(),q=Object.keys(m).filter(t=>t.split(':')[2]===n).sort((p,r)=>m[r].at-m[p].at)[0];if(!q)return x.err('linux: there is no saved machine named '+cut(n,24)+'. linux saves lists them.');vmReset();return vmOn(x,q.split(':')[1],n)}
  if(k==='forget'&&a.length<=2){const m=await vmMeta(),nm=n||'main',qs=Object.keys(m).filter(t=>t.split(':')[2]===nm);for(const q of qs){try{await idb('delete',q)}catch(e){}delete m[q]}try{await idb('put',VMETA,m)}catch(e){}x.print(qs.length?'The kept copy is deleted.':'There was no kept copy.');return 0}
  if(k==='autosave'&&a.length<=2){if(n==='on'||n==='off'){try{await idb('put',VAUTO,n==='on')}catch(e){return x.err('linux: this browser could not keep the setting.')}}let on=false;try{on=!!(await idb('get',VAUTO))}catch(e){}x.print('Autosave is '+(on?'on: the machine is saved when you type exit or linux off.':'off.'));return 0}
  if(k==='off'&&a.length===1){if(await vmAuto(x))return 1;vmReset();if(S.machine==='vm')setMachine('cli');x.print('Linux is off.');return 0}
  if(!a.length)return vmOn(x);
  return x.run(['vm',...a])},{u:'linux [full|big|64|save|saves|load|forget|autosave|off|command]'});
async function vmAuto(x){
  if(!VM||!VM.ok||HOSTED)return 0;
  let on;
  try{on=await idb('get',VAUTO)}catch(e){return x.err('linux: could not read the autosave setting. Linux is still running.')}
  if(on&&await vmSave(x,VM.name||'main')){
    x.print('Linux is still running. Try linux save again before leaving.');
    return 1
  }
  return 0
}
async function vmSave(x,name){if(VM.qp)await VM.qp;if(Object.keys(VM.jobs).length)return x.err('linux: a command is still running in a tab. Save when it ends.');const v=VM,id=++v.n;let st=null;if(x.tty){st=el('div','o m','saving ...');x.blk.append(st);follow(x.blk)}
  const d=await new Promise(done=>{v.jobs[id]={out(){},done};try{v.f.contentWindow.postMessage({vm:1,op:'save',id},'*')}catch(e){done({failed:'no machine'})}});if(st)st.remove();
  if(d.busy)return x.err('linux: the machine is busy. Save when the command ends.');if(!d.saved)return x.err('linux: the machine could not be saved.');
  const bytes=d.saved.byteLength,key=vkey(v.kind,name);try{await idb('save',key,d.saved)}catch(e){return x.err('linux: this browser has no room to keep it ('+(bytes/1048576).toFixed(0)+' MB).')}
  v.name=name;
  x.print('Saved in this browser: '+(bytes/1048576).toFixed(0)+' MB'+(name!=='main'?', as '+name:'')+'. '+(name!=='main'?'linux load '+name:v.kind==='small'?'linux':'linux '+v.kind)+' opens it next time.');return 0}
/* Completion inside Linux asks the machine itself: one short hidden command, only while the machine is idle. */
function vmQuery(line){const v=VM,ch=vch();if(!v||!v.ok||!v.chok[ch]||vbusy(ch)||v.qp)return Promise.resolve(null);const id=++v.n;let text='';
  v.qp=new Promise(res=>{const tm=setTimeout(()=>{if(v.jobs[id]){delete v.jobs[id];res(null)}},2500);v.jobs[id]={ch,out:s=>{text+=s},done:()=>{clearTimeout(tm);res(text)}};
    try{v.f.contentWindow.postMessage({vm:1,op:'run',ch,id,line},'*')}catch(e){clearTimeout(tm);delete v.jobs[id];res(null)}}).then(r=>{v.qp=null;return r});return v.qp}
async function vmCands(q){const v=VM;if(!v||!v.ok||!/^[\w@%+=:,.\/~-]*$/.test(q.wd))return[];
  if(q.isCmd&&!q.wd.includes('/')){if(!q.wd)return[];if(!v.cmds){const r=await vmQuery("ls $(echo $PATH | tr ':' ' ') 2>/dev/null | sort -u");if(r==null)return[];v.cmds=[...new Set([...r.split(/\s+/).filter(n=>/^[\w.+-]+$/.test(n)),'curl','wget','cd','exit','export','echo'])].sort()}
    return v.cmds.filter(n=>n.startsWith(q.wd)).slice(0,60)}
  const r=await vmQuery('ls -1dp -- '+q.wd+'* 2>/dev/null | head -40');return r?r.split('\n').map(t=>t.trim()).filter(Boolean):[]}
