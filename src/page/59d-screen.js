
/* ---------- screen mode: programs that draw the whole screen (vi, nano, top, less) ---------- */
/* A small terminal screen: a grid of characters that understands the cursor and erase codes these programs send. */
const SCRRE=/^\s*(vi|vim|nano|top|htop|less|more|man|mc)(\s|$)/;
function mkScreen(R,Cn){let g=[],cx=0,cy=0,top=0,bot=R-1,st=0,pa='',sv=[0,0];const row=()=>new Array(Cn).fill(' ');for(let i=0;i<R;i++)g.push(row());
  const up=n=>{for(;n>0;n--){g.splice(top,1);g.splice(bot,0,row())}},dn=n=>{for(;n>0;n--){g.splice(bot,1);g.splice(top,0,row())}};
  const lf=()=>{if(cy===bot)up(1);else if(cy<R-1)cy++},cl=()=>{cx=clamp(cx,0,Cn-1);cy=clamp(cy,0,R-1)};
  function csi(c,p){const q=p.replace(/^[?>=!]/,'').split(';').map(v=>parseInt(v,10)),n=q[0]>0?q[0]:1;
    if(c==='A')cy-=n;else if(c==='B'||c==='e')cy+=n;else if(c==='C'||c==='a')cx+=n;else if(c==='D')cx-=n;else if(c==='E'){cy+=n;cx=0}else if(c==='F'){cy-=n;cx=0}
    else if(c==='H'||c==='f'){cy=(q[0]||1)-1;cx=(q[1]||1)-1}else if(c==='G'||c==='`')cx=n-1;else if(c==='d')cy=n-1;
    else if(c==='J'){const m=q[0]||0;if(m===0){for(let i=cx;i<Cn;i++)g[cy][i]=' ';for(let r=cy+1;r<R;r++)g[r]=row()}else if(m===1){for(let i=0;i<=cx&&i<Cn;i++)g[cy][i]=' ';for(let r=0;r<cy;r++)g[r]=row()}else for(let r=0;r<R;r++)g[r]=row()}
    else if(c==='K'){const m=q[0]||0;if(m===0)for(let i=cx;i<Cn;i++)g[cy][i]=' ';else if(m===1)for(let i=0;i<=cx&&i<Cn;i++)g[cy][i]=' ';else g[cy]=row()}
    else if(c==='L'){if(cy>=top&&cy<=bot)for(let k=0;k<n;k++){g.splice(bot,1);g.splice(cy,0,row())}}else if(c==='M'){if(cy>=top&&cy<=bot)for(let k=0;k<n;k++){g.splice(cy,1);g.splice(bot,0,row())}}
    else if(c==='P'){g[cy].splice(cx,n);while(g[cy].length<Cn)g[cy].push(' ')}else if(c==='@'){for(let k=0;k<n;k++)g[cy].splice(cx,0,' ');g[cy].length=Cn}else if(c==='X'){for(let i=cx;i<cx+n&&i<Cn;i++)g[cy][i]=' '}
    else if(c==='S')up(n);else if(c==='T')dn(n);else if(c==='r'){top=clamp((q[0]||1)-1,0,R-1);bot=clamp((q[1]||R)-1,top,R-1);cx=0;cy=0}else if(c==='s')sv=[cx,cy];else if(c==='u'){cx=sv[0];cy=sv[1]}
    cl()}
  return{feed(s){for(const ch of s){const c=ch.charCodeAt(0);
      if(st===0){if(c===27)st=1;else if(ch==='\r')cx=0;else if(ch==='\n'||c===11||c===12)lf();else if(c===8){if(cx>0)cx--}else if(c===9)cx=Math.min(Cn-1,(cx&~7)+8);else if(c<32||c===127){}else{if(cx>=Cn){cx=0;lf()}g[cy][cx++]=ch}}
      else if(st===1){if(ch==='['){st=2;pa=''}else if(ch==='M'){if(cy===top)dn(1);else if(cy>0)cy--;st=0}else if(ch==='D'){lf();st=0}else if(ch==='E'){cx=0;lf();st=0}else if(ch==='7'){sv=[cx,cy];st=0}else if(ch==='8'){cx=sv[0];cy=sv[1];st=0}else if(ch==='('||ch===')'||ch==='#')st=3;else if(ch===']')st=4;else st=0}
      else if(st===3)st=0;else if(st===4){if(c===7||ch==='\\')st=0}
      else if(/[0-9;?>=! ]/.test(ch))pa+=ch;else{csi(ch,pa);st=0}}},
    draw(pre,curEl){const X=Math.min(cx,Cn-1);pre.textContent='';const before=[];for(let r=0;r<cy;r++)before.push(g[r].join('').replace(/\s+$/,''));
      const line=g[cy].join('');pre.append((before.length?before.join('\n')+'\n':'')+line.slice(0,X));curEl.textContent=line[X]||' ';pre.append(curEl);
      const after=[line.slice(X+1).replace(/\s+$/,'')];for(let r=cy+1;r<R;r++)after.push(g[r].join('').replace(/\s+$/,''));pre.append(after.join('\n'))}}}
