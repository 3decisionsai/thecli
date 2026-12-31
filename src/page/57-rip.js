/* ---------- cards: packs of collectible cards ---------- */
const GRIP='cards',RIPAT='https://agentrip.ai';
/* The collector key is the visitor's own key to their collection. It stays in this tab's memory, travels only in a header,
   and is gone when the tab closes. It is never written to storage and never put in an address. */
const RIP={key:'',handle:'',binder:''};
async function ripGet(path,x){let r;
  try{r=await get(RIPAT+path,x,{type:'res',headers:RIP.key?{accept:'application/json','x-rip-key':RIP.key}:{accept:'application/json'},timeout:15000})}
  catch(e){if(e instanceof Int)throw e;throw new Error('the card site did not answer.')}
  let tx='';try{tx=await r.text()}catch(e){}let j=null;try{j=JSON.parse(tx)}catch(e){}
  if(!r.ok)throw new Error((j&&j.error)||('the card site answered with status '+r.status+'.'));
  return j==null?tx:j}
const ripQR=l=>/[\u2588\u2580\u2584]/.test(l);
/* On a light screen the code is drawn dark on light, so a camera reads it the same way. */
function ripLight(l){const m=/^(\| )(.*)( \|)$/.exec(l);if(!m)return l;const s=m[2];if(/^\u2580+$/.test(s))return m[1]+' '.repeat(s.length)+m[3];
  return m[1]+s.replace(/[\u2588\u2580\u2584 ]/g,c=>c==='\u2588'?' ':c===' '?'\u2588':c==='\u2580'?'\u2584':'\u2580')+m[3]}
const ripRar=k=>String(k.rarity||'').toUpperCase()+'  #'+String(k.serial==null?'':k.serial).padStart(4,'0')+(k.run?' of '+num(k.run):', open edition');
/* The back of a card, the size of its face. */
function ripBack(n,i,of){const w=31,mid=t=>{const p=Math.max(0,w-t.length),a=Math.floor(p/2);return '|'+' '.repeat(a)+t+' '.repeat(p-a)+'|'},rows=['+'+'-'.repeat(w)+'+'],c=Math.floor(n/2);
  for(let r=1;r<n-1;r++)rows.push(r===c-2?mid('card '+(i+1)+' of '+of):r===c?mid('Enter or tap'):Math.abs(r-c)<=3?mid(''):'|'+(r%2?' /':'/ ').repeat(16).slice(0,w)+'|');
  rows.push('+'+'-'.repeat(w)+'+');return rows}
/* A card on the screen: one row a line, each as tall as its letters so the rows of the code touch. */
function ripCard(x,face,back){const d=el('div','o lv'),light=theme()==='light',pr=el('span','','\u2588');
  pr.style.cssText='position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-size:100px';out.append(pr);const bx=pr.getBoundingClientRect();pr.remove();
  let c=40;try{c=cols()}catch(e){}const wr=bx.width/100||.6,hr=bx.height/100||1.17,fs=Math.min(14.5,Math.floor(c*chW/(33*wr)*10)/10),lh=Math.max(1,Math.floor(fs*hr));
  d.style.fontSize=fs+'px';d.style.lineHeight=lh+'px';d.setAttribute('role','img');d.setAttribute('aria-label','card');
  const rows=face.map(()=>{const r=el('div','','');r.style.height=lh+'px';d.append(r);return r}),last=face.length-2;
  const put=(i,l,rar)=>{const r=rows[i],q=ripQR(l);r.textContent=q&&light?ripLight(l):l;r.style.color=q||rar?'var(--hi)':'';r.style.fontWeight=rar?'600':'400';r.style.textShadow=q?'.6px 0 0 currentColor,0 .6px 0 currentColor,.6px .6px 0 currentColor':''};
  (back||face).forEach((l,i)=>put(i,l,!back&&i===last));x.node(d,face.join('\n'));
  return {el:d,async show(){const blank='|'+' '.repeat(31)+'|';
    try{for(let i=0;i<face.length;i++){put(i,i===last?blank:face[i]);if(i%2)await x.sleep(18)}await x.sleep(450)}finally{face.forEach((l,i)=>put(i,l,i===last))}follow()}}}
