
/* ---------- sample file system (fixed) ---------- */
const FSDATE=new Date('2026-12-25T12:00:00Z');
const FS={home:{guest:{
  'readme.txt':'Welcome to thecli.ai.\n\nThis is a small sample file system inside your browser tab.\nFor a real one where you can make and delete files, type linux.\nTry: ls, cat notes.md, tree, find . -name "*.txt"\nTry a pipe: cat colors.csv | sort | head -3\n',
  'notes.md':'# Notes\n\n- Every command runs in this tab.\n- Type help to see the full list.\n- Pipes work: cat todo.txt | grep -n pipe | wc -l\n- Share a view with the share command.\n',
  'todo.txt':'learn one new command\ntry a pipe\ncheck the weather\nplay a round of snake\nscan a domain\n',
  'colors.csv':'name,hex,use\nbackground,#101010,page\ntext,#c8c8c8,output\nhighlight,#ffffff,commands\nmuted,#8a8a8a,prompt\nrule,#2a2a2a,lines\n',
  'data.json':'{"site":"thecli.ai","free":true,"license":"MIT","themes":["dark","light"],"limits":{"input":500,"fetched_text":60000},"groups":[{"name":"network","count":12},{"name":"device","count":14},{"name":"games","count":5}]}\n',
  '.profile':'# thecli profile\nexport EDITOR=cat\nalias ll="ls -l"\n',
  projects:{'hello.sh':'#!/bin/cli\necho "hello from $USER on $HOSTNAME"\n','haiku.txt':'a prompt, softly lit\nkeys tap in the quiet room\nthe cursor waits, blinks\n','config.yaml':'name: thecli\nversion: 1\nfeatures:\n  - pipes\n  - sensors\n  - games\ntheme:\n  default: dark\n  accent: none\n'}}},
  etc:{hostname:'thecli\n',motd:'thecli.ai - a free, open source web terminal.\n','os-release':'NAME="thecli"\nVERSION="'+VERSION+'"\nID=thecli\nHOME_URL="'+SITE+'"\n',hosts:'127.0.0.1 localhost\n::1 localhost\n',shells:'/bin/cli\n'},
  bin:{},tmp:{},
  usr:{share:{doc:{'LICENSE':'MIT License. Full text: '+REPO+'/blob/main/LICENSE\n'}}},
  var:{log:{'boot.log':'[ok] screen ready\n[ok] prompt ready\n[ok] sample file system mounted\n[ok] linux, node and python boxes on demand\n[ok] network tools on demand\n'}}};
const isDir=n=>n!==null&&typeof n==='object';
function norm(p){p=p||'.';if(S.machine==='windows')p=p.replace(/^[A-Za-z]:/,'').replace(/\\/g,'/').replace(/^\/Users\/guest/i,'/home/guest');if(p==='~'||p.startsWith('~/'))p=S.env.HOME+p.slice(1);if(!p.startsWith('/'))p=S.env.PWD+'/'+p;const o=[];for(const s of p.split('/')){if(!s||s==='.')continue;if(s==='..')o.pop();else o.push(s)}return '/'+o.join('/')}
function node(p){let n=FS;for(const s of norm(p).split('/').filter(Boolean)){if(!isDir(n)||!Object.prototype.hasOwnProperty.call(n,s))return undefined;n=n[s]}return n}
const fsize=n=>isDir(n)?Object.values(n).reduce((a,c)=>a+fsize(c),0):new TextEncoder().encode(n).length;
function fsComplete(w){const i=w.lastIndexOf('/'),dir=i<0?'':w.slice(0,i+1),base=w.slice(i+1),n=node(dir||'.');if(!isDir(n))return [];
  return Object.keys(n).filter(k=>k.startsWith(base)&&(base.startsWith('.')||!k.startsWith('.'))).sort().map(k=>dir+k+(isDir(n[k])?'/':''))}
function readIn(x,files){if(!files.length){if(x.stdin==null){x.err(x.name+': send text through a pipe or name a file. Example: cat notes.md | '+x.name);return null}return x.stdin}
  const o=[];for(const f of files){const n=node(f);if(n===undefined){x.err(x.name+': '+f+': no such file');return null}if(isDir(n)){x.err(x.name+': '+f+': is a directory');return null}o.push(n.replace(/\n$/,''))}return o.join('\n')}
function textIn(x,r){if(r.length){if(r.length===1){const n=node(r[0]);if(typeof n==='string')return n.replace(/\n$/,'')}return r.join(' ')}
  if(x.stdin!=null)return x.stdin;x.err('usage: '+(CM[x.name].u||x.name+' <text>'));return null}
const usage=x=>x.err('usage: '+(CM[x.name].u||x.name));
const mdate=()=>FSDATE.toISOString().slice(0,16).replace('T',' ');
function lsLong(name,n){return (isDir(n)?'dr-xr-xr-x':'-r--r--r--')+' 1 guest guest '+lpad(fsize(n),6)+' '+mdate()+' '+name+(isDir(n)?'/':'')}

/* ---------- shell basics ---------- */
const G1='shell',G2='text filters',G3='data tools',G4='files',G5='network';
C('help list commands','start','List every command.',(a,x)=>{
  if(a[0])return x.run(['man',a[0]]);
  if(S.helps>=3){S.helps=0;x.head('hidden list');for(const [n,d] of [['vim','how to leave vim'],['exit','a goodbye'],['sudo <anything>','permission check'],['make me a sandwich','the classic'],['sudo make me a sandwich','the classic, part two']])x.row(n,d,n);x.print('')}
  x.head('thecli.ai commands');
  for(const g of GR){if(g==='hidden')continue;x.print('');x.head(g);const seen=new Set();
    for(const k of Object.keys(CM)){const c=CM[k];if(c.group!==g||c.hidden||seen.has(c.name))continue;seen.add(c.name);
      const needs=/<|\|/.test(c.u);x.row(c.name,c.desc,c.name,needs?c.name+' ':'')}}
  x.print('');},{u:'help [command]'});
C('man','start','Explain one command.',(a,x)=>{if(!a[0])return usage(x);const c=CM[a[0]];if(!c)return x.err('man: no entry for '+a[0]);
  x.head(c.name);x.print(c.desc);if(c.u)x.print('usage: '+c.u);if(c.names.length>1)x.print('also: '+c.names.slice(1).join(', '))},{u:'man <command>'});
