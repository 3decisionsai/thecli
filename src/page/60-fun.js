
/* ---------- system views ---------- */
const GY='system views';
function browserName(){const u=navigator.userAgent,d=navigator.userAgentData;if(d&&d.brands){const b=d.brands.find(b=>!/not.?a.?brand|chromium/i.test(b.brand))||d.brands[0];if(b)return b.brand+' '+b.version}
  const m=/(Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/([\d.]+)/.exec(u);if(!m)return 'browser';const n={Edg:'Edge',OPR:'Opera',FxiOS:'Firefox',CriOS:'Chrome',Version:'Safari'}[m[1]]||m[1];return n+' '+m[2].split('.')[0]}
const osName=()=>{const u=navigator.userAgent;return /iPhone|iPad|iPod/.test(u)?'iOS':/Android/.test(u)?'Android':/Mac OS X/.test(u)?(navigator.maxTouchPoints>1?'iPadOS':'macOS'):/Windows/.test(u)?'Windows':/CrOS/.test(u)?'ChromeOS':/Linux/.test(u)?'Linux':'unknown'};
C('ps',GY,'What runs in this tab.',(a,x)=>{const t=s=>{const h=Math.floor(s/3600);return h+':'+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};x.print('  PID TTY    TIME      CMD');x.print('    1 tab0   '+pad(t(upSecs()),10)+'cli (this page)');
  if(navigator.serviceWorker&&navigator.serviceWorker.controller)x.print('    2 tab0   '+pad(t(upSecs()),10)+'offline cache worker');x.print(lpad(S.hist.length+2,5)+' tab0   0:00:00   ps')});
C('top htop',GY,'Live tab statistics.',async(a,x)=>{let frames=0,fps=0,lag=0,last=performance.now(),raf;const L=live(x,{onStop(){cancelAnimationFrame(raf)}});const loop=()=>{frames++;if(!L.stopped)raf=requestAnimationFrame(loop)};loop();
  const draw=()=>{const h=heap();L.set(['top - up '+hms(upSecs())+', 1 user','frames     '+(fps||'...')+' per second','loop delay '+lag.toFixed(1)+' ms','cores      '+(navigator.hardwareConcurrency||NA),'memory     '+(navigator.deviceMemory?'about '+navigator.deviceMemory+' GB':NA),'page heap  '+(h?hsz(h.usedJSHeapSize)+' of '+hsz(h.totalJSHeapSize):NA),'network    '+(navigator.onLine?'online':'offline'),'','  PID  CMD','    1  cli (this page)','    2  top'].join('\n'))};
  draw();L.every(1000,()=>{const n=performance.now();lag=Math.max(0,n-last-1000);last=n;fps=frames;frames=0;draw()});await L.done});
C('neofetch fastfetch',GY,'A summary of this browser and device.',(a,x)=>{const s=W.screen,h=heap(),info=[S.env.USER+'@'+S.env.HOSTNAME,'-'.repeat(12),...(MACH[S.machine].os?['Machine: '+MACH[S.machine].os]:[]),'OS: '+osName(),'Browser: '+browserName(),'Shell: cli '+VERSION,'Screen: '+s.width+'x'+s.height+' @'+devicePixelRatio+'x','Terminal: '+cols()+' columns','Cores: '+(navigator.hardwareConcurrency||NA),'Memory: '+(navigator.deviceMemory?'about '+navigator.deviceMemory+' GB':h?hsz(h.jsHeapSizeLimit)+' heap limit':NA),'Language: '+navigator.language,'Theme: '+theme(),'Uptime: '+hms(upSecs())],
  logo=['  _______  ',' |  >_   | ',' |       | ',' |_______| ','  thecli   '];
  if(cols()>=52)for(let i=0;i<Math.max(logo.length,info.length);i++)x.print(pad(logo[i]||'',13)+(info[i]||''),i===0?'h':'');else{x.print(logo.join('\n'));info.forEach((l,i)=>x.print(l,i===0?'h':''))}});

/* ---------- screen effects ---------- */
const GE='screen effects';
C('matrix',GE,'Falling characters.',async(a,x)=>{if(!x.tty)return x.err('matrix: this view needs the screen.');const w=cols(),h=16,CH='abcdefghijklmnopqrstuvwxyz0123456789@#$%&*+=<>',age=Array.from({length:h},()=>new Int16Array(w).fill(99)),ch=Array.from({length:h},()=>Array(w).fill(' ')),drop=Array.from({length:w},()=>-rnd(h*2)),L=live(x);
  L.every(80,()=>{for(let c=0;c<w;c++){drop[c]++;if(drop[c]>=0&&drop[c]<h){age[drop[c]][c]=0;ch[drop[c]][c]=CH[rnd(CH.length)]}if(drop[c]>h+8)drop[c]=-rnd(h)}
    let s='';for(let r=0;r<h;r++){for(let c=0;c<w;c++){s+=age[r][c]<9?(age[r][c]===0?ch[r][c].toUpperCase():ch[r][c]):' ';age[r][c]++}s+='\n'}L.set(s)});await L.done});
const TRAIN=['      o O o                                         ','     ____][__    ___________   ___________          ','    |  __  | |__|  []  []  |_|  []  []  |         ','   /|_|__|_|_|__|__________|_|__________|         ','  `--(o)--(o)-\'  `(o)----(o)\'  `(o)----(o)\'       '];
C('sl',GE,'A train crosses the screen.',async(a,x)=>{if(!x.tty)return x.err('sl: this view needs the screen.');const w=cols(),tw=TRAIN[1].length,L=live(x);let p=w,k=0;
  L.every(55,()=>{k++;const rows=TRAIN.map((l,i)=>{if(i===0)l=k%8<4?l:'     O o O'+' '.repeat(tw-10);let s='';for(let c=0;c<w;c++){const j=c-p;s+=j>=0&&j<l.length?l[j]:' '}return s});L.set(rows.join('\n'));p-=2;if(p<-tw)L.stop()});await L.done});
C('life',GE,'The game of life.',async(a,x)=>{if(!x.tty)return x.err('life: this view needs the screen.');const w=Math.min(cols(),64),h=18;let g=Array.from({length:h},()=>Array.from({length:w},()=>rnd(4)===0?1:0)),gen=0;const L=live(x);
  const draw=()=>L.set(g.map(r=>r.map(v=>v?'o':' ').join('')).join('\n')+'\ngeneration '+gen);draw();
  L.every(140,()=>{gen++;g=g.map((r,y)=>r.map((v,i)=>{let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)n+=g[(y+dy+h)%h][(i+dx+w)%w];return n===3||(v&&n===2)?1:0}));draw()});await L.done});
