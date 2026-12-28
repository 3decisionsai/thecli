((serverRegex)=>{'use strict';
/* thecli.ai - one page. Every command runs in this browser tab; Linux, Node and Python run in sandboxed frames. */
const D=document,W=window,$=s=>D.querySelector(s);
let out=$('#out');
const term=$('#term'),pl=$('#pl'),inp=$('#in'),ty=$('#ty'),cur=$('#cur'),ty2=$('#ty2'),gh=$('#gh'),psEl=$('#ps');
const REPO='https://github.com/3decisionsai/thecli',SITE='https://thecli.ai',VERSION='1.0.0';
const el=(t,c,x)=>{const e=D.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad=(s,n)=>String(s).padEnd(n),lpad=(s,n,c=' ')=>String(s).padStart(n,c);
const MAXIN=500,MAXTEXT=60000;
/* Agent mode (/agent) and embed mode (/embed): a program, or the page that frames this one, runs commands and reads the output.
   Both modes run with less than the main page: nothing is saved in the browser, the device is never asked for anything, a line
   that looks like a key is refused, each command a program starts stops after two minutes, and the relay keeps a smaller count. */
const MODE=(m=>m?m[1]:'')(/^\/(agent|embed)\/?$/.exec(location.pathname)),HOSTED=!!MODE;
const HLIM={commandsPerMinute:30,secondsPerCommand:120,inputChars:MAXIN,outputChars:MAXTEXT,saving:false,device:false,keys:false};
const HOFF=new Set('share shot save install upload download copy'.split(' '));
const S={env:{USER:'guest',HOME:'/home/guest',PWD:'/home/guest',SHELL:'/bin/cli',TERM:'xterm-256color',LANG:navigator.language||'en-US',PATH:'/bin',HOSTNAME:'thecli',EDITOR:'cat'},
  alias:{ll:'ls -l',la:'ls -a'},hist:[],hpos:-1,draft:'',status:0,live:null,reader:null,ropt:{},raw:null,last:{cmd:'',text:''},t0:Date.now(),scores:{},helps:0,q:Promise.resolve(),ac:null,busy:false,ps:'cli $ ',blk:null};
class Int extends Error{}
const CM={},GR=[];
/* C(names, group, description, handler, {u: usage, hidden}) registers one command. */
function C(names,group,desc,fn,o={}){names=names.split(' ');const c={name:names[0],names,group,desc,fn,u:o.u||'',hidden:!!o.hidden};names.forEach(n=>CM[n]=c);if(!GR.includes(group))GR.push(group)}

/* ---------- screen ---------- */
let chW=0;
function cols(){if(!chW){const s=el('span','','MMMMMMMMMM');s.style.cssText='position:absolute;visibility:hidden;white-space:pre';out.append(s);chW=s.getBoundingClientRect().width/10||8.7;s.remove()}
  const cs=getComputedStyle(term);return clamp(Math.floor((term.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight))/chW),20,100)}
const phone=()=>W.innerWidth<760;
function stick(){pl.classList.toggle('stuck',out.offsetTop+out.offsetHeight-term.scrollTop>term.clientHeight-pl.offsetHeight+0.5)}
let fq=0,fb=null;
function follow(b){fb=b||fb;if(fq)return;fq=requestAnimationFrame(()=>{fq=0;const b=fb;if(!b||!b.isConnected||b.offsetParent===null){stick();return}
  const padT=parseFloat(getComputedStyle(term).paddingTop)||16;const top=b.offsetTop-padT;
  const need=out.offsetTop+out.offsetHeight+pl.offsetHeight-term.clientHeight;
  const t=Math.max(0,Math.min(top,Math.max(term.scrollTop,need)));if(Math.abs(t-term.scrollTop)>1)term.scrollTop=t;stick()})}
term.addEventListener('scroll',stick,{passive:true});
function clearScreen(){out.textContent='';term.scrollTop=0;stick()}
function setTheme(t){if(t==='light')D.documentElement.dataset.theme='light';else delete D.documentElement.dataset.theme;
  $('meta[name=theme-color]').content=t==='light'?'#ffffff':'#101010'}
const theme=()=>D.documentElement.dataset.theme==='light'?'light':'dark';
const cssv=n=>getComputedStyle(D.documentElement).getPropertyValue(n).trim();

/* ---------- command context ---------- */
function mkctx(tty,stdin,blk,signal){
  const x={tty,stdin,blk,signal,buf:[],status:0,depth:0};
  x.print=(t='',cls)=>{t=String(t);x.buf.push(t);if(tty){blk.append(el('div','o'+(cls?' '+cls:''),t));follow(blk)}};
  x.head=t=>x.print(t,'h');x.mute=t=>{if(tty)x.print(t,'m')};x.req=x.mute;x.src=t=>x.mute('source: '+t);
  x.err=t=>{x.print(t,'e');x.status=1;return 1};
  x.kv=(k,v,w=14)=>x.print(pad(k,w)+v);
  x.node=(n,plain)=>{x.buf.push(plain==null?n.textContent:plain);if(tty){blk.append(n);follow(blk)}return n};
  x.link=(text,url,pre='')=>{if(!/^https?:\/\//i.test(url))return x.print(pre+text);const d=el('div','o');if(pre)d.append(pre);const a=el('a','',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';d.append(a);return x.node(d,pre+text+(text===url?'':' '+url))};
  x.row=(name,desc,run,fill)=>{const r=el('div','row'),c1=el('span'),b=el('button','b',name);b.type='button';if(fill)b.dataset.fill=fill;else b.dataset.run=run||name;c1.append(b);r.append(c1,el('span','',desc));return x.node(r,pad(name,19)+desc)};
  x.btns=list=>{const d=el('div','bar');for(const [label,run,fill] of list){const b=el('button','b',label);b.type='button';if(fill)b.dataset.fill=fill;else b.dataset.run=run||label;d.append(b)}return x.node(d,'')};
  x.check=()=>{if(signal.aborted)throw new Int()};
  x.sleep=ms=>new Promise((res,rej)=>{if(signal.aborted)return rej(new Int());const t=setTimeout(res,ms);signal.addEventListener('abort',()=>{clearTimeout(t);rej(new Int())},{once:true})});
  x.read=(ps,o={})=>new Promise(res=>{if(!tty||signal.aborted)return res(null);S.ropt=o;S.reader=v=>{S.reader=null;setPS(basePS());res(v)};setPS(ps);follow(blk)});
  x.run=argv=>runCmd(argv,x);
  x.capture=line=>capture(line,signal,x.depth);
  return x}
function setPS(p){S.ps=p;psEl.textContent=p}

/* ---------- live views ---------- */
/* live(x,{onKey,onSwipe,onTap,onStop,game}) returns a view with set(text), stop() and done. */
function live(x,o={}){
  let res;const L=Object.assign({stopped:false,timers:[]},o);
  L.done=new Promise(r=>res=r);
  const box=el('div','live'),pre=el('div','o'+(o.wrap?'':' lv')+(o.game?' game':'')),bar=el('div','bar'),stop=el('button','b','stop');stop.type='button';
  L.pre=pre;L.box=box;L.bar=bar;bar.append(stop);box.append(pre,bar);
  L.set=t=>{pre.textContent=t};
  L.fit=(w)=>{const c=cols();pre.style.fontSize=w>c?Math.max(6,Math.floor(14.5*c/w*10)/10)+'px':''};
  L.every=(ms,fn)=>{const t=setInterval(()=>{if(L.stopped)return;try{fn()}catch(e){console.error(e);L.stop()}},ms);L.timers.push(t);return t};
  L.btn=(label,fn)=>{const b=el('button','b',label);b.type='button';b.addEventListener('click',e=>{e.stopPropagation();if(!L.stopped)fn(b)});bar.append(b);return b};
  L.stop=()=>{if(L.stopped)return;L.stopped=true;L.timers.forEach(clearInterval);bar.remove();try{o.onStop&&o.onStop()}catch(e){console.error(e)}if(S.live===L)S.live=null;x.buf.push(pre.textContent);res()};
  stop.addEventListener('click',e=>{e.stopPropagation();L.stop()});
  if(!x.tty||x.signal.aborted){setTimeout(L.stop,0);return L}
  if(S.live)S.live.stop();S.live=L;x.blk.append(box);follow(x.blk);
  x.signal.addEventListener('abort',L.stop,{once:true});
  if(o.onSwipe||o.onTap){let sx=0,sy=0,st=0;
    pre.addEventListener('touchstart',e=>{const t=e.changedTouches[0];sx=t.clientX;sy=t.clientY;st=Date.now()},{passive:true});
    pre.addEventListener('touchend',e=>{if(L.stopped)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
      if(Math.max(Math.abs(dx),Math.abs(dy))<18){if(o.onTap){L.touched=Date.now();o.onTap(L.cell(t.clientX,t.clientY),Date.now()-st>450)}return}
      if(o.onSwipe)o.onSwipe(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'))},{passive:true});
    if(o.onTap)pre.addEventListener('click',e=>{if(L.stopped||Date.now()-(L.touched||0)<600)return;o.onTap(L.cell(e.clientX,e.clientY),e.shiftKey)})}
  L.cell=(cx,cy)=>{const r=pre.getBoundingClientRect(),lines=pre.textContent.split('\n'),w=Math.max(...lines.map(l=>l.length))||1;
    return {col:Math.floor((cx-r.left)/(pre.scrollWidth/w)),row:Math.floor((cy-r.top)/(r.height/lines.length))}};
  return L}
const KEYDIR={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};

/* ---------- parser ---------- */
function lex(s){const T=[];let i=0,cw=null;const push=()=>{if(cw){T.push({w:cw});cw=null}},seg=(q,t)=>{(cw=cw||[]).push({q,t})};
  while(i<s.length){const ch=s[i];
    if(ch===' '||ch==='\t'){push();i++;continue}
    if(ch==="'"){const j=s.indexOf("'",i+1),e=j<0?s.length:j;seg("'",s.slice(i+1,e));i=e+1;continue}
    if(ch==='"'){let j=i+1,t='';while(j<s.length&&s[j]!=='"'){if(s[j]==='\\'&&j+1<s.length&&'"\\$`'.includes(s[j+1])){t+=s[j+1]==='$'?'\u0001':s[j+1];j+=2}else t+=s[j++]}seg('"',t);i=j+1;continue}
    if(ch==='\\'&&i+1<s.length&&S.machine!=='windows'){seg("'",s[i+1]);i+=2;continue}
    if(s.startsWith('&&',i)||s.startsWith('||',i)||s.startsWith('>>',i)){push();T.push({op:s.substr(i,2)});i+=2;continue}
    if(ch==='|'||ch===';'||ch==='>'){push();T.push({op:ch});i++;continue}
    if(ch==='&'){push();i++;continue}
    if(ch==='$'&&s[i+1]==='('){let d=1,j=i+2;while(j<s.length&&d){if(s[j]==='(')d++;else if(s[j]===')')d--;j++}seg('',s.slice(i,j));i=j;continue}
    if(ch==='`'){const j=s.indexOf('`',i+1),e=j<0?s.length:j;seg('','$('+s.slice(i+1,e)+')');i=e+1;continue}
    let j=i;while(j<s.length&&!" \t'\"\\|;>&`".includes(s[j])&&!(s[j]==='$'&&s[j+1]==='('))j++;
    if(j===i)j++;seg('',s.slice(i,j));i=j}
  push();return T}
async function expand(t,x){let o='',i=0;
  while(i<t.length){const c=t[i];if(c!=='$'){o+=c;i++;continue}
    if(t[i+1]==='('){let d=1,j=i+2;while(j<t.length&&d){if(t[j]==='(')d++;else if(t[j]===')')d--;j++}o+=(await capture(t.slice(i+2,d?j:j-1),x.signal,x.depth)).replace(/\n+$/,'');i=j;continue}
    if(t[i+1]==='?'){o+=S.status;i+=2;continue}
    if(t[i+1]==='{'){const j=t.indexOf('}',i);if(j>0){o+=S.env[t.slice(i+2,j)]??'';i=j+1;continue}}
    const m=/^[A-Za-z_]\w*/.exec(t.slice(i+1));if(m){o+=S.env[m[0]]??'';i+=1+m[0].length;continue}
    o+=c;i++}
  return o}
async function word(w,x){let o='';for(let k=0;k<w.length;k++){const g=w[k];
    if(g.q==="'")o+=g.t;else{let t=g.t;if(!g.q&&k===0&&(t==='~'||t.startsWith('~/')))t=S.env.HOME+t.slice(1);o+=await expand(t,x)}}
  return o.replace(/\u0001/g,'$')}
const RO='These sample files stay fixed. Type linux for a real shell where this runs.';
async function runLine(line,blk,signal,tty,depth=0){
  const T=lex(line),seqs=[];let p=[[]],redir=0,conn=';';
  for(const t of T){
    if(t.w){if(redir===1){redir=2;continue}p[p.length-1].push(t.w)}
    else if(t.op==='|')p.push([]);
    else if(t.op==='>'||t.op==='>>')redir=1;
    else{seqs.push({p,redir,conn});p=[[]];redir=0;conn=t.op}}
  seqs.push({p,redir,conn});
  const texts=[];
  for(const s of seqs){
    if(s.conn==='&&'&&S.status!==0)continue;if(s.conn==='||'&&S.status===0)continue;
    if(!s.p.some(w=>w.length))continue;
    if(signal.aborted)throw new Int();
    if(s.redir){const x=mkctx(tty,null,blk,signal);x.err(RO);S.status=1;texts.push(RO);continue}
    let stdin=null,newline=false;
    for(let i=0;i<s.p.length;i++){const last=i===s.p.length-1,x=mkctx(tty&&last,stdin,blk,signal);x.depth=depth;x.piped=!last;x.stdinNewline=newline;
      const argv=[];for(const w of s.p[i])argv.push(await word(w,x));
      S.status=await runCmd(argv,x);stdin=x.buf.join('\n');newline=x.newline??(stdin!=='');if(last)texts.push(stdin)}}
  return texts.filter(t=>t!=='').join('\n')}
async function runCmd(argv,x){
  if(!argv.length)return 0;
  const m=/^([A-Za-z_]\w*)=(.*)$/.exec(argv[0]);if(m&&argv.length===1){S.env[m[1]]=m[2];return 0}
  const name=argv[0];
  if(!x.nomach){const ma=machAlias(name);if(ma){x.nomach=true;return runCmd([...ma.split(' '),...argv.slice(1)],x)}}
  if(S.alias[name]&&!x.noalias){x.noalias=true;return runCmd([...S.alias[name].split(/\s+/).filter(Boolean),...argv.slice(1)],x)}
  const c=Object.prototype.hasOwnProperty.call(CM,name)?CM[name]:null;
  if(!c&&!x.noteam&&CM.team&&typeof sportsIsTeam==='function'&&sportsIsTeam(argv)){x.noteam=true;return runCmd(['team',...argv],x)}
  if(!c){x.err('cli: command not found: '+name);return 127}
  if(HOSTED&&(c.group==='device and sensors'||HOFF.has(c.name))){x.err(name+': this is off in '+MODE+' mode. It works on '+SITE+'.');return 126}
  x.name=name;x.status=0;
  try{const r=await c.fn(argv.slice(1),x);return typeof r==='number'?r:x.status}
  catch(e){if(e instanceof Int)throw e;x.err(name+': '+(e&&e.message||e));return 1}}
async function capture(line,signal,depth=0){if(depth>3)return '';return runLine(line,el('div'),signal,false,depth+1)}

/* ---------- run a typed line ---------- */
function sens(t){return /^\s*(jwt|password|passwd|pwgen)\b/.test(t)||mask(t)!==t||/(key|token|secret|passw(or)?d|auth\w*)\s*[=:]/i.test(t)}
function setAddr(t){if(HOSTED)return;try{history.replaceState(null,'',t&&!sens(t)?location.pathname+'?run='+encodeURIComponent(t).replace(/%20/g,'+'):location.pathname)}catch(e){}}
function interrupt(){if(S.ac)S.ac.abort();if(S.live)S.live.stop();if(S.reader){const r=S.reader;S.reader=null;setPS(basePS());r(null)}}
function submit(line,o){interrupt();S.q=S.q.then(()=>exec(line,o)).catch(e=>console.error(e));return S.q}
function echoLine(blk,ps,text){const d=el('div','o');d.append(el('span','ps',ps),el('span','c',text));blk.append(d)}
async function exec(line,{echo=true,addr=true}={}){
  line=String(line).replace(/[\r\n]+/g,' ').slice(0,MAXIN);const t=line.trim();
  const blk=el('div','blk');out.append(blk);S.blk=blk;
  if(echo)echoLine(blk,basePS(),mask(line));
  follow(blk);if(!t)return;
  if(HOSTED&&(mask(t)!==t||/(key|token|secret|passw(or)?d|auth\w*)\s*[=:]/i.test(t))){blk.append(el('div','o e','cli: a line that carries a key, token or password is refused in '+MODE+' mode. Use '+SITE+' for that.'));S.status=126;if(!S.reader)setPS(basePS());return}
  if(S.hist[S.hist.length-1]!==t)S.hist.push(t);S.hpos=-1;
  S.helps=t==='help'?S.helps+1:0;
  S.ac=new AbortController();S.busy=true;pl.dataset.busy='1';let text='';
  try{text=S.machine==='vm'&&!VMPASS.test(t)?await vmLine(t,blk,S.ac.signal):await runLine(t,blk,S.ac.signal,true)}
  catch(e){if(!(e instanceof Int)){console.error(e);blk.append(el('div','o e','cli: '+(e&&e.message||e)));S.status=1}else S.status=130}
  S.busy=false;delete pl.dataset.busy;if(S.live)S.live.stop();
  if(!/^(share|shot|save|copy)\b/.test(t))S.last={cmd:t,text};
  if(!S.reader)setPS(basePS());if(addr)setAddr(t);follow(blk)}

/* ---------- prompt line ---------- */
function redraw(){const v=inp.value,f=D.activeElement===inp;const p=f?(inp.selectionStart??v.length):v.length;
  ty.textContent=v.slice(0,p);cur.textContent=v[p]||'\u00a0';ty2.textContent=v.slice(p+1);pl.classList.toggle('idle',!f);
  /* The cursor block sits on the first letter of the suggestion, as it would on any next letter. */
  gShown=G&&G.v===v&&p===v.length&&gOK()?G.t:'';if(gShown)cur.textContent=gShown[0]===' '?'\u00a0':gShown[0];gh.textContent=gShown.slice(1);if(!G||G.v!==v)gSched()}
function setVal(v,pos){inp.value=v.slice(0,MAXIN);const p=pos==null?inp.value.length:pos;try{inp.setSelectionRange(p,p)}catch(e){}redraw()}
function enter(){const v=inp.value;
  /* While a program runs in Linux, a typed line is that program's input. */
  if(S.vmIn&&!S.reader){setVal('');if(typeof TABRE!=='undefined'&&TABRE.test(v)){tabDo(v.trim().split(/\s+/)[1]);return}S.vmIn(v+'\n',v);return}
  if(!S.reader&&!v.trim()&&(S.live||S.busy))return;setVal('');
  if(S.reader){const raw=S.raw&&S.raw.clean===v?S.raw.raw:v;S.raw=null;if(S.blk){echoLine(S.blk,S.ps,mask(v));follow(S.blk)}const r=S.reader;
    /* exit or quit leaves any question a command asks: a game, a prompt, a try pick. */
    if(/^\s*(exit|quit)\s*$/i.test(v)&&!(S.ropt&&S.ropt.multi)){r(null);return}r(raw);return}
  submit(v)}
function ctrlC(){const v=inp.value;if(!S.busy&&!S.live&&!S.reader&&typeof tabStop==='function'&&tabStop()){setVal('');return}
  if(S.live||S.reader||S.busy)interrupt();else{const b=el('div','blk');echoLine(b,S.ps,v+'^C');out.append(b);follow(b)}setVal('')}
function histMove(d){const n=S.hist.length;if(!n)return;if(S.hpos<0){if(d<0)return;S.draft=inp.value;S.hpos=n-1}else{S.hpos-=d;if(S.hpos>=n){S.hpos=-1;setVal(S.draft);return}if(S.hpos<0)S.hpos=0}setVal(S.hist[S.hpos])}
/* Completion. cands() returns the candidates for the word at the cursor: thecli's own names and sample files,
   or, while Linux is on, the machine's real commands and files. */
function cparts(){const pos=inp.selectionStart??inp.value.length,v=inp.value.slice(0,pos),rest=inp.value.slice(pos),wd=/[^\s|;&]*$/.exec(v)[0],before=v.slice(0,v.length-wd.length);
  return{v,rest,wd,before,isCmd:/(^|[|;&]\s*|(^|\s)(sudo|man|which|type|tldr|time|help)\s+)$/.test(before),isPkg:/(^|[|;&]\s*)npx\s+(-y\s+|--yes\s+)?$/.test(before)}}
const toVm=v=>S.machine==='vm'&&typeof VMPASS!=='undefined'&&(!VMPASS.test(v)||/^\s*download\s/.test(v));
async function cands(q){const vm=toVm(q.v);
  if(vm)return vmCands(q);
  return q.isPkg?Object.keys(PKGS).filter(n=>n.startsWith(q.wd)).sort():q.isCmd?[...new Set([...Object.keys(CM).filter(n=>!CM[n].hidden),...Object.keys(MACH[S.machine].alias)])].filter(n=>n.startsWith(q.wd)).sort():fsComplete(q.wd)}
async function complete(){if(gShown){gTake();return}const q=cparts(),val=inp.value,c=await cands(q);if(inp.value!==val||!c||!c.length)return;const{before,wd,rest}=q;
  if(c.length===1){const s=before+c[0]+(c[0].endsWith('/')?'':' ');setVal(s+rest,s.length);return}
  let pre=c[0];for(const k of c)while(!k.startsWith(pre))pre=pre.slice(0,-1);
  if(pre.length>wd.length){setVal(before+pre+rest,(before+pre).length);return}
  const b=el('div','blk');echoLine(b,S.ps,inp.value);b.append(el('div','o',c.map(k=>k.split('/').filter(Boolean).pop()+(k.endsWith('/')?'/':'')).join('  ')));out.append(b);follow(b)}
/* The light text after the cursor is a suggestion: the rest of a line typed before, or the completion of the word.
   Swipe right, press Tab or press the right arrow at the end of the line to take it. */
let G=null,gT=0,gShown='';const GFILE=new Set(['files','text filters']),GFILECMD=new Set(['jq','base64','xxd','md5','sha256sum','sha1sum','python','node','js','json','yaml','csv','diff','box','download']);
function gOK(){return D.activeElement===inp&&!S.reader&&!S.scr&&!S.live&&!S.vmIn&&!S.busy}
function gSched(){clearTimeout(gT);gT=setTimeout(gMake,S.machine==='vm'?180:40)}
async function gMake(){const v=inp.value;if(!v.trim()||!gOK()||(inp.selectionStart??v.length)!==v.length){G={v,t:''};redraw();return}
  let t='';for(let i=S.hist.length-1;i>=0&&i>S.hist.length-200;i--){const hl=S.hist[i];if(hl.length>v.length&&hl.startsWith(v)&&mask(hl)===hl){t=hl.slice(v.length);break}}
  /* A word is completed only once it has a first letter, and a file name only after a command that reads files. */
  const q=cparts(),inVm=toVm(v),c0=CM[((/(?:^|[|;&])\s*([^\s|;&]+)[^|;&]*$/.exec(q.v)||[])[1]||'').toLowerCase()];
  const fileOK=inVm||(c0&&(GFILE.has(c0.group)||GFILECMD.has(c0.names[0])));
  if(!t&&q.wd&&(q.isCmd||q.isPkg||fileOK)){let c=null;try{c=await cands(q)}catch(e){}if(inp.value!==v)return;
    if(c&&c.length){let pre=c[0];for(const k of c)while(!k.startsWith(pre))pre=pre.slice(0,-1);/* Several matches with nothing more in common: suggest one only if it was used before. */
      let used='';if(c.length>1&&pre.length<=q.wd.length){const set=new Set(c);for(let i=S.hist.length-1;i>=0&&!used;i--)for(const w of S.hist[i].split(/[\s|;&]+/))if(set.has(w)){used=w;break}}
      const pick=c.length===1?c[0]+(c[0].endsWith('/')?'':' '):pre.length>q.wd.length?pre:used;if(pick&&pick.startsWith(q.wd))t=pick.slice(q.wd.length)}}
  G={v,t:t.slice(0,MAXIN-v.length)};redraw()}
function gTake(){const t=gShown;if(!t)return false;G=null;setVal(inp.value+t);follow();return true}
let pasteInfo=null;
inp.addEventListener('paste',e=>{let t='';try{t=(e.clipboardData||W.clipboardData).getData('text')||''}catch(er){}
  pasteInfo={t,v:inp.value,s:inp.selectionStart??inp.value.length,e:inp.selectionEnd??inp.value.length};setTimeout(()=>{pasteInfo=null;redraw()},60)});
inp.addEventListener('input',e=>{if(S.scr){const t=inp.value;inp.value='';redraw();if(t)S.scr.text(t);return}
  if(pasteInfo){const p=pasteInfo;pasteInfo=null;
    if(p.t){const clean=p.t.replace(/\r\n|\r|\n/g,' ');const nv=(p.v.slice(0,p.s)+clean+p.v.slice(p.e)).slice(0,MAXIN);const pos=Math.min(MAXIN,p.s+clean.length);
      inp.value=nv;try{inp.setSelectionRange(pos,pos)}catch(er){}
      S.raw=S.reader&&S.ropt.multi?{clean:nv,raw:(p.v.slice(0,p.s)+p.t+p.v.slice(p.e)).slice(0,MAXTEXT)}:null}}
  else if(/[\r\n]/.test(inp.value))inp.value=inp.value.replace(/[\r\n]+/g,' ');
  if(e.inputType==='insertLineBreak'){enter();return}
  redraw()});
for(const ev of ['keyup','click','focus','blur','select'])inp.addEventListener(ev,redraw);
/* The input is one invisible line laid over the drawn text, which wraps and starts after the prompt.
   So a tap is mapped here to the drawn character under the finger, and the cursor goes there.
   A long press is left to the browser, for its paste menu. */
function idxAt(cx,cy){const v=inp.value;if(!v)return 0;const p=clamp(D.activeElement===inp?(inp.selectionStart??v.length):v.length,0,v.length),r=D.createRange(),rows=[];
  for(let i=0;i<v.length;i++){let n,o;if(i<p){n=ty.firstChild;o=i}else if(i===p){n=cur.firstChild;o=0}else{n=ty2.firstChild;o=i-p-1}if(!n)continue;
    try{r.setStart(n,o);r.setEnd(n,o+1)}catch(e){continue}const b=r.getClientRects()[0];if(!b||!b.width)continue;
    let row=rows[rows.length-1];if(!row||Math.abs(row.top-b.top)>b.height/2){row={top:b.top,bottom:b.bottom,c:[]};rows.push(row)}row.c.push([i,b.left,b.right])}
  if(!rows.length)return v.length;let row=rows.find(w=>cy>=w.top&&cy<w.bottom);if(!row)row=cy<rows[0].top?rows[0]:rows[rows.length-1];
  for(const [i,l,rt] of row.c)if(cx<rt)return cx<l&&i===row.c[0][0]?i:i;
  const last=row.c[row.c.length-1][0];return row===rows[rows.length-1]?v.length:last}
function tapAt(cx,cy){const i=idxAt(cx,cy);if(D.activeElement!==inp)inp.focus({preventScroll:true});try{inp.setSelectionRange(i,i)}catch(e){}redraw()}
{let tx=0,ty0=0,tt=0;
  inp.addEventListener('touchstart',e=>{const t=e.changedTouches[0];tx=t.clientX;ty0=t.clientY;tt=Date.now()},{passive:true});
  /* When the keyboard is closed the browser handles the tap itself, so the keyboard opens on the first tap; the cursor is placed on the click that follows. */
  let pend=null;
  inp.addEventListener('touchend',e=>{const t=e.changedTouches[0];if(e.touches.length||Date.now()-tt>350||Math.abs(t.clientX-tx)>10||Math.abs(t.clientY-ty0)>10)return;
    if(D.activeElement!==inp){pend=[t.clientX,t.clientY,Date.now()];return}
    if(e.cancelable)e.preventDefault();tapAt(t.clientX,t.clientY)});
  inp.addEventListener('click',()=>{const q=pend;pend=null;if(q&&Date.now()-q[2]<1000)tapAt(q[0],q[1])});
  inp.addEventListener('mousedown',e=>{if(e.button!==0||e.detail>1)return;e.preventDefault();tapAt(e.clientX,e.clientY)})}

D.addEventListener('selectionchange',()=>{if(D.activeElement===inp)redraw()});
inp.addEventListener('keydown',e=>{const k=e.key,L=S.live;
  if(S.scr){S.scr.key(e);return}
  if(e.ctrlKey&&!e.metaKey&&!e.altKey){const l=k.toLowerCase();
    if(l==='c'){if(String(W.getSelection()))return;e.preventDefault();ctrlC();return}
    if(l==='l'){e.preventDefault();clearScreen();return}
    if(l==='u'){e.preventDefault();setVal('');return}
    if(l==='d'&&S.vmIn&&!inp.value){e.preventDefault();S.vmIn('\x04','^D');return}
    if(l==='z'&&S.vmIn){e.preventDefault();S.vmIn('\x1a','^Z');return}
    return}
  if(e.metaKey||e.isComposing)return;
  if(L&&L.onKey&&!S.reader&&!inp.value&&L.onKey(k,e)){e.preventDefault();return}
  if(k==='Enter'){e.preventDefault();enter();return}
  if(k==='ArrowUp'){e.preventDefault();histMove(1);return}
  if(k==='ArrowDown'){e.preventDefault();histMove(-1);return}
  if(k==='Tab'){e.preventDefault();complete();return}
  if(k==='ArrowRight'&&gShown&&(inp.selectionStart??0)===inp.value.length){e.preventDefault();gTake();return}});
function runBtn(e){const b=e.target.closest('button[data-run],button[data-fill]');if(!b)return;
  if(b.dataset.fill){setVal(b.dataset.fill);inp.focus();follow()}else{/* A pick that asks a question opens the keyboard in the same tap. */if(/^try \w/.test(b.dataset.run)&&b.dataset.run!=='try games')inp.focus();submit(b.dataset.run)}}
out.addEventListener('click',runBtn);
{let sx=0,sy=0,stt=0;term.addEventListener('touchstart',e=>{const t=e.changedTouches[0];sx=t.clientX;sy=t.clientY;stt=Date.now()},{passive:true});
  term.addEventListener('touchend',e=>{if(!gShown||S.live||S.scr)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;if(dx>45&&Math.abs(dy)<35&&Date.now()-stt<700&&!String(W.getSelection()))gTake()},{passive:true})}
{let ax=0,ay=0,at=0;term.addEventListener('touchstart',e=>{const t=e.changedTouches[0];ax=t.clientX;ay=t.clientY;at=Date.now()},{passive:true});
  term.addEventListener('touchend',e=>{const t=e.changedTouches[0];if(e.touches.length||Date.now()-at>350||Math.abs(t.clientX-ax)>10||Math.abs(t.clientY-ay)>10)return;
    if(e.target.closest('a,button,input,.game')||String(W.getSelection())||D.activeElement===inp)return;inp.focus({preventScroll:true})})}
term.addEventListener('click',e=>{if(e.target.closest('a,button,input,.game'))return;if(String(W.getSelection()))return;
  /* A tap anywhere on the terminal opens the keyboard. A long press still selects text. */
  inp.focus()});

/* ---------- phone: viewport and status bar tap ---------- */
const vv=W.visualViewport;let parking=false,quiet=0;
/* The body follows the visible part of the screen, so the prompt stays above the on-screen keyboard. */
function size(){const h=vv?vv.height:W.innerHeight,o=vv?Math.max(0,vv.offsetTop):0;D.body.style.height=h+'px';D.body.style.transform=o>.5?'translateY('+o+'px)':'';chW=0;stick()}
function park(){parking=true;W.scrollTo(0,1);setTimeout(()=>{parking=false},80)}
W.addEventListener('scroll',()=>{if(parking)return;if(Date.now()-quiet<800){if(W.scrollY<1)park();return}if(W.scrollY<1){term.scrollTo({top:0,behavior:'smooth'});setTimeout(park,350)}},{passive:true});
if(vv){vv.addEventListener('resize',()=>{quiet=Date.now();size();park();follow()});vv.addEventListener('scroll',()=>{size()})}
W.addEventListener('resize',()=>{size();follow()});
for(const ev of ['focus','blur'])inp.addEventListener(ev,()=>{quiet=Date.now();setTimeout(()=>{size();follow()},350)});

/* ---------- network helper ---------- */
const NOANS='the source did not answer. Try again in a moment.';
/* get(url,x,{type:'json'|'text'|'res',timeout,headers,method}) - every request has a timeout and a size limit. */
async function get(url,x,o={}){
  const ac=new AbortController(),ms=o.timeout||9000;let timed=false;
  const t=setTimeout(()=>{timed=true;ac.abort()},ms),onA=()=>ac.abort();
  if(x&&x.signal){if(x.signal.aborted)throw new Int();x.signal.addEventListener('abort',onA,{once:true})}
  try{const r=await fetch(url,{signal:ac.signal,headers:o.headers,method:o.method||'GET',mode:o.mode||'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'follow',body:o.body});
    if(o.type==='res')return r;
    if(!r.ok){const e=new Error(r.status===404?'no result found.':r.status===429||r.status===403?'the source is busy. Try again in a minute.':'the source answered with status '+r.status+'.');e.status=r.status;throw e}
    const tx=await r.text();
    if(o.type==='text')return tx.slice(0,MAXTEXT);
    if(tx.length>(o.max||2e6))throw new Error('the answer is too large to read here.');
    return JSON.parse(tx)}
  catch(e){if(x&&x.signal&&x.signal.aborted)throw new Int();if(e.status)throw e;
    if(timed)throw new Error('the source took longer than '+Math.round(ms/1000)+' seconds.');
    if(e instanceof SyntaxError)throw new Error('the source sent an answer this page cannot read.');
    throw new Error(navigator.onLine===false?'this device is offline.':NOANS)}
  finally{clearTimeout(t);if(x&&x.signal)x.signal.removeEventListener('abort',onA)}}
const cut=(s,n)=>{s=String(s==null?'':s);return s.length>n?s.slice(0,n-1)+'…':s};
const ago=ms=>{const s=Math.abs(ms)/1000;const u=s<90?[Math.round(s),'second']:s<5400?[Math.round(s/60),'minute']:s<129600?[Math.round(s/3600),'hour']:s<5184000?[Math.round(s/86400),'day']:s<63072000?[Math.round(s/2629800),'month']:[Math.round(s/31557600),'year'];return u[0]+' '+u[1]+(u[0]===1?'':'s')};
const rel=d=>{const ms=new Date(d)-Date.now();return ms<0?ago(ms)+' ago':'in '+ago(ms)};
const fmtDate=d=>{d=new Date(d);return isNaN(d)?'':d.toISOString().slice(0,10)};
const num=n=>Number(n).toLocaleString('en-US');
function opts(a,valued=''){const V=valued.split(' ').filter(Boolean),f={},r=[];
  for(let i=0;i<a.length;i++){const t=a[i];let m;
    if(t==='--'){r.push(...a.slice(i+1));break}
    if((m=/^--([\w-]+)=(.*)$/.exec(t)))f[m[1]]=m[2];
    else if((m=/^--([\w-]+)$/.exec(t))){if(V.includes(m[1])&&i+1<a.length)f[m[1]]=a[++i];else f[m[1]]=true}
    else if(/^-\d+$/.test(t))f.num=+t.slice(1);
    else if(/^-[A-Za-z]/.test(t)){
      for(let j=1;j<t.length;j++){
        const ch=t[j];
        if(V.includes(ch)){f[ch]=t.slice(j+1)||a[++i];break}
        f[ch]=true
      }
    }
    else r.push(t)}
  return {f,r}}
function download(name,blob){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;a.className='hide';D.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