C('about','start','What this site is.',(a,x)=>{x.head('thecli.ai');x.print('A terminal that runs client side in this browser tab.');x.print('Linux: a real shell with real files. Node: npm, npx, node. Python: python and pip.');x.print('Each runs in a sandboxed frame, in memory. linux save keeps the full Linux in this browser.');x.print('Free and open source, MIT. Zero cookies, zero tracking.');x.link(REPO,REPO,'source: ');x.print('license: MIT');x.link('https://thecli.ai/terms','https://thecli.ai/terms','terms: ')});
C('terms','start','The terms of use.',(a,x)=>{x.print('thecli.ai is free and provided as is, with no warranty. You are responsible for what you run, install and send.');x.print('The relay is for your own interactive use, within its limits.');x.link('https://thecli.ai/terms','https://thecli.ai/terms','full terms: ')});
C('source','start','Repository link and license.',(a,x)=>{x.link(REPO,REPO);x.print('license: MIT')});
C('theme','start','Switch between dark and light.',(a,x)=>{const t=a[0]||(theme()==='dark'?'light':'dark');if(!['dark','light'].includes(t))return usage(x);setTheme(t);x.print('theme: '+t)},{u:'theme [dark|light]'});
C('clear cls','start','Clear the screen.',()=>{setTimeout(clearScreen,0)});
C('echo',G1,'Print text.',(a,x)=>{let n=false,e=false;while(a[0]==='-n'||a[0]==='-e'||a[0]==='-ne'||a[0]==='-en'){if(a[0].includes('n'))n=true;if(a[0].includes('e'))e=true;a=a.slice(1)}
  let s=a.join(' ');if(e)s=s.replace(/\\n/g,'\n').replace(/\\t/g,'\t').replace(/\\\\/g,'\\');x.newline=!n;x.print(s)},{u:'echo <text>'});
C('printf',G1,'Print formatted text.',(a,x)=>{if(!a.length)return usage(x);let i=1;const f=a[0].replace(/\\n/g,'\n').replace(/\\t/g,'\t');
  const one=()=>f.replace(/%(-?\d*)(?:\.(\d+))?([sdfxo%c])/g,(m,w,p,t)=>{if(t==='%')return '%';const v=a[i++]??'';let s=t==='d'?String(parseInt(v)||0):t==='f'?(parseFloat(v)||0).toFixed(p==null?6:+p):t==='x'?(parseInt(v)||0).toString(16):t==='o'?(parseInt(v)||0).toString(8):t==='c'?String(v)[0]||'':String(v);
    if(w){const n=Math.abs(+w);s=w.startsWith('-')?s.padEnd(n):s.padStart(n,w.startsWith('0')&&t!=='s'?'0':' ')}return s});
  let o=one(),g=0;while(i<a.length&&i>1&&g++<200){const b=i;o+=one();if(i===b)break}x.newline=o.endsWith('\n');x.print(o.replace(/\n$/,''))},{u:'printf <format> [values]'});
function strftime(f,d,utc){const g=k=>utc?d['getUTC'+k]():d['get'+k](),p=(n,w=2)=>String(n).padStart(w,'0');
  const loc=o=>d.toLocaleString('en-US',Object.assign(utc?{timeZone:'UTC'}:{},o));
  const tz=utc?'UTC':(/\(([^)]+)\)/.exec(String(d))||[])[1]?.split(' ').map(w=>w[0]).join('')||'';
  const M={Y:()=>g('FullYear'),m:()=>p(g('Month')+1),d:()=>p(g('Date')),e:()=>lpad(g('Date'),2),H:()=>p(g('Hours')),M:()=>p(g('Minutes')),S:()=>p(g('Seconds')),s:()=>Math.floor(d/1000),A:()=>loc({weekday:'long'}),a:()=>loc({weekday:'short'}),B:()=>loc({month:'long'}),b:()=>loc({month:'short'}),Z:()=>tz,j:()=>p(Math.floor((Date.UTC(g('FullYear'),g('Month'),g('Date'))-Date.UTC(g('FullYear'),0,0))/864e5),3),F:()=>g('FullYear')+'-'+p(g('Month')+1)+'-'+p(g('Date')),T:()=>p(g('Hours'))+':'+p(g('Minutes'))+':'+p(g('Seconds')),I:()=>p(g('Hours')%12||12),p:()=>g('Hours')<12?'AM':'PM',u:()=>g('Day')||7,y:()=>p(g('FullYear')%100),n:()=>'\n','%':()=>'%'};
  return f.replace(/%([A-Za-z%])/g,(m,k)=>M[k]?M[k]():m)}
C('date',G1,'Show the date and time.',(a,x)=>{const {f,r}=opts(a);const fm=r.find(t=>t.startsWith('+'));x.print(strftime(fm?fm.slice(1):'%a %b %e %T %Z %Y',new Date(),!!(f.u||f.utc)))},{u:'date [-u] [+format]'});
C('cal',G1,'Show a month calendar.',(a,x)=>{const now=new Date();let m=now.getMonth(),y=now.getFullYear();
  if(a.length===1&&+a[0]>12)y=+a[0];else if(a.length>=1){m=clamp((+a[0]||1)-1,0,11);if(a[1])y=+a[1]||y}
  const t=new Date(y,m,1).toLocaleString('en-US',{month:'long'})+' '+y;x.print(' '.repeat(Math.max(0,Math.floor((20-t.length)/2)))+t);x.print('Su Mo Tu We Th Fr Sa');
  let l=' '.repeat(new Date(y,m,1).getDay()*3);const n=new Date(y,m+1,0).getDate();
  for(let d=1;d<=n;d++){const today=d===now.getDate()&&m===now.getMonth()&&y===now.getFullYear();l+=lpad(d,2)+(today?'<':' ');if(new Date(y,m,d).getDay()===6||d===n){x.print(l.replace(/\s+$/,''));l=''}}
  x.mute('< marks today')},{u:'cal [month] [year]'});