const FONT={A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',M:'57755',N:'65555',O:'25552',P:'65644',Q:'25563',R:'65655',S:'34216',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',Y:'55222',Z:'71247',0:'75557',1:'26227',2:'61247',3:'61216',4:'55711',5:'74616',6:'34757',7:'71222',8:'75757',9:'75716','.':'00002',',':'00024','!':'22202','?':'61202','-':'00700',':':'02020','+':'02720','/':'11244','_':'00007',"'":'22000','=':'07070','#':'57575',' ':'00000'};
C('figlet banner',GE,'Large letters.',(a,x)=>{const t=(a.length?a.join(' '):x.stdin||'').toUpperCase().slice(0,60);if(!t.trim())return usage(x);const per=Math.max(1,Math.floor(cols()/8)),o=[];
  const words=t.split(' '),lines=[''];for(const w of words){let c=lines[lines.length-1];if(c&&(c+' '+w).length>per){lines.push('');c=''}let s=(c?c+' ':'')+w;while(s.length>per){lines[lines.length-1]=s.slice(0,per);lines.push('');s=s.slice(per)}lines[lines.length-1]=s}
  for(const l of lines){for(let r=0;r<5;r++)o.push([...l].map(ch=>{const g=FONT[ch]||FONT['?'],b=+g[r];return [4,2,1].map(m=>b&m?'██':'  ').join('')}).join('  ').trimEnd());o.push('')}x.print(o.join('\n').trimEnd())},{u:'figlet <text>'});
function wrapText(t,w){const o=[];for(const para of String(t).split('\n')){let l='';for(const wd of para.split(/\s+/)){if(l&&(l+' '+wd).length>w){o.push(l);l=''}let s=(l?l+' ':'')+wd;while(s.length>w){o.push(s.slice(0,w));s=s.slice(w)}l=s}o.push(l)}return o}
C('cowsay',GE,'A cow says your text.',(a,x)=>{const t=a.length?a.join(' '):x.stdin||'moo';const l=wrapText(t.slice(0,600),Math.min(40,cols()-4)),w=Math.max(...l.map(s=>s.length));
  x.print([' '+'_'.repeat(w+2),...l.map((s,i)=>(l.length===1?'< ':i===0?'/ ':i===l.length-1?'\\ ':'| ')+pad(s,w)+(l.length===1?' >':i===0?' \\':i===l.length-1?' /':' |')),' '+'-'.repeat(w+2),'      \\   ^__^','       \\  (oo)\\_____','          (__)\\     )~','              ||--w||','              ||   ||'].join('\n'))},{u:'cowsay <text>'});
const FORTUNES=['A short command today saves a long search tomorrow.','The pipe you learn this week will carry water for years.','Read the output twice before you run the next command.','Small tools, joined well, move large problems.','Your next good idea is already in your history.','A clear name is worth ten comments.','Slow is smooth. Smooth is fast.','The answer is often in the first line of the error.','Today is a good day to delete a line of code.','Curiosity is the best shell.','Backups are a letter to your future self.','Measure first. Then guess less.','One thing at a time is still the fastest way.','A quiet terminal is a happy terminal.','Someone will thank you for the note you write today.','The best time to check the logs was an hour ago. The second best time is now.'];
C('fortune',GE,'A short saying.',(a,x)=>x.print(FORTUNES[rnd(FORTUNES.length)]));
C('hack',GE,'A harmless fake scan, labeled as a demo.',async(a,x)=>{x.head('DEMO. A scripted animation for fun. Every line below is made up.');const hx=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(b=>b.toString(16).padStart(2,'0')).join(''),w=Math.min(24,cols()-22);
  const steps=['locating imaginary mainframe','bouncing signal off 7 pretend satellites','guessing password: hunter2','decrypting pretend vault','downloading 0 real files','covering fictional tracks'];
  for(const s of steps){x.print('> '+s+' ...');if(x.tty){const L=el('div','o');x.blk.append(L);for(let i=0;i<=10;i++){L.textContent='  '+tbar(i/10,1,w)+' '+i*10+'%  '+hx(4);follow(x.blk);await x.sleep(70+rnd(90))}}}
  x.print('');x.head('ACCESS GRANTED (to nothing)');x.mute('End of demo. Every system is exactly as it was.')});