async function vmScreen(x,line){if(await vmUp(x))return 1;if(VM.qp)await VM.qp;const v=VM,id=++v.n,ch=vch(),post=m=>{try{v.f.contentWindow.postMessage(Object.assign({vm:1,ch},m),'*')}catch(e){}};
  const Cn=clamp(cols(),20,160),pre=el('pre','o scr'),curEl=el('span','scur',' '),bar=el('div','bar');x.blk.append(pre,bar);
  const lh=parseFloat(getComputedStyle(pre).lineHeight)||18,R=clamp(Math.floor((term.clientHeight-pl.offsetHeight-64)/lh),8,50),scr=mkScreen(R,Cn);
  let raf=0,ctrl=false,cb=null;const draw=()=>{raf=0;scr.draw(pre,curEl)},key=t=>post({op:'key',text:t});
  const KEYS={Enter:'\r',Backspace:'\x7f',Tab:'\t',Escape:'\x1b',ArrowUp:'\x1b[A',ArrowDown:'\x1b[B',ArrowRight:'\x1b[C',ArrowLeft:'\x1b[D',Home:'\x1b[H',End:'\x1b[F',PageUp:'\x1b[5~',PageDown:'\x1b[6~',Delete:'\x1b[3~'};
  const txt=t=>{if(ctrl&&t){const c=t.toLowerCase().charCodeAt(0);ctrl=false;if(cb)cb.classList.remove('on');if(c>=97&&c<=122){key(String.fromCharCode(c-96)+t.slice(1));return}}key(t.replace(/\n/g,'\r'))};
  S.scr={text:txt,key(e){if(e.isComposing||e.metaKey)return;const k=e.key;if(e.ctrlKey&&!e.altKey&&k.length===1){const c=k.toLowerCase().charCodeAt(0);if(c>=97&&c<=122){e.preventDefault();key(String.fromCharCode(c-96))}return}
      if(KEYS[k]){e.preventDefault();key(KEYS[k])}}};
  for(const [lab,seq] of [['esc','\x1b'],['tab','\t'],['ctrl',null],['\u2191','\x1b[A'],['\u2193','\x1b[B'],['\u2190','\x1b[D'],['\u2192','\x1b[C'],['ctrl+c','\x03']]){const b=el('button','b',lab);b.type='button';
    b.addEventListener('click',e=>{e.stopPropagation();if(seq==null){ctrl=!ctrl;b.classList.toggle('on',ctrl)}else key(seq);inp.focus({preventScroll:true})});if(seq==null)cb=b;bar.append(b)}
  setVal('');draw();follow(x.blk);
  await new Promise(done=>{v.jobs[id]={ch,out:s=>{scr.feed(String(s));if(!raf)raf=requestAnimationFrame(draw)},done};
    x.signal.addEventListener('abort',()=>{if(!v.jobs[id])return;key('\x03');setTimeout(()=>{if(v.jobs[id]){key('q\r');setTimeout(()=>{if(v.jobs[id]){delete v.jobs[id];done({})}},1200)}},800)},{once:true});
    post({op:'run',id,raw:true,line:'stty rows '+R+' cols '+Cn+' 2>/dev/null; TERM=vt100 '+String(line).slice(0,MAXIN)+'; stty -echo 2>/dev/null'})});
  S.scr=null;if(raf)cancelAnimationFrame(raf);pre.remove();bar.remove();if(x.signal.aborted)throw new Int();return 0}