const upSecs=()=>Math.floor((Date.now()-S.t0)/1000);
const hms=s=>{s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'h ':'')+(h||m?m+'m ':'')+s%60+'s'};
C('uptime',G1,'Time since this tab opened.',(a,x)=>x.print('up '+hms(upSecs())+', 1 user, this tab opened '+new Date(S.t0).toLocaleTimeString()));
C('whoami',G1,'Your user name here.',(a,x)=>x.print(S.env.USER));
C('id',G1,'User and group ids.',(a,x)=>x.print('uid=1000(guest) gid=1000(guest) groups=1000(guest),4(readers)'));
C('hostname',G1,'This terminal\'s name.',(a,x)=>x.print(S.env.HOSTNAME));
C('uname',G1,'System name.',(a,x)=>{const p=(navigator.userAgentData&&navigator.userAgentData.platform)||navigator.platform||'browser';const M=MACH[S.machine];x.print(S.machine==='cli'?(a[0]&&/a/.test(a[0])?'thecli thecli '+VERSION+' browser-tab '+p+' web':'thecli'):(a[0]&&/a/.test(a[0])?M.uname+'  (look-alike profile in a browser tab on '+p+')':M.uname.split(' ')[0]))},{u:'uname [-a]'});
C('pwd',G1,'Current folder.',(a,x)=>x.print(showPath(S.env.PWD)));
C('env printenv',G1,'List variables.',(a,x)=>{if(a[0])return x.print(S.env[a[0]]??'');for(const k of Object.keys(S.env))x.print(k+'='+S.env[k])});
C('export set',G1,'Set a variable for this tab.',(a,x)=>{if(!a.length)return x.run(['env']);for(const t of a){const m=/^([A-Za-z_]\w*)=(.*)$/.exec(t);if(m)S.env[m[1]]=m[2];else if(!/^[A-Za-z_]\w*$/.test(t))return x.err('export: use NAME=value')}},{u:'export NAME=value'});
C('unset',G1,'Remove a variable.',(a,x)=>{a.forEach(k=>delete S.env[k])},{u:'unset <NAME>'});
C('alias',G1,'Name a shortcut for this tab.',(a,x)=>{if(!a.length){for(const k of Object.keys(S.alias))x.print('alias '+k+"='"+S.alias[k]+"'");return}
  const t=a.join(' '),m=/^([\w.-]+)=(.*)$/.exec(t);if(!m)return S.alias[t]?x.print('alias '+t+"='"+S.alias[t]+"'"):x.err('alias: use name=command');S.alias[m[1]]=m[2]},{u:'alias [name=command]'});
C('unalias',G1,'Remove a shortcut.',(a,x)=>{a.forEach(k=>delete S.alias[k])},{u:'unalias <name>'});
C('history',G1,'Commands typed in this tab.',(a,x)=>{S.hist.forEach((h,i)=>x.print(lpad(i+1,4)+'  '+mask(h)))});
C('which',G1,'Where a command lives.',(a,x)=>{if(!a[0])return usage(x);for(const n of a){if(CM[n])x.print('/bin/'+CM[n].name);else{x.err(n+' not found');}}},{u:'which <command>'});
C('type',G1,'What a name means.',(a,x)=>{if(!a[0])return usage(x);for(const n of a){if(S.alias[n])x.print(n+' is an alias for '+S.alias[n]);else if(CM[n])x.print(n+' is a built-in command');else x.err('type: '+n+': not found')}},{u:'type <name>'});
C('true',G1,'Succeed.',()=>0);
C('false',G1,'Fail.',()=>1);
C('sleep',G1,'Wait some seconds.',async(a,x)=>{const n=parseFloat(a[0]);if(!(n>=0))return usage(x);await x.sleep(Math.min(n,30)*1000)},{u:'sleep <seconds>'});
C('seq',G1,'Print a run of numbers.',(a,x)=>{const n=a.map(Number);if(!n.length||n.some(isNaN))return usage(x);let [s,st,e]=n.length===1?[1,1,n[0]]:n.length===2?[n[0],1,n[1]]:n;if(!st)return x.err('seq: step must not be 0');
  const o=[];for(let v=s;st>0?v<=e:v>=e;v+=st){o.push(parseFloat(v.toPrecision(12)));if(o.length>=5000)break}x.print(o.join('\n'));if(o.length>=5000)x.mute('stopped at 5000 lines')},{u:'seq [first] [step] <last>'});
C('yes',G1,'Repeat a word, 100 lines.',(a,x)=>{x.print(Array(100).fill(a.join(' ')||'y').join('\n'));x.mute('stopped at 100 lines')},{u:'yes [text]'});
C('time',G1,'Time a command.',async(a,x)=>{if(!a.length)return usage(x);const t=performance.now(),st=await x.run(a),d=(performance.now()-t)/1000;x.print('');x.print('real    '+Math.floor(d/60)+'m'+(d%60).toFixed(3)+'s');return st},{u:'time <command>'});

/* ---------- files ---------- */
C('ls dir',G4,'List a folder.',(a,x)=>{const {f,r}=opts(a);const targets=r.length?r:['.'];let st=0;
  targets.forEach((t,ti)=>{const n=node(t);if(n===undefined){x.err('ls: '+t+': no such file or folder');st=1;return}
    if(targets.length>1){if(ti)x.print('');x.print(t+':')}
    if(!isDir(n)){x.print(f.l?lsLong(t,n):t);return}
    let keys=Object.keys(n).sort();if(!f.a&&!f.A)keys=keys.filter(k=>!k.startsWith('.'));if(f.r)keys.reverse();
    if(f.l){x.print('total '+keys.length);if(f.a){x.print(lsLong('.',n).replace(/\/$/,''));}keys.forEach(k=>x.print(lsLong(k,n[k])))}
    else if(x.piped||f['1'])x.print(keys.join('\n'));
    else{const names=keys.map(k=>k+(isDir(n[k])?'/':'')),w=Math.max(0,...names.map(s=>s.length))+2,per=Math.max(1,Math.floor(cols()/w));
      for(let i=0;i<names.length;i+=per)x.print(names.slice(i,i+per).map(s=>pad(s,w)).join('').trimEnd())}});
  return st},{u:'ls [-la] [path]'});