/* ---------- games ---------- */
const GG='games';
const best=(k,v)=>{S.scores[k]=Math.max(S.scores[k]||0,v);return S.scores[k]};
const hint=(d,p)=>phone()?p:d;
C('snake',GG,'Eat, grow, avoid the walls.',async(a,x)=>{if(!x.tty)return x.err('snake: this game needs the screen.');const w=clamp(cols()-2,16,36),h=13;let s=[[5,6],[4,6],[3,6]],dir=[1,0],nd=dir,food,score=0,over=false;
  const place=()=>{do{food=[rnd(w),rnd(h)]}while(s.some(p=>p[0]===food[0]&&p[1]===food[1]))},turn=d=>{const v={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[d];if(v&&!(v[0]===-dir[0]&&v[1]===-dir[1]))nd=v};place();
  const L=live(x,{game:true,onKey:k=>{if(KEYDIR[k]){turn(KEYDIR[k]);return true}},onSwipe:turn});L.pre.style.lineHeight='1.2';
  const draw=()=>{const g=Array.from({length:h},()=>Array(w).fill(' '));g[food[1]][food[0]]='*';s.forEach((p,i)=>{g[p[1]][p[0]]=i?'o':'@'});L.set('+'+'-'.repeat(w)+'+\n'+g.map(r=>'|'+r.join('')+'|').join('\n')+'\n+'+'-'.repeat(w)+'+\nscore '+score+'   best '+best('snake',score)+(over?'   game over':'')+'\n'+hint('arrow keys steer','swipe on the board to steer'))};
  draw();L.every(135,()=>{dir=nd;const hd=[s[0][0]+dir[0],s[0][1]+dir[1]];if(hd[0]<0||hd[1]<0||hd[0]>=w||hd[1]>=h||s.some(p=>p[0]===hd[0]&&p[1]===hd[1])){over=true;draw();L.stop();return}s.unshift(hd);if(hd[0]===food[0]&&hd[1]===food[1]){score++;place()}else s.pop();draw()});await L.done});
C('2048',GG,'Slide and merge tiles to reach 2048.',async(a,x)=>{if(!x.tty)return x.err('2048: this game needs the screen.');let g=Array.from({length:4},()=>[0,0,0,0]),score=0,over=false,won=false;
  const add=()=>{const e=[];g.forEach((r,y)=>r.forEach((v,i)=>{if(!v)e.push([y,i])}));if(e.length){const [y,i]=e[rnd(e.length)];g[y][i]=rnd(10)?2:4}},line=r=>{const v=r.filter(Boolean),o=[];for(let i=0;i<v.length;i++){if(v[i]===v[i+1]){o.push(v[i]*2);score+=v[i]*2;if(v[i]*2===2048)won=true;i++}else o.push(v[i])}while(o.length<4)o.push(0);return o},
    tr=m=>m[0].map((_,i)=>m.map(r=>r[i])),move=d=>{const b=JSON.stringify(g);if(d==='left')g=g.map(line);else if(d==='right')g=g.map(r=>line([...r].reverse()).reverse());else if(d==='up')g=tr(tr(g).map(line));else g=tr(tr(g).map(r=>line([...r].reverse()).reverse()));
      if(JSON.stringify(g)!==b){add();const full=g.every(r=>r.every(Boolean)),stuck=full&&!g.some((r,y)=>r.some((v,i)=>v===r[i+1]||(g[y+1]&&v===g[y+1][i])));if(stuck)over=true}draw();if(over)L.stop()};
  const L=live(x,{game:true,onKey:k=>{if(KEYDIR[k]){move(KEYDIR[k]);return true}},onSwipe:move});L.pre.style.lineHeight='1.2';
  const draw=()=>{const bar='+------+------+------+------+';L.set(bar+'\n'+g.map(r=>'|'+r.map(v=>{const s=v?String(v):'';return ' '.repeat(Math.floor((6-s.length)/2))+s+' '.repeat(Math.ceil((6-s.length)/2))}).join('|')+'|\n'+bar).join('\n')+'\nscore '+score+'   best '+best('2048',score)+(won?'   2048 reached':'')+(over?'   game over':'')+'\n'+hint('arrow keys slide the tiles','swipe on the board to slide'))};
  add();add();draw();await L.done});
C('tetris',GG,'Stack falling blocks into full rows.',async(a,x)=>{if(!x.tty)return x.err('tetris: this game needs the screen.');const w=10,h=16,P=['1111','11/11','010/111','100/111','001/111','011/110','110/011'].map(s=>s.split('/').map(r=>[...r].map(Number))),rot=m=>m[0].map((_,i)=>m.map(r=>r[i]).reverse());
  let b=Array.from({length:h},()=>Array(w).fill(0)),p,px,py,score=0,lines=0,over=false,acc=0;const fits=(m,xx,yy)=>m.every((r,j)=>r.every((v,i)=>!v||(xx+i>=0&&xx+i<w&&yy+j<h&&(yy+j<0||!b[yy+j][xx+i]))));
  const spawn=()=>{p=P[rnd(P.length)];px=Math.floor((w-p[0].length)/2);py=0;if(!fits(p,px,py))over=true},lock=()=>{p.forEach((r,j)=>r.forEach((v,i)=>{if(v&&py+j>=0)b[py+j][px+i]=1}));const keep=b.filter(r=>!r.every(Boolean)),n=h-keep.length;if(n){lines+=n;score+=[0,100,300,500,800][n];b=[...Array.from({length:n},()=>Array(w).fill(0)),...keep]}spawn()};
  const down=()=>{if(fits(p,px,py+1)){py++;return true}lock();return false},act=k=>{if(over)return;if(k==='left'&&fits(p,px-1,py))px--;else if(k==='right'&&fits(p,px+1,py))px++;else if(k==='up'){const r=rot(p);for(const dx of [0,-1,1,-2,2])if(fits(r,px+dx,py)){p=r;px+=dx;break}}else if(k==='down')down();else if(k==='drop'){while(down());score+=2}draw();if(over)L.stop()};
  const L=live(x,{game:true,onKey:k=>{if(KEYDIR[k]){act(KEYDIR[k]);return true}if(k===' '){act('drop');return true}},onSwipe:d=>act(d==='down'?'drop':d),onTap:()=>act('up')});L.pre.style.lineHeight='1.15';
  const draw=()=>{const rows=b.map((r,yy)=>'|'+r.map((v,xx)=>{const j=yy-py,i=xx-px;return v||(p[j]&&p[j][i])?'[]':' .'}).join('')+'|');L.set(rows.join('\n')+'\n+'+'-'.repeat(w*2)+'+\nscore '+score+'   rows '+lines+'   best '+best('tetris',score)+(over?'\ngame over':'')+'\n'+hint('left/right move, up turns, down drops one, space drops all','swipe left/right to move, tap to turn, swipe down to drop'))};
  spawn();draw();L.every(50,()=>{acc+=50;if(acc>=Math.max(120,520-lines*12)){acc=0;down();draw();if(over)L.stop()}});await L.done});
C('mines minesweeper',GG,'Clear the field, avoid the mines.',async(a,x)=>{if(!x.tty)return x.err('mines: this game needs the screen.');const w=9,h=9,N=10;let m=null,open=Array.from({length:h},()=>Array(w).fill(false)),flag=Array.from({length:h},()=>Array(w).fill(false)),cx=4,cy=4,over=false,won=false,fm=false;const t0=Date.now();
  const nb=(xx,yy)=>{const o=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&xx+dx>=0&&xx+dx<w&&yy+dy>=0&&yy+dy<h)o.push([xx+dx,yy+dy]);return o},cnt=(xx,yy)=>nb(xx,yy).filter(([p,q])=>m[q][p]).length;
  const lay=(sx,sy)=>{m=Array.from({length:h},()=>Array(w).fill(false));let k=0;while(k<N){const p=rnd(w),q=rnd(h);if(m[q][p]||(Math.abs(p-sx)<2&&Math.abs(q-sy)<2))continue;m[q][p]=true;k++}};
  const rev=(xx,yy)=>{if(over||flag[yy][xx]||open[yy][xx])return;if(!m)lay(xx,yy);open[yy][xx]=true;if(m[yy][xx]){over=true;return}if(!cnt(xx,yy))nb(xx,yy).forEach(([p,q])=>rev(p,q));if(open.flat().filter(Boolean).length===w*h-N){won=true;over=true;best('mines (fastest win, seconds)',0);const s=Math.round((Date.now()-t0)/1000);S.scores['mines (fastest win, seconds)']=Math.min(S.scores['mines (fastest win, seconds)']||9999,s)}};
  const tg=(xx,yy)=>{if(!over&&!open[yy][xx])flag[yy][xx]=!flag[yy][xx]};
  const L=live(x,{game:true,onKey:k=>{const d=KEYDIR[k];if(d){if(d==='up')cy=Math.max(0,cy-1);if(d==='down')cy=Math.min(h-1,cy+1);if(d==='left')cx=Math.max(0,cx-1);if(d==='right')cx=Math.min(w-1,cx+1);draw();return true}if(k===' '||k==='Enter'){rev(cx,cy);draw();return true}if(k==='f'||k==='F'){tg(cx,cy);draw();return true}},
    onTap:(c,long)=>{const xx=Math.floor(c.col/3),yy=c.row;if(xx<0||xx>=w||yy<0||yy>=h)return;cx=xx;cy=yy;if(long||fm)tg(xx,yy);else rev(xx,yy);draw()}});L.pre.style.lineHeight='1.35';
  const fb=L.btn('flag mode: off',b=>{fm=!fm;b.textContent='flag mode: '+(fm?'on':'off')});
  const draw=()=>{const rows=[];for(let yy=0;yy<h;yy++){let r='';for(let xx=0;xx<w;xx++){const c=open[yy][xx]?(m[yy][xx]?'*':(cnt(xx,yy)||'.')):flag[yy][xx]?'F':over&&m&&m[yy][xx]?'*':'#';r+=(xx===cx&&yy===cy&&!phone())?'['+c+']':' '+c+' '}rows.push(r)}
    L.set(rows.join('\n')+'\nmines '+N+'   flags '+flag.flat().filter(Boolean).length+(won?'   cleared. you win':over?'   boom. game over':'')+'\n'+hint('arrows move, Enter opens, f flags','tap opens a square. Turn on flag mode to mark mines'));if(over)L.stop()};
  draw();await L.done});
