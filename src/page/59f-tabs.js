
/* ---------- tabs: up to three Linux shells side by side ---------- */
/* Each tab has its own shell in the machine and its own screen of output. A command that is still running
   when you leave a tab keeps running there and keeps writing to that tab. */
var TABS=[{n:1,ch:0,el:out,machine:'cli',job:null}],CUR=0;
const tabBar=el('div','bar');tabBar.id='tabs';tabBar.style.display='none';term.insertBefore(tabBar,pl);
function tabDraw(){tabBar.textContent='';if(TABS.length<2){tabBar.style.display='none';return}tabBar.style.display='';
  TABS.forEach((t,i)=>{const b=el('button','b'+(i===CUR?' on':''),'tab '+t.n+(t.job&&i!==CUR?' *':''));b.type='button';b.addEventListener('click',e=>{e.stopPropagation();tabGo(i);inp.focus({preventScroll:true})});tabBar.append(b)});
  if(TABS.length<3){const b=el('button','b','+');b.type='button';b.setAttribute('aria-label','new tab');b.addEventListener('click',e=>{e.stopPropagation();tabDo('new');inp.focus({preventScroll:true})});tabBar.append(b)}}
function tabGo(i){if(i===CUR||!TABS[i])return true;const a=TABS[CUR];
  if(S.busy||S.reader||S.live||S.scr){if(S.busy&&a.job&&!S.reader&&!S.live&&!S.scr)a.job.leave();else return false}
  a.machine=S.machine;a.el.style.display='none';CUR=i;const b=TABS[i];out=b.el;b.el.style.display='';S.machine=b.machine;S.vmIn=b.job?b.job.feed:null;setPS(basePS());setVal('');tabDraw();
  requestAnimationFrame(()=>{term.scrollTop=term.scrollHeight;stick()});return true}
function tabStop(){const t=TABS[CUR];if(!t.job)return false;t.job.stop();return true}
function tabClose(i){if(i<=0||!TABS[i])return;const t=TABS[i];if(CUR===i){S.vmIn=null;a0();}function a0(){t.el.style.display='none';CUR=0;out=TABS[0].el;out.style.display='';S.machine=TABS[0].machine;S.vmIn=TABS[0].job?TABS[0].job.feed:null;setPS(basePS())}
  try{VM.f.contentWindow.postMessage({vm:1,op:'key',ch:t.ch,text:'\x03'},'*');VM.f.contentWindow.postMessage({vm:1,op:'key',ch:t.ch,text:'exit\n'},'*')}catch(e){}
  t.el.remove();TABS.splice(i,1);if(CUR>i)CUR--;tabDraw();requestAnimationFrame(()=>{term.scrollTop=term.scrollHeight;stick()})}
function tabsReset(){while(TABS.length>1){const t=TABS.pop();t.el.remove()}CUR=0;out=TABS[0].el;out.style.display='';TABS[0].job=null;tabDraw()}
/* Output from a background job (a command ended with &) arrives on its own and is added to its tab. */
function tabBg(ch,text){const t=TABS.find(k=>k.ch===ch);if(!t)return;const b=el('div','blk');b.append(el('div','o',ansi(text.replace(/\r\n/g,'\n').replace(/\r/g,'')).replace(/^\n+|\n+$/g,'')));t.el.append(b);if(t===TABS[CUR])follow(b);else tabDraw()}
function tabSay(t,cls){const b=el('div','blk');b.append(el('div','o '+(cls||'m'),t));out.append(b);follow(b)}
/* tabDo runs outside a command, so it also works while a program is running in the current tab. */
async function tabDo(k){k=String(k||'').toLowerCase();
  if(k==='close'){if(CUR===0)return tabSay('tab: tab 1 stays. exit leaves Linux.','e');tabClose(CUR);return}
  if(/^[1-3]$/.test(k)){const i=TABS.findIndex(t=>t.n===+k);if(i<0)return tabSay('tab: there is no tab '+k+'. tab new opens one.','e');if(i!==CUR&&!tabGo(i))tabSay('tab: finish or stop the running command first.','e');return}
  if(k==='new'||(!k&&TABS.length<2)){if(TABS.length>=3)return tabSay('tab: three tabs is the most.','e');const ch=[1,2].find(c=>!TABS.some(t=>t.ch===c)),n=[2,3].find(c=>!TABS.some(t=>t.n===c));
    for(let i=0;i<40&&VM&&!VM.chok[ch];i++)await new Promise(r=>setTimeout(r,250));if(!VM||!VM.chok[ch])return tabSay('tab: the new shell did not start. Try again in a moment.','e');
    const d=el('div','tabout');d.style.display='none';d.addEventListener('click',runBtn);term.insertBefore(d,tabBar);TABS.push({n,ch,el:d,machine:'vm',job:null});
    if(!tabGo(TABS.length-1)){TABS.pop();d.remove();return tabSay('tab: finish or stop the running command first.','e')}
    tabSay('tab '+n+': another shell in the same Linux. tab 1 goes back. exit closes this tab.');return}
  if(!k){tabGo((CUR+1)%TABS.length);return}
  tabSay('usage: tab [new|1|2|3|close]','e')}
var TABRE=/^\s*tabs?(\s+(new|close|[1-3]))?\s*$/i;
C('tab tabs','system views','Open or switch a Linux tab. Each tab is its own shell.',(a,x)=>{if(!VM||!VM.ok)return x.err('tab: turn Linux on first. Type: linux');setTimeout(()=>tabDo(a[0]),0);return 0},{u:'tab [new|1|2|3|close]'});