C('cd',G4,'Change folder.',(a,x)=>{const p=norm(a[0]==='-'?(S.env.OLDPWD||S.env.PWD):(a[0]||S.env.HOME)),n=node(p);if(n===undefined)return x.err('cd: '+a[0]+': no such folder');if(!isDir(n))return x.err('cd: '+a[0]+': is a file');S.env.OLDPWD=S.env.PWD;S.env.PWD=p},{u:'cd [folder]'});
C('cat',G4,'Print a file.',(a,x)=>{const {f,r}=opts(a);const t=readIn(x,r);if(t==null)return 1;if(!r.length&&!f.n)x.newline=x.stdinNewline;x.print(f.n?t.split('\n').map((l,i)=>lpad(i+1,6)+'  '+l).join('\n'):t)},{u:'cat <file>'});
C('less more',G4,'Read a file from the top.',(a,x)=>{const t=readIn(x,opts(a).r);if(t==null)return 1;x.print(t)},{u:'less <file>'});
function walk(p,n,fn,depth=0){fn(p,n,depth);if(isDir(n))for(const k of Object.keys(n).sort())walk((p==='/'?'':p)+'/'+k,n[k],fn,depth+1)}
C('find',G4,'Search for files by name.',(a,x)=>{let start='.',pat=null,type=null;for(let i=0;i<a.length;i++){if(a[i]==='-name'||a[i]==='-iname')pat=a[++i];else if(a[i]==='-type')type=a[++i];else if(!a[i].startsWith('-'))start=a[i]}
  const n=node(start);if(n===undefined)return x.err('find: '+start+': no such file or folder');
  const re=pat?new RegExp('^'+pat.replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*').replace(/\?/g,'.')+'$','i'):null,base=norm(start),o=[];
  walk(base,n,(p,nd)=>{if(type==='f'&&isDir(nd))return;if(type==='d'&&!isDir(nd))return;if(re&&!re.test(p.split('/').pop()))return;o.push(start.replace(/\/$/,'')+p.slice(base==='/'?0:base.length)||start)});
  x.print(o.join('\n'))},{u:'find [path] -name <pattern>'});
C('tree',G4,'Draw a folder as a tree.',(a,x)=>{const t=opts(a).r[0]||'.',n=node(t);if(!isDir(n))return x.err('tree: '+t+': no such folder');let d=0,f=0;const o=[t];
  (function rec(nd,pre){const ks=Object.keys(nd).filter(k=>!k.startsWith('.')).sort();ks.forEach((k,i)=>{const last=i===ks.length-1;o.push(pre+(last?'└── ':'├── ')+k);if(isDir(nd[k])){d++;rec(nd[k],pre+(last?'    ':'│   '))}else f++})})(n,'');
  x.print(o.join('\n'));x.print('');x.print(d+' folders, '+f+' files')},{u:'tree [folder]'});
C('stat',G4,'Details for one file.',(a,x)=>{if(!a[0])return usage(x);const n=node(a[0]);if(n===undefined)return x.err('stat: '+a[0]+': no such file or folder');
  x.kv('File:',norm(a[0]));x.kv('Size:',fsize(n)+' bytes');x.kv('Type:',isDir(n)?'folder':'regular file');x.kv('Access:',isDir(n)?'dr-xr-xr-x':'-r--r--r--');x.kv('Owner:','guest');x.kv('Modify:',mdate()+' UTC')},{u:'stat <file>'});
C('file',G4,'Guess a file type.',(a,x)=>{if(!a[0])return usage(x);for(const t of a){const n=node(t);if(n===undefined){x.err(t+': no such file or folder');continue}
  let k='ASCII text';if(isDir(n))k='directory';else if(/^#!/.test(n))k='script text';else if(/\.json$/.test(t))k='JSON data';else if(/\.csv$/.test(t))k='CSV text';else if(/\.md$/.test(t))k='Markdown text';else if(/\.ya?ml$/.test(t))k='YAML text';x.print(t+': '+k)}},{u:'file <name>'});
const hsz=b=>b<1024?b+'B':b<1048576?(b/1024).toFixed(1)+'K':b<1073741824?(b/1048576).toFixed(1)+'M':(b/1073741824).toFixed(1)+'G';
C('du',G4,'Size of a folder.',(a,x)=>{const {f,r}=opts(a),t=r[0]||'.',n=node(t);if(n===undefined)return x.err('du: '+t+': no such file or folder');const base=norm(t),o=[];
  walk(base,n,(p,nd)=>{if(isDir(nd)&&!(f.s&&p!==base))o.push(pad(f.h?hsz(fsize(nd)):fsize(nd),8)+(t.replace(/\/$/,'')+p.slice(base==='/'?0:base.length)||t))});x.print(o.reverse().join('\n'))},{u:'du [-sh] [folder]'});
C('df',G4,'Storage summary.',async(a,x)=>{const total=fsize(FS);x.print(pad('Filesystem',14)+pad('Size',10)+pad('Used',10)+'Mounted on');x.print(pad('tabfs (ro)',14)+pad(hsz(total),10)+pad(hsz(total),10)+'/');
  try{const e=await navigator.storage.estimate();if(e&&e.quota)x.print(pad('browser',14)+pad(hsz(e.quota),10)+pad(hsz(e.usage||0),10)+'(this site\'s storage allowance)')}catch(e){}});

/* ---------- text filters ---------- */
const rx=(p,fl)=>{try{return new RegExp(p,fl)}catch(e){return new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),fl)}};
C('grep egrep',G2,'Keep lines that match.',(a,x)=>{
  const {f,r}=opts(a,'e m'),p=f.e??r.shift();
  if('m' in f&&!/^\d+$/.test(f.m))return x.err('grep: -m needs a non-negative integer.');
  if(p==null)return usage(x);
  const t=readIn(x,r);if(t==null)return 1;
  const re=rx(p,f.i?'i':''),only=f.o&&!f.v?rx(p,f.i?'gi':'g'):null;
  const limit=f.m==null?Infinity:Number(f.m),o=[];let n=0,i=0;
  const lines=t===''&&!r.length&&!x.stdinNewline?[]:t.split('\n');
  for(const line of lines){
    if(n>=limit)break;
    i++;
    if(re.test(line)===!!f.v)continue;
    n++;
    if(f.c)continue;
    const prefix=f.n?i+':':'';
    if(only){for(const match of line.match(only)||[])if(match)o.push(prefix+match)}
    else o.push(prefix+line)
  }
  x.newline=!!f.c||o.length>0;
  x.print(f.c?String(n):o.join('\n'));return n?0:1
},{u:'grep [-i -v -n -c -o] [-m N] <pattern> [file]  (or after a pipe)'});
C('head',G2,'First lines.',(a,x)=>{const {f,r}=opts(a,'n c');const t=readIn(x,r);if(t==null)return 1;if(f.c)return x.print(t.slice(0,+f.c));const n=f.n!=null?+f.n:f.num??10;x.print(t.split('\n').slice(0,n).join('\n'))},{u:'head [-n N] [file]'});
C('tail',G2,'Last lines.',(a,x)=>{const {f,r}=opts(a,'n c');const t=readIn(x,r);if(t==null)return 1;const l=t.split('\n');const n=f.n!=null?String(f.n):String(f.num??10);x.print((n.startsWith('+')?l.slice(+n-1):l.slice(-(+n)||l.length)).join('\n'))},{u:'tail [-n N] [file]'});
C('wc',G2,'Count lines, words, bytes or characters.',(a,x)=>{
  const {f,r}=opts(a),t=readIn(x,r);if(t==null)return 1;
  // The shell strips a final newline from displayed output. echo -n and printf may omit it.
  const nl=Number(r.length?node(r[r.length-1]).endsWith('\n'):x.stdinNewline);
  const o=[],all=!(f.l||f.w||f.m||f.c);
  if(all||f.l)o.push(t.split('\n').length-1+nl);
  if(all||f.w)o.push((t.match(/\S+/g)||[]).length);
  if(f.m){let chars=nl;for(const _ of t)chars++;o.push(chars)}
  if(all||f.c)o.push(new TextEncoder().encode(t).length+nl);
  x.print(o.length===1?String(o[0]):o.map(v=>lpad(v,7)).join(' ')+(r.length?' '+r.join(' '):''))
},{u:'wc [-l -w -c -m] [file]'});
C('sort',G2,'Sort lines.',(a,x)=>{const {f,r}=opts(a,'k t');const t=readIn(x,r);if(t==null)return 1;let l=t.split('\n');const k=f.k?parseInt(f.k)-1:null,sep=f.t||/\s+/,key=s=>k==null?s:(s.split(sep)[k]??'');
  l.sort((p,q)=>{p=key(p);q=key(q);if(f.n)return (parseFloat(p)||0)-(parseFloat(q)||0);if(f.f){p=p.toLowerCase();q=q.toLowerCase()}return p<q?-1:p>q?1:0});if(f.r)l.reverse();if(f.u)l=[...new Set(l)];x.print(l.join('\n'))},{u:'sort [-r -n -u -k N] [file]'});
C('uniq',G2,'Drop repeated neighbor lines.',(a,x)=>{const {f,r}=opts(a);const t=readIn(x,r);if(t==null)return 1;const o=[];for(const l of t.split('\n')){const p=o[o.length-1];if(p&&p[0]===l)p[1]++;else o.push([l,1])}
  x.print(o.filter(p=>f.d?p[1]>1:f.u?p[1]===1:true).map(p=>(f.c?lpad(p[1],7)+' ':'')+p[0]).join('\n'))},{u:'uniq [-c -d -u] [file]'});
function ranges(s,max){const o=[];for(const p of String(s).split(',')){const m=/^(\d*)(-?)(\d*)$/.exec(p);if(!m)continue;const lo=m[1]?+m[1]:1,hi=m[2]?(m[3]?+m[3]:max):lo;for(let i=lo;i<=Math.min(hi,max);i++)o.push(i-1)}return o}
C('cut',G2,'Pick columns or characters.',(a,x)=>{const {f,r}=opts(a,'d f c');if(!f.f&&!f.c)return usage(x);const t=readIn(x,r);if(t==null)return 1;const d=f.d||'\t';
  x.print(t.split('\n').map(l=>{if(f.c){const ch=[...l];return ranges(f.c,ch.length).map(i=>ch[i]).join('')}const p=l.split(d);return ranges(f.f,p.length).map(i=>p[i]).join(d)}).join('\n'))},{u:'cut -d <sep> -f <list>  or  cut -c <list>'});
function trSet(s){s=s.replace(/\[:upper:\]/g,'A-Z').replace(/\[:lower:\]/g,'a-z').replace(/\[:digit:\]/g,'0-9').replace(/\[:space:\]/g,' \t\n').replace(/\[:alpha:\]/g,'A-Za-z').replace(/\\n/g,'\n').replace(/\\t/g,'\t');const o=[];
  for(let i=0;i<s.length;i++){if(s[i+1]==='-'&&i+2<s.length){for(let c=s.charCodeAt(i);c<=s.charCodeAt(i+2);c++)o.push(String.fromCharCode(c));i+=2}else o.push(s[i])}return o}
C('tr',G2,'Swap or delete characters.',(a,x)=>{const {f,r}=opts(a);if(!r.length||x.stdin==null)return usage(x);const A=trSet(r[0]),B=r[1]?trSet(r[1]):[];let t=x.stdin;
  if(f.d)t=[...t].filter(c=>!A.includes(c)).join('');else if(f.s&&!B.length)t=t.replace(/(.)\1+/gs,(m,c)=>A.includes(c)?c:m);else{if(!B.length)return usage(x);t=[...t].map(c=>{const i=A.indexOf(c);return i<0?c:B[Math.min(i,B.length-1)]}).join('')}x.print(t)},{u:'text | tr <from> <to>   or   tr -d <chars>'});
C('sed',G2,'Substitute text: s/old/new/.',(a,x)=>{const {r}=opts(a,'e');const s=r.shift();if(!s||s[0]!=='s'||s.length<4)return x.err("sed: this sed does substitution. Example: sed 's/old/new/g'");
  const d=s[1],parts=[];let cu='';for(let i=2;i<s.length;i++){if(s[i]==='\\'&&s[i+1]===d){cu+=d;i++}else if(s[i]===d){parts.push(cu);cu=''}else cu+=s[i]}parts.push(cu);if(parts.length<2)return usage(x);
  const fl=parts[2]||'',t=readIn(x,r);if(t==null)return 1;let re;try{re=new RegExp(parts[0],(fl.includes('g')?'g':'')+(fl.includes('i')||fl.includes('I')?'i':''))}catch(e){return x.err('sed: pattern error: '+e.message)}
  const rep=parts[1].replace(/\$/g,'$$$$').replace(/\\(\d)/g,'$$$1').replace(/(^|[^\\])&/g,'$1$$&').replace(/\\&/g,'&').replace(/\\n/g,'\n');x.print(t.split('\n').map(l=>l.replace(re,rep)).join('\n'))},{u:"sed 's/old/new/g' [file]"});
C('awk',G2,'Print chosen fields.',(a,x)=>{const {f,r}=opts(a,'F');const prog=r.shift();const m=prog&&/^\s*(?:\/(.*)\/\s*)?\{\s*print\s*(.*?)\s*;?\s*\}\s*$/.exec(prog);if(!m)return x.err("awk: this awk prints fields. Example: awk -F, '{print $1, $3}'");
  const t=readIn(x,r);if(t==null)return 1;const sep=f.F?(f.F.length===1?f.F:rx(f.F,'')):/\s+/,pat=m[1]?rx(m[1],''):null;
  const items=[];let cu='',q=false;for(const ch of m[2]){if(ch==='"')q=!q;if(ch===','&&!q){items.push(cu);cu=''}else cu+=ch}if(cu.trim()||!items.length)items.push(cu);
  const o=[];t.split('\n').forEach((l,i)=>{if(pat&&!pat.test(l))return;const F=(f.F?l:l.trim()).split(sep);
    o.push(items.map(it=>{it=it.trim();if(!it)return l;let s='';const re=/\$(\d+|NF)|"((?:[^"\\]|\\.)*)"|NR|NF/g;let k;while((k=re.exec(it))){if(k[0]==='NR')s+=i+1;else if(k[0]==='NF')s+=F.length;else if(k[1]!=null){const n=k[1]==='NF'?F.length:+k[1];s+=n===0?l:(F[n-1]??'')}else s+=k[2].replace(/\\t/g,'\t').replace(/\\"/g,'"')}return s}).join(' '))});
  x.print(o.join('\n'))},{u:"awk [-F sep] '{print $1, $2}' [file]"});