const GUESS='about above actor adult after again agent agree ahead alarm album alert alive allow alone along alter among angle angry apple apply arena argue arise array aside asset audio avoid award aware badly baker basic beach began begin being below bench birth black blame blank blind block blood board boost bound brain brand bread break brick brief bring broad brown build buyer cable carry catch cause chain chair chart chase cheap check chest chief child claim class clean clear click climb clock close coach coast could count court cover craft crash cream crime cross crowd crown curve cycle daily dance death delay depth doubt dozen draft drama dream dress drink drive early earth eight empty enemy enjoy enter entry equal error event every exact exist extra faith false fault fiber field fifth fight final first flash fleet floor fluid focus force forth found frame fresh front fruit fully funny giant given glass globe grace grade grand grant grass great green gross group grown guard guess guest guide happy heart heavy hotel house human ideal image index inner input issue joint judge known label large laser later laugh layer learn least leave legal level light limit local logic loose lower lucky lunch magic major maker march match maybe metal might minor model money month moral motor mount mouse mouth movie music never night noise north novel nurse ocean offer often order other ought paint panel paper party peace phase phone photo piece pilot pitch place plain plane plant plate point pound power press price pride prime print prior prize proof proud prove queen quick quiet quite radio raise range rapid ratio reach ready refer right river robot rough round route royal scale scene scope score sense serve seven shall shape share sharp sheet shelf shell shift shirt shock shoot short shown sight since sixth skill sleep slide small smart smile solid solve sorry sound south space spare speak speed spend split sport staff stage stand start state steam steel stick still stock stone store storm story strip study stuff style sugar suite super sweet table taste teach thank theme there thick thing think third three throw tight today topic total touch tough tower track trade train treat trend trial truck truly trust truth twice under union unity until upper urban usage usual valid value video visit vital voice waste watch water wheel where which while white whole whose woman world worry worth would write wrong young youth'.split(' ');
C('guess wordle',GG,'Find the five-letter word in six tries.',async(a,x)=>{if(!x.tty)return x.err('guess: this game needs the screen.');const ans=GUESS[rnd(GUESS.length)];x.print('Guess the five-letter word. You have six tries. Type exit to stop.');x.mute('[A] right letter, right place   (a) right letter, other place   a  not in the word');
  for(let n=1;n<=6;n++){let g;for(;;){g=await x.read('guess '+n+'/6 > ');if(g==null)return 130;g=g.trim().toLowerCase();if(/^[a-z]{5}$/.test(g))break;x.mute('Type five letters.')}
    const res=Array(5).fill(0),left=[...ans];for(let i=0;i<5;i++)if(g[i]===ans[i]){res[i]=2;left[i]=null}for(let i=0;i<5;i++)if(!res[i]){const k=left.indexOf(g[i]);if(k>=0){res[i]=1;left[k]=null}}
    x.print([...g].map((c,i)=>res[i]===2?'['+c.toUpperCase()+']':res[i]===1?'('+c+')':' '+c+' ').join(''),'h');
    if(g===ans){S.scores['guess (wins)']=(S.scores['guess (wins)']||0)+1;x.print('Solved in '+n+(n===1?' try.':' tries.'));return 0}}
  x.print('The word was '+ans.toUpperCase()+'.');return 1});