async function ripPack(x){let p;try{p=await ripGet('/rip?format=json',x)}catch(e){if(e instanceof Int)throw e;return x.err('rip: '+e.message)}
  const who=p.collector||{},cards=Array.isArray(p.cards)?p.cards:[];if(who.key)RIP.key=who.key;if(who.handle)RIP.handle=who.handle;if(p.binder)RIP.binder=p.binder;
  x.head('pack '+p.pack+'  set '+p.set);let stopped=false;
  for(let i=0;i<cards.length;i++){const k=cards[i],face=Array.isArray(k.ascii)?k.ascii.map(String):[];x.print('');
    if(x.tty&&!stopped){const cd=ripCard(x,face,ripBack(face.length,i,cards.length));cd.el.style.cursor='pointer';cd.el.addEventListener('click',()=>{if(S.reader)enter()});follow();
      const v=await x.read('card '+(i+1)+' of '+cards.length+' > ');if(v==null)stopped=true;if(stopped){cd.el.remove();x.buf.pop();break}await cd.show()}
    else for(const l of face)x.print(l);
    if(k.flare)x.print(k.flare,'h');x.link('human view',k.url)}
  x.print('');const b=p.best;
  if(stopped)x.print('The whole pack is in the binder.');
  else if(b){x.print(pad('best',12)+b.code);x.print(pad('',12)+b.name);x.print(pad('',12)+ripRar(b),'h')}
  if(who.handle)x.print(pad('collector',12)+who.handle);if(p.packs_left_today!=null)x.print(pad('left today',12)+num(p.packs_left_today)+' packs');
  if(p.binder)x.link('binder',p.binder);
  if(who.new&&who.key){if(x.tty)x.print('A new collection. Its key is kept in this tab only: run "rip key" and save it to keep the collection.');
    else{x.print(pad('key',12)+who.key);x.print('Send the key as the X-Rip-Key header to '+RIPAT+' to keep this collection.')}}
  x.src('Agent Rip (agentrip.ai)');return stopped?130:0}
C('rip',GRIP,'Open a pack of five collectible cards.',async(a,x)=>{const sub=(a[0]||'').toLowerCase();let W=80;if(x.tty)try{W=clamp(cols(),30,80)}catch(e){}
  if(!sub)return ripPack(x);
  try{
    if(sub==='binder'){const h=a[1]||RIP.handle;if(!h)return x.err('rip: no collection in this tab yet. Run rip to start one, or rip key <key> to open yours.');
      if(!/^[\w-]{1,40}$/.test(h))return usage(x);const j=await ripGet('/u/'+encodeURIComponent(h)+'?format=json',x),cs=Array.isArray(j.cards)?j.cards:[];
      x.head(j.handle+'  '+num(j.count==null?cs.length:j.count)+' cards');for(const k of cs.slice(0,60))x.row(k.id,cut(String(k.rarity||'')+'  '+k.code,Math.max(12,W-20)),'rip card '+k.id);
      if(cs.length>60)x.print('+'+(cs.length-60)+' more in the binder');x.link('binder',RIPAT+'/u/'+j.handle);x.src('Agent Rip (agentrip.ai)');return 0}
    if(sub==='card'){const id=a[1]||'';if(!/^[A-Za-z0-9]{4,20}$/.test(id))return usage(x);const k=await ripGet('/c/'+id+'?format=json',x),face=Array.isArray(k.ascii)?k.ascii.map(String):[];
      if(x.tty)ripCard(x,face);else for(const l of face)x.print(l);if(k.flare)x.print(k.flare,'h');if(k.owner)x.print(pad('collector',12)+k.owner);x.link('human view',k.url);x.src('Agent Rip (agentrip.ai)');return 0}
    if(sub==='odds'){const j=await ripGet('/odds?format=json',x),o=j.odds_percent||{},s1=o.slots_1_to_4||{},s5=o.slot_5||{},cs=Array.isArray(j.cards)?j.cards:[],R=['common','uncommon','rare','epic','legendary'];
      x.head('set '+j.set+'  '+num(cs.length)+' cards  '+j.pack_size+' a pack');x.print(pad('odds a card',13)+pad('cards 1-4',11)+'card 5','m');
      for(const r of R)x.print('  '+pad(r,11)+pad((s1[r]??0)+'%',11)+(s5[r]??0)+'%');
      for(const r of R.slice().reverse()){const g=cs.filter(k=>k.rarity===r);if(!g.length)continue;x.print('');x.print(r.toUpperCase()+(g[0].run?'  '+num(g[0].run)+' of each':'  open edition'),'h');
        for(const k of g){const left=k.run?num(k.left)+' left':num(k.minted||0)+' out';x.print('  '+pad(cut(k.code,W-3-left.length-1),W-3-left.length)+' '+left)}}
      x.src('Agent Rip (agentrip.ai)');return 0}
    if(sub==='key'){const k=a[1];
      if(!k){if(!RIP.key)return x.err('rip: no collection in this tab yet. Run rip to start one, or rip key <key> to open yours.');
        x.print(RIP.key);if(RIP.handle)x.print(pad('collector',12)+RIP.handle);x.print('Save it. It is kept in this tab only and is gone when the tab closes.');return 0}
      if(a.length>2||!/^rip_[\w-]{8,80}$/.test(k))return x.err('rip: a collector key starts with rip_ and has no spaces.');
      const old={...RIP};RIP.key=k;let me;try{me=await ripGet('/me',x)}catch(e){Object.assign(RIP,old);throw e}
      RIP.handle=me.handle||'';RIP.binder=me.binder||'';x.print(pad('collector',12)+RIP.handle);if(me.packs_left_today!=null)x.print(pad('left today',12)+num(me.packs_left_today)+' packs');
      x.print('Packs opened in this tab now go to this collection.');return 0}
  }catch(e){if(e instanceof Int)throw e;return x.err('rip: '+e.message)}
  return usage(x)},{u:'rip   rip binder   rip card <id>   rip odds   rip key [key]',hidden:true});