C('rev',G2,'Reverse each line.',(a,x)=>{const t=readIn(x,a);if(t==null)return 1;x.print(t.split('\n').map(l=>[...l].reverse().join('')).join('\n'))},{u:'text | rev'});
C('tac',G2,'Print lines last to first.',(a,x)=>{const t=readIn(x,a);if(t==null)return 1;x.print(t.split('\n').reverse().join('\n'))},{u:'text | tac'});
C('nl',G2,'Number the lines.',(a,x)=>{const t=readIn(x,opts(a).r);if(t==null)return 1;let n=0;x.print(t.split('\n').map(l=>l?lpad(++n,6)+'\t'+l:'').join('\n'))},{u:'text | nl'});
C('fold',G2,'Wrap lines at a width.',(a,x)=>{const {f,r}=opts(a,'w');const t=readIn(x,r);if(t==null)return 1;const w=clamp(+(f.w||f.num||80)||80,1,500);x.print(t.split('\n').map(l=>l.match(new RegExp('.{1,'+w+'}','g'))?.join('\n')??'').join('\n'))},{u:'fold [-w N] [file]'});
function table(rows,gap=2){const w=[];rows.forEach(r=>r.forEach((c,i)=>w[i]=Math.max(w[i]||0,String(c).length)));return rows.map(r=>r.map((c,i)=>i===r.length-1?c:pad(c,w[i]+gap)).join('').trimEnd()).join('\n')}
C('column',G2,'Line up columns.',(a,x)=>{const {f,r}=opts(a,'s');const t=readIn(x,r);if(t==null)return 1;const sep=f.s||/\s+/;x.print(table(t.split('\n').filter(l=>l.trim()).map(l=>(f.s?l:l.trim()).split(sep))))},{u:'column -t [-s sep] [file]'});
C('tee',G2,'Pass text through to the screen.',(a,x)=>{if(x.stdin==null)return usage(x);x.newline=x.stdinNewline;x.print(x.stdin)},{u:'text | tee'});