C('games',GG,'List the games.',(a,x)=>{const seen=new Set();for(const k of Object.keys(CM)){const c=CM[k];if(c.group!==GG||c.name==='games'||seen.has(c.name))continue;seen.add(c.name);x.row(c.name,c.desc)}return 0});
C('scores',GG,'Best scores in this tab.',(a,x)=>{const k=Object.keys(S.scores);if(!k.length)return x.print('No scores yet. Try snake, 2048, tetris, mines or guess.');k.forEach(n=>x.kv(n,String(S.scores[n]),30));});

/* ---------- sharing ---------- */
const GH='sharing';
const shareURL=()=>{const o=location.protocol==='https:'?location.origin:SITE;return S.last.cmd&&mask(S.last.cmd)===S.last.cmd&&!/^(jwt|password)\b/.test(S.last.cmd)?o+'/?run='+encodeURIComponent(S.last.cmd).replace(/%20/g,'+'):o+'/'};
C('share',GH,'Share a link that replays the last command.',async(a,x)=>{const u=shareURL();if(navigator.share){try{await navigator.share({title:'thecli.ai',text:S.last.cmd?'cli $ '+mask(S.last.cmd):'thecli.ai',url:u});x.print('Share sheet opened.');x.mute(u);return}catch(e){if(e&&e.name==='AbortError'){x.print('Share closed.');x.mute(u);return}}}
  x.print('Link to the last command:');x.link(u,u);try{await navigator.clipboard.writeText(u);x.mute('Copied to the clipboard.')}catch(e){}});
C('shot',GH,'Make an image of the last output.',async(a,x)=>{if(!S.last.cmd)return x.err('shot: run a command first, then run shot.');const lines=['cli $ '+mask(S.last.cmd),...wrapText(S.last.text||'',84)].slice(0,70),fs=26,lh=Math.round(fs*1.55),padd=48,cv=el('canvas'),g=cv.getContext('2d'),font=s=>s+' '+fs+'px '+getComputedStyle(D.body).fontFamily;
  g.font=font('400');const cw=g.measureText('M').width,w=Math.max(40,...lines.map(l=>l.length));cv.width=Math.ceil(w*cw+padd*2);cv.height=lines.length*lh+padd*2+lh;g.fillStyle=cssv('--bg');g.fillRect(0,0,cv.width,cv.height);g.textBaseline='top';
  lines.forEach((l,i)=>{if(i===0){g.font=font('400');g.fillStyle=cssv('--mu');g.fillText('cli $ ',padd,padd);g.font=font('600');g.fillStyle=cssv('--hi');g.fillText(l.slice(6),padd+cw*6,padd)}else{g.font=font('400');g.fillStyle=cssv('--fg');g.fillText(l,padd,padd+i*lh)}});
  g.font=font('400');g.fillStyle=cssv('--mu');g.fillText('thecli.ai',padd,padd+lines.length*lh+lh*.3);
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));if(!blob)return x.err('shot: the browser could not draw the image.');const file=new File([blob],'thecli.png',{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'thecli.ai'});x.print('Share sheet opened with the image.');return}catch(e){if(e&&e.name==='AbortError'){x.print('Share closed.');return}}}
  download('thecli.png',blob);x.print('Saved thecli.png, '+cv.width+' x '+cv.height+' pixels.')});
