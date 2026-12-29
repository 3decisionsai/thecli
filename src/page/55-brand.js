
/* ---------- built-in npm commands ---------- */
/* PKGS maps an npm package name to the built-in command that stands in for it. Add new ones here. */
const GN='npm commands',PKGS={brandfacts:'brandfacts',bfp:'brandfacts'};
C('npx',GN,'Run a package command, with real Node.',async(a,x)=>{let i=0;while(a[i]==='-y'||a[i]==='--yes'||a[i]==='-q'||a[i]==='--quiet')i++;const name=String(a[i]||'').replace(/(.)@[^/]*$/,'$1').toLowerCase();
  if(!Object.prototype.hasOwnProperty.call(PKGS,name)){if(!name)return usage(x);const st=await boxRun(x,{op:'run',argv:['npx',...a.slice(i)]},true);x.src('npm registry, run by almostnode in a sandboxed frame');return st}return x.run([PKGS[name],...a.slice(i+1)])},{u:'npx <package> <args>'});
const BF='https://thebrandfacts.ai',BFUSE='Usage: brandfacts <brand or domain>   brandfacts products <brand or domain>   brandfacts products keyword <words>   brandfacts search <term>   Add --product for a product name, --limit and --page for more results, --json for the API response.';
const bfq=v=>/^[\w.-]+$/.test(v)?v:'"'+String(v).replace(/(["\\$`])/g,'\\$1')+'"';
const bfprice=p=>{const c=p.currency?p.currency+' ':'';return p.price_min==null?'':c+p.price_min+(p.price_max!=null&&String(p.price_max)!==String(p.price_min)?' to '+p.price_max:'')};
/* names people type for a record, and the record each one opens */
const BFAKA={acechat:'theacechat.com',theacechat:'theacechat.com'};
C('brandfacts bfp',GN,'Look up a brand, its products, or search the Brand Facts registry.',async(a,x)=>{
  const o={json:false,product:false,limit:null,page:1,inn:null,help:false},w=[];
  for(let i=0;i<a.length;i++){const t=a[i];let m;
    if(t==='--json')o.json=true;else if(t==='--product')o.product=true;else if(t==='--help'||t==='-h')o.help=true;else if(t==='-y'||t==='--yes'){}
    else if(t==='--limit'||t==='--page'||t==='--in'){const v=a[++i]??'';if(t==='--limit')o.limit=v;else if(t==='--page')o.page=v;else o.inn=v}
    else if((m=/^--(limit|page|in)=(.*)$/.exec(t))){if(m[1]==='limit')o.limit=m[2];else if(m[1]==='page')o.page=m[2];else o.inn=m[2]}
    else w.push(t)}
  const sub=(w[0]||'').toLowerCase();let mode='lookup',words=w;
  if(o.help||!w.length||(sub==='help'&&w.length===1)){x.print(BFUSE);return 0}
  if(sub==='facts'){words=w.slice(1)}
  else if(sub==='search'||sub==='keyword'){mode='search';words=w.slice(1)}
  else if(sub==='products'||sub==='product'){if((w[1]||'').toLowerCase()==='keyword'){mode='pk';words=w.slice(2)}else{mode='products';words=w.slice(1)}}
  let val=words.join(' ').replace(/\s+/g,' ').trim().replace(/^(["'])(.*)\1$/,'$2');
  if(!val){x.print(BFUSE);return 0}
  if(mode==='lookup'&&!o.product&&BFAKA[val.toLowerCase().replace(/[\s-]+/g,'')])words=[val=BFAKA[val.toLowerCase().replace(/[\s-]+/g,'')]];
  if(val.length>120)return x.err('That value is too long.');
  o.page=Math.max(1,parseInt(o.page)||1);const lim=o.limit==null?null:clamp(parseInt(o.limit)||10,1,50),E=encodeURIComponent;let path;
  if(mode==='lookup'||mode==='products'){const d=val.replace(/^https?:\/\//i,'').replace(/[/?#].*$/,'');
    path=o.product?'/v1/facts?product='+E(val):/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(d)?'/v1/facts?domain='+E(d.toLowerCase()):'/v1/facts?brand='+E(val);if(mode==='products')path+='&include=products'}
  else{const size=lim||(mode==='search'?10:20);path=mode==='search'?'/v1/search?q='+E(val):'/v1/products?q='+E(val)+(o.inn?'&brand='+E(o.inn):'');if(lim)path+='&limit='+lim;if(o.page>1)path+='&offset='+(o.page-1)*size}
  x.req('GET '+BF+path);let j,r,fb=null;
  for(let n=1;;n++){
    try{r=await get(BF+path,x,{type:'res',headers:{accept:'application/json'},timeout:15000})}catch(e){if(e instanceof Int)throw e;return x.err('The Brand Facts registry could not be reached.')}
    let tx='';try{tx=await r.text()}catch(e){}try{j=JSON.parse(tx)}catch(e){j=null}
    if(!r.ok){const er=(j&&j.error)||{};
      /* No record with that exact name: search the registry for the words, open the closest brand, and keep the other words as a filter. */
      if(r.status===404&&mode==='lookup'&&!fb&&!o.product&&path.startsWith('/v1/facts?brand=')&&!((j&&Array.isArray(j.suggestions)&&j.suggestions.length)||(Array.isArray(er.suggestions)&&er.suggestions.length))){
        let sj=null;x.req('GET '+BF+'/v1/search?q='+E(val));try{const sr=await get(BF+'/v1/search?q='+E(val),x,{type:'res',headers:{accept:'application/json'},timeout:15000});if(sr.ok)sj=JSON.parse(await sr.text())}catch(e){if(e instanceof Int)throw e}
        const rs=(sj&&Array.isArray(sj.results)?sj.results:[]).filter(t=>t&&t.type!=='product'&&(t.domain||t.record)),lv=val.toLowerCase(),hit=rs.find(t=>t.name&&lv.includes(String(t.name).toLowerCase()))||rs.find(t=>t.match==='name')||rs[0];
        if(hit){const nw=String(hit.name||'').toLowerCase().split(/[^a-z0-9]+/);fb={kw:lv.split(/[^a-z0-9]+/).filter(w=>w.length>2&&!nw.includes(w))};path='/v1/facts?domain='+E(String(hit.domain||hit.record).toLowerCase());x.req('GET '+BF+path);n=0;continue}}
      x.err(r.status+(er.code?' '+er.code:'')+(er.message?': '+er.message:typeof er==='string'?': '+er:''));
      if(r.status===429)x.print('Lookups with no key are limited to 10 a minute. Try again in a minute.');
      const sg=Array.isArray(er.suggestions)?er.suggestions.slice(0,6):[];if(sg.length){x.print('Closest records:');x.btns(sg.map(s=>{const nm=typeof s==='string'?s:(s.name||s.domain||s.record||''),key=typeof s==='string'?s:(s.domain||s.record||s.name||'');return [cut(nm,40),'brandfacts '+bfq(key)]}).filter(b=>b[0]))}
      return 1}
    if(!j||typeof j!=='object')return x.err('The Brand Facts registry sent an answer this page cannot read.');
    const wait=j.status==='adding'||(j.products&&j.products.status==='reading');if(!wait||n>=6)break;
    if(x.tty&&n===1)x.mute(j.status==='adding'?'adding this record ...':'reading the store catalog ...');await x.sleep(2500)}
  if(o.json){x.print(JSON.stringify(j,null,2).slice(0,MAXTEXT));return 0}
  const S2=v=>v==null?'':String(v);
  if(mode==='lookup'||mode==='products'){
    if(j.status==='adding'){x.print(S2(j.summary)||'The record is being added. Run the command again in a few seconds.');return 0}
    if(mode==='products'){const p=j.products||{},items=Array.isArray(p.items)?p.items:[];x.head('# '+S2(j.name)+'  '+S2(j.domain||j.record));
      if(p.status==='reading'){x.print('The store catalog is being read. Run the command again in a few seconds.');return 0}
      if(!items.length){x.print('No product matches.');if(j.page)x.link(S2(j.page),S2(j.page));return 0}
      x.print([S2(p.product_count??items.length)+' products',S2(p.currency),'read '+S2(p.read_on||j.read_on),S2(p.store_url)].filter(Boolean).join(', '));x.print('');
      for(const it of items.slice(0,20)){x.print('  '+[cut(S2(it.title),140),bfprice(Object.assign({currency:p.currency},it)),S2(it.type),it.available===false?'sold out':''].filter(Boolean).join('  '));if(it.source)x.print('    '+cut(S2(it.source),300),'m')}
      if(items.length>20)x.mute('first 20 of '+S2(p.product_count??items.length)+'. Find more: brandfacts products keyword <words> --in '+S2(j.domain||j.name));
      if(j.page){x.print('');x.link(S2(j.page),S2(j.page))}}
    else{x.head('# '+S2(j.name)+'  '+S2(j.record||j.domain));x.print(S2(j.fact_count??(j.facts||[]).length)+' facts, read '+S2(j.read_on)+(j.parent&&j.parent.name?', product of '+S2(j.parent.name):''));
      if(j.summary){x.print('');x.print(S2(j.summary))}
      let F=Array.isArray(j.facts)?j.facts:[];
      if(fb){const m=fb.kw.length?F.filter(f=>{const t=(S2(f.section)+' '+S2(f.label)+' '+S2(f.statement)).toLowerCase();return fb.kw.some(k=>t.includes(k))}):[];x.print('');
        x.mute(m.length?'Closest record to "'+cut(val,40)+'". '+m.length+' of its facts mention '+fb.kw.join(', ')+':':'Closest record to "'+cut(val,40)+'".');if(m.length)F=m}
      const secs=[],by={};for(const f of F){const s=S2(f.section)||'Facts';if(!by[s]){by[s]=[];secs.push(s)}by[s].push(f)}
      for(const s of secs){x.print('');x.head('## '+s);for(const f of by[s]){x.print('  '+(f.label?S2(f.label)+': ':'')+S2(f.statement));if(f.source)x.print('    source: '+cut(S2(f.source),300),'m')}}
      if(j.page){x.print('');x.link(S2(j.page),S2(j.page))}}
    x.src('The Brand Facts registry (thebrandfacts.ai)');return 0}
  const res=Array.isArray(j.results)?j.results:[],off=parseInt(j.offset)||0,total=j.total??j.matches??res.length;
  if(!res.length){x.print(o.page>1||off>0?'No more results.':mode==='search'?'No record matches.':'No product matches.');return 1}
  if(mode==='search'){res.forEach((it,i)=>{if(i)x.print('');const nm=S2(it.name||it.domain||it.record),isP=it.type==='product',key=S2(it.domain||it.record||it.name);
      const d=el('div','o'),b=el('button','b',cut(nm,60));b.type='button';b.dataset.run=isP?'brandfacts "'+nm.replace(/(["\\$`])/g,'\\$1')+'" --product':'brandfacts '+bfq(key);d.append(b,el('span','m','  '+S2(it.domain||it.record)));x.node(d,nm+'  '+S2(it.domain||it.record));
      if(it.summary)x.print(S2(it.summary));if(it.page)x.link(S2(it.page),S2(it.page))})}
  else{x.print(S2(total)+' matches for "'+S2(j.query??val)+'"');x.print('');for(const it of res){x.print('  '+[cut(S2(it.title),140),S2(it.brand),bfprice(it),S2(it.type),it.available===false?'sold out':''].filter(Boolean).join('  '));if(it.source)x.print('    '+cut(S2(it.source),300),'m')}}
  x.print('');x.print('Showing '+(off+1)+' to '+(off+res.length)+' of '+S2(total)+'.');
  if(j.next_offset!=null)x.btns([['more','brandfacts '+(mode==='search'?'search ':'products keyword ')+bfq(val)+(o.inn?' --in '+bfq(o.inn):'')+(lim?' --limit '+lim:'')+' --page '+(o.page+1)]]);
  x.src('The Brand Facts registry (thebrandfacts.ai)');return 0},{u:'brandfacts <brand or domain>'});
C('acechat theacechat',GN,'Ace, the AI companion at theacechat.com.',(a,x)=>CM.brandfacts.fn(['theacechat.com',...a],x),{u:'acechat',hidden:true});

/* The js prompt can hold packages handed to it; the Node box is where npm installs them. */
S.pkgs={};
let LOCK=null;const pkgLock=()=>LOCK||(LOCK=URL.createObjectURL(new Blob(['for(const k of["fetch","XMLHttpRequest","WebSocket","EventSource","importScripts","indexedDB","caches","BroadcastChannel","Worker"])try{Object.defineProperty(self,k,{value:undefined,writable:false,configurable:false})}catch(e){}try{Object.defineProperty(self,"navigator",{value:Object.freeze({userAgent:"thecli",language:"en",platform:"web",hardwareConcurrency:1,onLine:false}),writable:false,configurable:false})}catch(e){}'],{type:'text/javascript'})));
C('npm',GN,'Install and run packages in the Node box.',async(a,x)=>{
  /* npm brandfacts, npm exec brandfacts and npm x brandfacts run the built-in package, as npx does. */
  {const b=/^(exec|x)$/.test(a[0]||'')?a.slice(1).filter(t=>t!=='--'):a;if(b.length&&PKGS[b[0]])return x.run(['npx',...b])}
  if(!a.length)return x.print('npm in the Node box: npm install <name>, npm ls, npm run <script>. Then: npx <name> or node -e "require(\'<name>\')"');const st=await boxRun(x,{op:'run',argv:['npm',...a]},true);x.src('npm registry, run by almostnode in a sandboxed frame');return st},{u:'npm install <name>'});