/* ---------- data tools ---------- */
function jqEval(expr,input){
  const splitTop=(s,ch)=>{const o=[];let d=0,q=false,c='';for(let i=0;i<s.length;i++){const k=s[i];if(k==='"'&&s[i-1]!=='\\')q=!q;if(!q){if('([{'.includes(k))d++;if(')]}'.includes(k))d--}if(k===ch&&!d&&!q){o.push(c);c=''}else c+=k}o.push(c);return o};
  const stage=(st,vals)=>{st=st.trim();let m;
    if(st===''||st==='.')return vals;
    if(st==='keys')return vals.map(v=>{if(v===null||typeof v!=='object')throw new Error('keys needs an object or array');return Array.isArray(v)?v.map((_,i)=>i):Object.keys(v).sort()});
    if(st==='length')return vals.map(v=>v==null?0:typeof v==='object'?(Array.isArray(v)?v.length:Object.keys(v).length):typeof v==='string'?v.length:Math.abs(v));
    if(st==='type')return vals.map(v=>v===null?'null':Array.isArray(v)?'array':typeof v);
    if((m=/^map\((.*)\)$/s.exec(st)))return vals.map(v=>{if(!Array.isArray(v))throw new Error('map needs an array');return v.flatMap(e=>run(m[1],[e]))});
    if((m=/^select\((.*?)\s*(==|!=|>=|<=|>|<)\s*(.*)\)$/s.exec(st)))return vals.filter(v=>{const l=run(m[1],[v])[0],r=JSON.parse(m[3]);return m[2]==='=='?l===r:m[2]==='!='?l!==r:m[2]==='>'?l>r:m[2]==='<'?l<r:m[2]==='>='?l>=r:l<=r});
    if(st[0]==='.'){let cur=vals;const re=/\.([A-Za-z_][\w-]*)|\.?\[\s*"([^"]*)"\s*\]|\.?\[\s*(-?\d+)\s*\]|\.?\[\s*\]|\.?\[\s*(-?\d*)\s*:\s*(-?\d*)\s*\]|(\?)/y;let pos=0;
      while(pos<st.length){re.lastIndex=pos;const k=re.exec(st);if(!k)throw new Error('cannot read "'+st.slice(pos)+'"');pos=re.lastIndex;
        if(k[6])continue;
        if(k[1]!=null||k[2]!=null){const key=k[1]??k[2];cur=cur.map(v=>{if(v==null)return null;if(typeof v!=='object'||Array.isArray(v))throw new Error('cannot read .'+key+' on '+(Array.isArray(v)?'an array':'a '+typeof v));return v[key]===undefined?null:v[key]})}
        else if(k[3]!=null)cur=cur.map(v=>{if(v==null)return null;if(!Array.isArray(v))throw new Error('cannot index a non-array');const i=+k[3];return v[i<0?v.length+i:i]??null});
        else if(k[4]!=null||k[5]!=null)cur=cur.map(v=>v==null?null:v.slice(k[4]?+k[4]:0,k[5]?+k[5]:undefined));
        else cur=cur.flatMap(v=>{if(v==null)return [];if(typeof v!=='object')throw new Error('cannot iterate a '+typeof v);return Array.isArray(v)?v:Object.values(v)})}
      return cur}
    throw new Error('this jq reads paths, keys, length, map and select. Cannot read "'+st+'"')};
  const run=(e,vals)=>splitTop(e,'|').reduce((v,st)=>stage(st,v),vals);
  return run(expr,[input])}