C('save',GH,'Download this session as a text file.',(a,x)=>{const t=out.innerText.replace(/\n{3,}/g,'\n\n').trim();if(!t)return x.err('save: the screen is empty.');download('thecli-session.txt',new Blob(['thecli.ai session, '+new Date().toISOString()+'\n\n'+t+'\n'],{type:'text/plain'}));x.print('Saved thecli-session.txt, '+num(t.length)+' characters.')});
C('install',GH,'Add this site to your home screen.',async(a,x)=>{const os=osName();x.head('Add thecli to your home screen');
  if(os==='iOS'||os==='iPadOS'){x.print('1. Tap the Share button in Safari.');x.print('2. Tap "Add to Home Screen".');x.print('3. Tap "Add".')}else if(os==='Android'){x.print('1. Tap the menu button (three dots).');x.print('2. Tap "Add to Home screen" or "Install app".');x.print('3. Tap "Install".')}
  else{x.print('1. In Chrome or Edge, click the install icon at the right end of the address bar.');x.print('2. Click "Install".');x.print('In Safari on a Mac: File menu, then "Add to Dock".')}
  x.print('');if(!('serviceWorker' in navigator)||location.protocol!=='https:')return x.mute('The offline copy is saved when you run install on https://thecli.ai.');
  try{await navigator.serviceWorker.register('/sw.js');await Promise.race([navigator.serviceWorker.ready,x.sleep(6000)]);x.print('Offline copy saved. Local commands now work with no connection.')}catch(e){if(e instanceof Int)throw e;x.mute('The offline copy could not be saved in this browser.')}});

/* ---------- surprises ---------- */
const leave={vim:'To leave vim: press Esc, type :q! and press Enter.',vi:'To leave vi: press Esc, type :q! and press Enter.',nvim:'To leave nvim: press Esc, type :q! and press Enter.',nano:'To leave nano: press Ctrl+X.',emacs:'To leave emacs: press Ctrl+X, then Ctrl+C.'};
C('vim vi nvim nano emacs','hidden','How to leave an editor.',(a,x)=>{x.print(leave[x.name]);x.mute('You are already out. This terminal shows files with cat.')},{hidden:true});
C('exit logout quit bye','hidden','Say goodbye.',async(a,x)=>{x.print('Goodbye. The terminal stays open for when you come back.');try{await x.sleep(1300)}catch(e){}setTimeout(()=>{clearScreen();setAddr('')},0)},{hidden:true});
C('sudo','hidden','Permission check.',(a,x)=>{if(a.join(' ').toLowerCase()==='make me a sandwich')return x.print('Okay.');x.err('Permission denied. For a real shell, type linux.');return 1},{hidden:true});
C('make','hidden','The classic.',(a,x)=>{if(a.join(' ').toLowerCase()==='me a sandwich')return x.print('What? Make it yourself.');return x.err(RO)},{hidden:true});
C('git','hidden','What git does.',(a,x)=>{x.print('In a real terminal, git tracks changes to files. This site\'s source:');x.link(REPO,REPO)},{hidden:true});
C('reset','hidden','Clear the screen.',()=>{setTimeout(clearScreen,0)},{hidden:true});
C('hello hi hey','hidden','Say hello.',(a,x)=>x.print('Hello. Type help to see what this terminal can do.'),{hidden:true});

/* ---------- these names point to the Linux machine ---------- */
'rm mv cp chmod chown chgrp mkdir rmdir touch ln dd mkfs fdisk mount umount apt apt-get dpkg yum dnf pacman brew snap yarn pnpm gem cargo go kill killall pkill shutdown reboot halt poweroff su useradd userdel usermod crontab systemctl service iptables wget tar unzip zip gzip truncate shred'.split(' ').forEach(n=>C(n,'hidden','Runs in linux.',(a,x)=>x.err(RO),{hidden:true}));

/* ---------- start ---------- */
for(const k of Object.keys(CM))if(!CM[k].hidden||/^(sudo|vim|exit|make|git)$/.test(k))FS.bin[k]='#!/bin/cli\n# built-in command: '+CM[k].name+'\n# '+CM[k].desc+'\n';
C('_md','hidden','Print the command list as Markdown.',(a,x)=>{const o=['# thecli.ai commands','','Every command runs in the browser tab. Linux, Node and Python run in sandboxes there, in memory.',''];for(const g of GR){if(g==='hidden')continue;o.push('## '+g,'');const seen=new Set();for(const k of Object.keys(CM)){const c=CM[k];if(c.group!==g||c.hidden||seen.has(c.name))continue;seen.add(c.name);o.push('- `'+(c.u||c.name)+'` - '+c.desc)}o.push('')}
  o.push('## surprises','','- `vim` - '+leave.vim,'- `exit` - Prints a goodbye line and clears the screen.','- `sudo <anything>` - Prints "Permission denied. For a real shell, type linux."','- `make me a sandwich`, `sudo make me a sandwich` - The two classic answers.','- `help` three times in a row - Prints the hidden list.','','## names that point to linux','','These print "'+RO+'":','','`'+Object.keys(CM).filter(k=>CM[k].desc==='Runs in linux.').join(' ')+'` and output redirection (`>`).','');x.print(o.join('\n'))},{hidden:true});
const LOGO=" _   _               _ _\n| |_| |__   ___  ___| (_)\n| __| '_ \\ / _ \\/ __| | |\n| |_| | | |  __/ (__| | |\n \\__|_| |_|\\___|\\___|_|_|";
/* try: plain-language picks for a person who has never used a terminal. Each asks one question, then runs the command. */
const TRY=[['weather','What is the weather in a city?','city > ','weather','london'],['flight','Look up a flight','flight number such as UA1, or two airports such as ASE to MIA > ','flight','UA1'],['medicine','What is a medicine for?','medicine name > ','medicine','advil'],['stock','How is a stock doing?','company or symbol > ','stock','apple'],['10q','Read a company\'s latest quarterly numbers','company or ticker > ','10q','apple'],['movie','Look up a movie','movie title > ','movie','a few good men'],['qr','Make a QR code for a link','link or text > ','qr','https://thecli.ai'],['games','Play a game']];
C('home start','start','Back to the start screen.',()=>{setTimeout(()=>{clearScreen();startScreen();redraw();stick()},0)});
C('try','start','Six things to try, with no commands to learn.',async(a,x)=>{const k=(a[0]||'').toLowerCase(),t=TRY.find(t=>t[0]===k);
  if(!t){x.head('Tap one');for(const t of TRY)x.btns([[t[1],'try '+t[0]]]);return 0}
  if(k==='games')return x.run(['games']);
  /* try medicine advil runs at once; try medicine alone asks. */
  let w=a.slice(1);if(!w.length){const v=await x.read(t[2]);if(v==null)return 130;w=(v.trim()||t[4]).split(/\s+/)}x.mute('This ran: '+t[3]+' '+w.join(' '));return x.run([t[3],...w])},{u:'try [weather|flight|medicine|stock|qr|games] [words]'});
function startScreen(){const blk=el('div','blk');out.append(blk);const x=mkctx(true,null,blk,new AbortController().signal);if(HOSTED)return hostScreen(x);const lg=el('div','o lv h',LOGO);lg.style.lineHeight='1.2';lg.setAttribute('role','img');lg.setAttribute('aria-label','thecli');x.node(lg);x.print('');
  if(PATHN==='/linux'){x.print('thecli.ai Linux');return}
  if(PATHN==='/linux64'){x.print('thecli.ai Linux 64');return}
  x.print('thecli.ai. A terminal in your browser tab: Linux, Node, Python and network tools.');x.print('');
  x.btns([['try'],['help'],['myip'],['scan','','scan '],['weather','','weather '],['speedtest'],['npx','','npx cowsay hello'],['linux'],['python'],['qr','','qr '],['games'],['rip'],['about']])}
size();
const Q=new URLSearchParams(location.search).get('run');
if(location.pathname.replace(/\/+$/,'')!=='/x'&&!Q)startScreen();
/* A link runs its command on open only when every command in it shows information. A command that runs code, asks the device for
   something, saves a file or opens a machine is typed at the prompt and waits for the person. A link-started command stops after a minute. */