C('jq',G3,'Read JSON: paths, keys, length, map.',(a,x)=>{const {f,r}=opts(a);const ex=r.shift()||'.';const t=readIn(x,r);if(t==null)return 1;let j;try{j=JSON.parse(t)}catch(e){return x.err('jq: the input is not valid JSON: '+e.message)}
  let o;try{o=jqEval(ex,j)}catch(e){return x.err('jq: '+e.message)}x.print(o.map(v=>f.r&&typeof v==='string'?v:JSON.stringify(v,null,f.c?0:2)).join('\n'))},{u:"json | jq '.path[0].name'"});
const enc=s=>new TextEncoder().encode(s),hex=b=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join('');
const b64e=s=>{let o='';for(const b of enc(s))o+=String.fromCharCode(b);return btoa(o)};
const b64d=s=>{s=s.replace(/\s+/g,'').replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))};
C('base64',G3,'Encode or decode base64.',(a,x)=>{const {f,r}=opts(a);const t=textIn(x,r);if(t==null)return 1;if(f.d||f.D||f.decode){try{x.print(b64d(t))}catch(e){return x.err('base64: the input is not valid base64')}}else x.print(b64e(t))},{u:'base64 [-d] <text>'});
function md5(b){const K=[],R=[7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296);
  const n=b.length,len=(((n+8)>>6)+1)*64,m=new Uint8Array(len);m.set(b);m[n]=128;const dv=new DataView(m.buffer);dv.setUint32(len-8,(n*8)>>>0,true);dv.setUint32(len-4,Math.floor(n/536870912),true);
  let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
  for(let o=0;o<len;o+=64){let A=a0,B=b0,Cc=c0,Dd=d0;for(let i=0;i<64;i++){let F,g;if(i<16){F=(B&Cc)|(~B&Dd);g=i}else if(i<32){F=(Dd&B)|(~Dd&Cc);g=(5*i+1)%16}else if(i<48){F=B^Cc^Dd;g=(3*i+5)%16}else{F=Cc^(B|~Dd);g=(7*i)%16}
      F=(F+A+K[i]+dv.getUint32(o+g*4,true))>>>0;A=Dd;Dd=Cc;Cc=B;const s=R[(i>>4)*4+i%4];B=(B+((F<<s)|(F>>>(32-s))))>>>0}
    a0=(a0+A)>>>0;b0=(b0+B)>>>0;c0=(c0+Cc)>>>0;d0=(d0+Dd)>>>0}
  const o=new DataView(new ArrayBuffer(16));[a0,b0,c0,d0].forEach((v,i)=>o.setUint32(i*4,v,true));return hex(o.buffer)}
const sumCmd=(name,fn)=>C(name,G3,name.replace('sum','').toUpperCase()+' hash of text.',async(a,x)=>{const r=opts(a).r,t=textIn(x,r);if(t==null)return 1;x.print(await fn(enc(t))+'  '+(r.length===1&&typeof node(r[0])==='string'?r[0]:'-'))},{u:name+' <text or file>'});
sumCmd('md5sum',b=>md5(b));sumCmd('sha1sum',async b=>hex(await crypto.subtle.digest('SHA-1',b)));sumCmd('sha256sum',async b=>hex(await crypto.subtle.digest('SHA-256',b)));
C('xxd hexdump',G3,'Show bytes in hex.',(a,x)=>{const t=textIn(x,opts(a).r);if(t==null)return 1;const b=enc(t).slice(0,4096),o=[],per=cols()<70?8:16;
  for(let i=0;i<b.length;i+=per){const row=[...b.slice(i,i+per)];o.push(i.toString(16).padStart(8,'0')+': '+pad(row.map((v,k)=>v.toString(16).padStart(2,'0')+(k%2?' ':'')).join(''),per*2.5+1)+row.map(v=>v>31&&v<127?String.fromCharCode(v):'.').join(''))}
  x.print(o.join('\n'))},{u:'xxd <text or file>'});
function calc(s){let i=0;s=String(s).replace(/\s+/g,'').replace(/×/g,'*').replace(/÷/g,'/').replace(/\*\*/g,'^').replace(/,(?=\d{3}\b)/g,'');
  const F={sqrt:Math.sqrt,cbrt:Math.cbrt,sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,ln:Math.log,log:Math.log10,log2:Math.log2,abs:Math.abs,floor:Math.floor,ceil:Math.ceil,round:Math.round,exp:Math.exp,min:Math.min,max:Math.max,pow:Math.pow},K={pi:Math.PI,e:Math.E,tau:2*Math.PI};
  const bad=()=>{throw new Error(i>=s.length?'the expression ends early':'cannot read "'+s.slice(i,i+10)+'"')};
  function ex(){let v=tm();while(s[i]==='+'||s[i]==='-'){const o=s[i++],r=tm();v=o==='+'?v+r:v-r}return v}
  function tm(){let v=un();while(s[i]==='*'||s[i]==='/'||s[i]==='%'){const o=s[i++],r=un();v=o==='*'?v*r:o==='/'?v/r:v%r}return v}
  function un(){if(s[i]==='-'){i++;return -un()}if(s[i]==='+'){i++;return un()}return pw()}
  function pw(){let b=at();if(s[i]==='!'){i++;let f=1;for(let k=2;k<=b&&k<171;k++)f*=k;b=f}if(s[i]==='^'){i++;return Math.pow(b,un())}return b}
  function at(){if(s[i]==='('){i++;const v=ex();if(s[i]!==')')bad();i++;return v}
    let m=/^(0x[0-9a-f]+|0b[01]+|\d+\.?\d*(e[+-]?\d+)?|\.\d+)/i.exec(s.slice(i));if(m){i+=m[0].length;return Number(m[0])}
    m=/^[a-z_]\w*/i.exec(s.slice(i));if(m){i+=m[0].length;const n=m[0].toLowerCase();
      if(s[i]==='('){i++;const g=[];if(s[i]!==')'){g.push(ex());while(s[i]===','){i++;g.push(ex())}}if(s[i]!==')')bad();i++;if(!F[n])throw new Error('unknown function '+n);return F[n](...g)}
      if(n in K)return K[n];throw new Error('unknown name '+n)}
    bad()}
  if(!s)throw new Error('give it an expression. Example: calc 2^32 / 7');const v=ex();if(i<s.length)bad();return v}