const LINKOK=new Set('home try help list commands man about terms source theme clear echo printf date cal uptime whoami id hostname uname pwd env export unset history which type true false sleep seq ls cd cat less find tree stat file du df grep head tail wc sort uniq cut tr sed awk rev tac nl fold column jq base64 xxd calc expr factor urlencode urldecode uuidgen convert dig nslookup host whois ip traceroute http myip net scan mail propagation weather fx iss quakes moon sun wiki movie film define news repo pkg tldr jwt cron epoch regex diff password qr stopwatch countdown world brandfacts flight holidays advisory alerts stock 10q 10-q 10k 10-k 8k 8-k 13f 13-f filings sec indices wei markets commodities glco currencies fxc movers mov most chart hp gp prices dividends dvd rates btmm yields financials fa company des econ ecst economy finance fin bloomberg insiders insider own mortgage team nba nfl mlb nhl tesla supercharger superchargers zipcode postcode distance dist directions route drive near nearby artist band album song track interactions interaction delays delay country crypto drug recalls trials pubmed arxiv papers x ps top neofetch matrix sl life figlet cowsay fortune hack snake 2048 tetris mines guess games scores hello'.split(' '));
function linkOk(line){if(/[`]|\$\(/.test(line))return false;for(const part of line.split(/\|\||&&|[|;\n]/)){const w=part.trim().split(/\s+/);if(!w[0])return false;const c=CM[w[0].toLowerCase()];if(!c)return false;
    if(c.name==='npx'){if(!(w[1]&&Object.prototype.hasOwnProperty.call(PKGS,w[1])))return false}else if(!LINKOK.has(c.name))return false}return true}
/* ---------- agent mode and embed mode ---------- */
/* A program starts a command with hostRun and gets the text it printed. One command at a time, thirty a minute, two minutes each. */
let hTimes=[],hBusy=false;
function hState(s){D.documentElement.dataset.state=s}
function hostRun(line){return new Promise((res,rej)=>{
  if(typeof line!=='string'||!line.trim())return rej(new Error('give one command as text.'));
  if(line.length>MAXIN)return rej(new Error('a command is at most '+MAXIN+' characters.'));
  if(hBusy||S.busy||S.live||S.reader)return rej(new Error('busy: one command runs at a time. Wait for the result or send stop.'));
  const now=Date.now();hTimes=hTimes.filter(t=>now-t<60000);
  if(hTimes.length>=HLIM.commandsPerMinute)return rej(new Error('limit: '+HLIM.commandsPerMinute+' commands a minute.'));
  hTimes.push(now);hBusy=true;hState('busy');let late=false;
  const tm=setTimeout(()=>{late=true;interrupt()},HLIM.secondsPerCommand*1000);
  submit(line,{addr:false}).then(()=>{clearTimeout(tm);const blk=S.blk;
    let t=blk?[...blk.children].slice(1).map(n=>n.innerText!=null?n.innerText:n.textContent).join('\n').replace(/\u00a0/g,' ').trimEnd():'';
    if(late&&blk)blk.append(el('div','o m','Stopped after '+HLIM.secondsPerCommand+' seconds.'));
    const cut=t.length>MAXTEXT;if(cut)t=t.slice(0,MAXTEXT);
    hBusy=false;hState('ready');res({command:line.trim(),output:t,status:late?124:S.status,ms:Date.now()-now,timedOut:late,truncated:cut})})})}
function hostInput(t){if(!S.reader&&!S.vmIn)return false;setVal(String(t).slice(0,MAXIN));enter();return true}
function hostScreen(x){
  if(MODE==='agent'){x.head('thecli.ai agent mode');x.print('A program drives this page and reads what each command prints.');
    x.print("In the page:  await thecli.run('uname -a')  returns {command, output, status, ms}.");
    x.print('By address:   '+SITE+'/agent?run=uname+-a  runs on open. <html data-state> reads ready or busy.');
    x.mute('Limits: '+HLIM.commandsPerMinute+' commands a minute, '+HLIM.secondsPerCommand+' seconds each, nothing saved, no device access, no keys.');x.link(SITE+'/cli.md',SITE+'/cli.md','Guide: ');return}
  const framed=W.parent!==W;let by='';try{by=(location.ancestorOrigins&&location.ancestorOrigins[0])||(D.referrer?new URL(D.referrer).origin:'')}catch(e){}
  if(framed){x.head('thecli.ai, inside '+(by||'another site'));x.print('That site can run commands here and read what they print.');
    x.mute('Keys and passwords are refused here, nothing is saved, and the device is never asked for anything.')}
  else{x.head('thecli.ai embed mode');x.print('Put this terminal in any page:');x.print('  <iframe src="'+SITE+'/embed" style="width:100%;height:420px;border:0"></iframe>');
    x.print("Run a command from that page:  frame.contentWindow.postMessage({thecli:1,id:1,run:'uname -a'},'"+SITE+"')");x.print('The answer arrives as a message: {thecli:1,id:1,type:"result",output,status}.');
    x.mute('Limits: '+HLIM.commandsPerMinute+' commands a minute, '+HLIM.secondsPerCommand+' seconds each, nothing saved, no device access, no keys.')}
  x.link('Full terminal: '+SITE,SITE);x.btns([['help'],['try'],['linux'],['python']])}
if(HOSTED)hState('ready');
if(MODE==='agent')try{Object.defineProperty(W,'thecli',{value:Object.freeze({version:1,mode:'agent',limits:Object.freeze(HLIM),run:hostRun,input:hostInput,stop(){interrupt()},state(){return D.documentElement.dataset.state}})})}catch(e){}
if(MODE==='embed'&&W.parent!==W){
  /* Only the page that frames this one is heard, and it gets back only the result of a command it sent. */
  W.addEventListener('message',ev=>{if(ev.source!==W.parent)return;const d=ev.data;if(!d||typeof d!=='object'||d.thecli!==1)return;
    const id=typeof d.id==='string'||typeof d.id==='number'?d.id:null,to=ev.origin&&ev.origin!=='null'?ev.origin:'*';
    const back=m=>{try{W.parent.postMessage(Object.assign({thecli:1,id},m),to)}catch(e){}};
    if(typeof d.run==='string')hostRun(d.run).then(r=>back(Object.assign({type:'result'},r)),e=>back({type:'error',error:String(e&&e.message||e)}));
    else if(d.stop===true){interrupt();back({type:'stopped'})}
    else if(typeof d.input==='string')back({type:'input',taken:hostInput(d.input)});
    else if(d.limits===true)back({type:'limits',limits:HLIM})});
  try{W.parent.postMessage({thecli:1,type:'ready',mode:'embed',limits:HLIM},'*')}catch(e){}}
if(Q&&HOSTED){hostRun(Q.slice(0,MAXIN)).catch(e=>{const blk=el('div','blk');out.append(blk);blk.append(el('div','o e','cli: '+e.message))})}
else if(Q){const q=Q.slice(0,MAXIN);
  if(linkOk(q)){S.linkRun=true;const off=()=>{S.linkRun=false};W.addEventListener('keydown',off,{once:true,capture:true});W.addEventListener('pointerdown',off,{once:true,capture:true});submit(q);
    setTimeout(()=>{if(S.linkRun&&(S.busy||S.live)){interrupt();const blk=el('div','blk');out.append(blk);mkctx(true,null,blk,new AbortController().signal).mute('Stopped after one minute. Run it again to continue.')}S.linkRun=false},60000)}
  else{const blk=el('div','blk');out.append(blk);const x=mkctx(true,null,blk,new AbortController().signal);x.mute('This link carries a command. It runs when you press Enter or tap run.');x.btns([['run',q]]);setVal(q)}}
else if(PATHN==='/linux'){D.title='thecli.ai Linux - a real Linux in your browser';submit('linux',{addr:false})}
else if(PATHN==='/linux64'){D.title='thecli.ai Linux 64 - a 64-bit Linux in your browser';submit('linux 64',{addr:false})}
redraw();stick();
if(W.matchMedia('(pointer:fine)').matches)try{inp.focus({preventScroll:true})}catch(e){}
W.addEventListener('load',()=>{size();park()});if(D.readyState==='complete')park();
})();
</script>
</body>
</html>