const fnum=v=>Number.isFinite(v)?(Number.isInteger(v)?String(v):String(parseFloat(v.toPrecision(12)))):String(v);
C('calc bc',G3,'Calculate. Example: calc 2^32 / 7',(a,x)=>{const t=a.length?a.join(' '):x.stdin;if(t==null||!t.trim())return usage(x);for(const l of t.split('\n').filter(s=>s.trim()))x.print(fnum(calc(l)))},{u:'calc <expression>'});
C('expr',G3,'Evaluate a simple expression.',(a,x)=>{if(!a.length)return usage(x);const j=a.join(' ');let m;if((m=/^(.+?)\s*(=|!=|<=|>=|<|>)\s*(.+)$/.exec(j))&&!/[<>]=?|!=|=/.test(m[1])){const l=calc(m[1]),r=calc(m[3]);const b={'=':l===r,'!=':l!==r,'<':l<r,'>':l>r,'<=':l<=r,'>=':l>=r}[m[2]];x.print(b?'1':'0');return b?0:1}
  const v=Math.trunc(calc(j));x.print(String(v));return v?0:1},{u:'expr 6 * 7'});
C('factor',G3,'Prime factors of a number.',(a,x)=>{const t=a.length?a:(x.stdin||'').split(/\s+/).filter(Boolean);if(!t.length)return usage(x);for(const s of t){let n;try{n=BigInt(s)}catch(e){return x.err('factor: '+s+' is not a whole number')}if(n<2n||n>10n**15n)return x.err('factor: use a whole number from 2 to 10^15');
  const f=[];let m=n;for(let p=2n;p*p<=m;p+=(p===2n?1n:2n))while(m%p===0n){f.push(p);m/=p}if(m>1n)f.push(m);x.print(n+': '+f.join(' '))}},{u:'factor <number>'});
C('urlencode',G3,'Encode text for a URL.',(a,x)=>{const t=textIn(x,a);if(t==null)return 1;x.print(encodeURIComponent(t))},{u:'urlencode <text>'});
C('urldecode',G3,'Decode URL text.',(a,x)=>{const t=textIn(x,a);if(t==null)return 1;try{x.print(decodeURIComponent(t.replace(/\+/g,' ')))}catch(e){return x.err('urldecode: the input has a broken % code')}},{u:'urldecode <text>'});
const uuid=()=>crypto.randomUUID?crypto.randomUUID():([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
C('uuidgen uuid',G3,'A random UUID.',(a,x)=>x.print(uuid()));
const UNITS={length:{mm:.001,cm:.01,m:1,km:1000,in:.0254,ft:.3048,yd:.9144,mi:1609.344,nmi:1852},mass:{mg:1e-6,g:.001,kg:1,t:1000,oz:.028349523125,lb:.45359237,st:6.35029318},
  volume:{ml:.001,l:1,tsp:.00492892159375,tbsp:.01478676478125,floz:.0295735295625,cup:.2365882365,pt:.473176473,qt:.946352946,gal:3.785411784},speed:{mps:1,kph:1/3.6,mph:.44704,kn:.514444444,fps:.3048},
  time:{ms:.001,s:1,min:60,h:3600,d:86400,wk:604800,yr:31557600},data:{bit:.125,b:1,kb:1e3,mb:1e6,gb:1e9,tb:1e12,kib:1024,mib:1048576,gib:1073741824,tib:1099511627776},area:{m2:1,km2:1e6,ft2:.09290304,ac:4046.8564224,ha:1e4,mi2:2589988.110336},
  pressure:{pa:1,kpa:1e3,bar:1e5,psi:6894.757293168,atm:101325},energy:{j:1,kj:1e3,cal:4.184,kcal:4184,wh:3600,kwh:3.6e6}};
const UALIAS={mile:'mi',miles:'mi',kilometer:'km',kilometers:'km',kilometre:'km',kilometres:'km',meter:'m',meters:'m',metre:'m',metres:'m',foot:'ft',feet:'ft',inch:'in',inches:'in',yard:'yd',yards:'yd',pound:'lb',pounds:'lb',lbs:'lb',ounce:'oz',ounces:'oz',gram:'g',grams:'g',kilogram:'kg',kilograms:'kg',kilo:'kg',kilos:'kg',stone:'st',ton:'t',tonne:'t',tons:'t',liter:'l',liters:'l',litre:'l',litres:'l',gallon:'gal',gallons:'gal',cups:'cup',pint:'pt',pints:'pt',quart:'qt',quarts:'qt',knot:'kn',knots:'kn','km/h':'kph',kmh:'kph','m/s':'mps',sec:'s',second:'s',seconds:'s',minute:'min',minutes:'min',mins:'min',hour:'h',hours:'h',hr:'h',hrs:'h',day:'d',days:'d',week:'wk',weeks:'wk',year:'yr',years:'yr',byte:'b',bytes:'b',bits:'bit',acre:'ac',acres:'ac',celsius:'c',fahrenheit:'f',kelvin:'k','°c':'c','°f':'f'};
C('convert',G3,'Convert units. Example: convert 5 mi km',(a,x)=>{let t=a.filter(s=>!/^(to|in)$/i.test(s)||a.indexOf(s)===0);let m;if(t.length===2&&(m=/^(-?[\d.]+)([a-z°/0-9]+)$/i.exec(t[0])))t=[m[1],m[2],t[1]];if(t.length!==3)return usage(x);
  const v=parseFloat(t[0]),u=s=>{s=s.toLowerCase();return UALIAS[s]||s},f=u(t[1]),to=u(t[2]);if(isNaN(v))return usage(x);
  if('cfk'.includes(f)&&'cfk'.includes(to)&&f.length===1&&to.length===1){const c=f==='c'?v:f==='f'?(v-32)*5/9:v-273.15,r=to==='c'?c:to==='f'?c*9/5+32:c+273.15;return x.print(fnum(v)+' °'+f.toUpperCase()+' = '+fnum(parseFloat(r.toFixed(4)))+' °'+to.toUpperCase())}
  for(const k of Object.keys(UNITS)){const U=UNITS[k];if(f in U&&to in U)return x.print(fnum(v)+' '+f+' = '+fnum(parseFloat((v*U[f]/U[to]).toPrecision(10)))+' '+to)}
  x.err('convert: these two units belong to different groups, or one is unknown.');x.mute('units: '+Object.keys(UNITS).map(k=>Object.keys(UNITS[k]).join(' ')).join(' | ')+' | c f k')},{u:'convert <amount> <from> <to>'});
