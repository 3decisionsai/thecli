
/* ---------- secrets stay in the tab ---------- */
/* mask() hides anything that looks like a key or token before it is drawn on screen, saved or shared. */
function mask(t){return String(t)
  .replace(/((?:bearer|basic|token)\s+)([^\s'"]{6,})/gi,(m,a,b)=>a+b.slice(0,4)+'…')
  .replace(/((?:authorization|x-api-key|api-key|x-goog-api-key|x-auth-token|x-auth-key|cookie)\s*[:=]\s*)(?!bearer\b|basic\b|token\b)([^\s'"]{6,})/gi,(m,a,b)=>a+b.slice(0,4)+'…')
  .replace(/([?&](?:key|api_key|apikey|token|access_token|secret|password)=)([^&\s'"]{4,})/gi,(m,a,b)=>a+b.slice(0,2)+'…')
  .replace(/(\s-u\s+[^\s:]+:)(\S+)/g,'$1…')
  .replace(/\b((?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|xox[a-z]|AIza|cfut|cfat|re|whsec|hf|glpat|rip)[-_][-_A-Za-z0-9]{2}|AIza[-_A-Za-z0-9]{2})[-_A-Za-z0-9]{10,}/g,'$1…')
  .replace(/\beyJ[\w-]{8,}\.[\w-]+\.[\w-]*/g,'eyJ…')}

/* ---------- DNS over HTTPS ---------- */
const DOH=[['Cloudflare DNS','https://cloudflare-dns.com/dns-query'],['Google Public DNS','https://dns.google/resolve'],['DNS.SB','https://doh.dns.sb/dns-query']];
const RR={1:'A',2:'NS',5:'CNAME',6:'SOA',12:'PTR',15:'MX',16:'TXT',28:'AAAA',33:'SRV',43:'DS',48:'DNSKEY',64:'SVCB',65:'HTTPS',257:'CAA'};
const RCODE=['NOERROR','FORMERR','SERVFAIL','NXDOMAIN','NOTIMP','REFUSED'];
const isIP4=s=>/^(\d{1,3}\.){3}\d{1,3}$/.test(s)&&s.split('.').every(n=>+n<256),isIP6=s=>/^[0-9a-f:]+$/i.test(s)&&s.includes(':')&&s.length>2;
function dom(s){s=String(s||'').trim().toLowerCase().replace(/^[a-z]+:\/\//,'').replace(/[/?#:].*$/,'').replace(/\.$/,'');return /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(s)?s:null}
const arpa=ip=>ip.split('.').reverse().join('.')+'.in-addr.arpa';
const untxt=d=>String(d).replace(/^"|"$/g,'').replace(/"\s+"/g,'');
async function dohq(name,type,x,i){const j=await get(DOH[i][1]+'?name='+encodeURIComponent(name)+'&type='+encodeURIComponent(type),x,{headers:{accept:'application/dns-json'},timeout:6000});
  return {status:j.Status,ans:(j.Answer||[]).map(a=>({name:a.name,type:RR[a.type]||String(a.type),ttl:a.TTL,data:a.type===16?untxt(a.data):String(a.data)})),auth:j.Authority||[],src:DOH[i][0]}}
async function dns(name,type,x){try{return await dohq(name,type,x,0)}catch(e){if(e instanceof Int)throw e;return dohq(name,type,x,1)}}
const of=(r,t)=>r.ans.filter(a=>a.type===t).map(a=>a.data);
function dnsArgs(a,x){const {f,r}=opts(a,'t type');let type=(f.t||f.type||'').toUpperCase(),name=null,rev=!!f.x;
  for(const t of r){if(/^(A|AAAA|MX|NS|TXT|CNAME|SOA|PTR|SRV|CAA|ANY|HTTPS|DS|DNSKEY)$/i.test(t)&&!type&&r.length>1)type=t.toUpperCase();else if(!t.startsWith('@')&&!t.startsWith('+'))name=name||t}
  if(name&&isIP4(name)){name=arpa(name);type='PTR';rev=true}else if(name){const d=dom(name);if(!d){x.err(x.name+': "'+cut(name,40)+'" is not a domain name. Example: '+x.name+' example.com');return null}name=d}
  if(!name){usage(x);return null}return {name,type:type||'A',short:r.includes('+short'),typed:!!type}}
C('dig',G5,'DNS records for a name.',async(a,x)=>{const q=dnsArgs(a,x);if(!q)return 1;const t=performance.now(),r=await dns(q.name,q.type,x),ms=Math.round(performance.now()-t);
  if(q.short){x.print(r.ans.map(v=>v.data).join('\n'));return r.ans.length?0:1}
  x.req('; dig '+q.name+' '+q.type);x.print(';; status: '+(RCODE[r.status]||r.status)+', answers: '+r.ans.length);
  if(r.ans.length)x.print(table(r.ans.map(v=>[v.name.replace(/\.?$/,'.'),v.ttl,'IN',v.type,v.data])));
  else for(const v of r.auth.slice(0,2))x.print(';; authority: '+v.name+' '+(RR[v.type]||v.type)+' '+v.data);
  x.print(';; query time: '+ms+' ms');x.src(r.src);return r.ans.length?0:1},{u:'dig <name> [type] [+short]'});
C('nslookup',G5,'Look up a name.',async(a,x)=>{const q=dnsArgs(a,x);if(!q)return 1;const types=q.typed||q.type==='PTR'?[q.type]:['A','AAAA'];let n=0,src='';
  for(const t of types){const r=await dns(q.name,t,x);src=r.src;if(r.status===3)return x.err("** server can't find "+q.name+': NXDOMAIN');for(const v of r.ans){n++;if(v.type==='A'||v.type==='AAAA'){x.print('Name:    '+v.name.replace(/\.$/,''));x.print('Address: '+v.data)}else x.print(v.name.replace(/\.$/,'')+'\t'+v.type.toLowerCase()+' = '+v.data)}}
  if(!n)x.print('No answer for '+q.name);x.src(src);return n?0:1},{u:'nslookup <name> [type]'});
C('host',G5,'Addresses and mail servers for a name.',async(a,x)=>{const q=dnsArgs(a,x);if(!q)return 1;const types=q.typed||q.type==='PTR'?[q.type]:['A','AAAA','MX'];let n=0,src='';
  const rs=await Promise.all(types.map(t=>dns(q.name,t,x)));
  for(const r of rs){src=r.src;if(r.status===3)return x.err('Host '+q.name+' not found: NXDOMAIN');for(const v of r.ans){n++;const nm=v.name.replace(/\.$/,'');x.print(v.type==='A'?nm+' has address '+v.data:v.type==='AAAA'?nm+' has IPv6 address '+v.data:v.type==='MX'?nm+' mail is handled by '+v.data:v.type==='PTR'?nm+' domain name pointer '+v.data:v.type==='CNAME'?nm+' is an alias for '+v.data:nm+' '+v.type+' '+v.data)}}
  if(!n)x.print(q.name+' has no '+types.join('/')+' record');x.src(src);return n?0:1},{u:'host <name>'});

/* ---------- registry data (RDAP) ---------- */
const vname=e=>{const v=(e&&e.vcardArray&&e.vcardArray[1])||[];return ((v.find(p=>p[0]==='fn')||[])[3])||((v.find(p=>p[0]==='org')||[])[3])||(e&&e.handle)||''};
async function rdapDomain(d,x){const j=await get('https://rdap.org/domain/'+encodeURIComponent(d),x,{timeout:10000});const ev=k=>((j.events||[]).find(e=>e.eventAction===k)||{}).eventDate;
  return {name:String(j.ldhName||d).toLowerCase(),registrar:vname((j.entities||[]).find(e=>(e.roles||[]).includes('registrar'))),created:ev('registration'),expires:ev('expiration'),updated:ev('last changed'),status:j.status||[],ns:(j.nameservers||[]).map(n=>String(n.ldhName||'').toLowerCase()).filter(Boolean)}}
async function rdapIP(ip,x){const j=await get('https://rdap.org/ip/'+encodeURIComponent(ip),x,{timeout:10000});const names=[];(function w(es){for(const e of es||[]){const n=vname(e);if(n&&!names.includes(n))names.push(n);w(e.entities)}})(j.entities);
  const cidr=(j.cidr0_cidrs||[]).map(c=>(c.v4prefix||c.v6prefix)+'/'+c.length).join(', ');
  return {name:j.name||'',handle:j.handle||'',range:(j.startAddress||'')+' - '+(j.endAddress||''),cidr,country:j.country||'',type:j.type||'',owners:names.slice(0,4),registry:((j.port43||'').match(/(arin|ripe|apnic|lacnic|afrinic)/i)||[''])[0].toUpperCase()}}
function showIP(r,x){x.kv('network',r.name||r.handle);if(r.owners.length)x.kv('owner',r.owners.join(', '));x.kv('range',r.range);if(r.cidr)x.kv('block',r.cidr);if(r.country)x.kv('country',r.country);if(r.type)x.kv('type',r.type.toLowerCase());if(r.registry)x.kv('registry',r.registry)}
C('whois',G5,'Registration data for a domain or address.',async(a,x)=>{const t=opts(a).r[0];if(!t)return usage(x);
  if(isIP4(t)||isIP6(t)){showIP(await rdapIP(t,x),x);x.src('public registry data (RDAP) through rdap.org');return}
  const d=dom(t);if(!d)return x.err('whois: "'+cut(t,40)+'" is not a domain name');const r=await rdapDomain(d.split('.').slice(-2).join('.')===d?d:d,x);
  x.kv('domain',r.name);if(r.registrar)x.kv('registrar',r.registrar);if(r.created)x.kv('registered',fmtDate(r.created)+' ('+rel(r.created)+')');if(r.expires)x.kv('expires',fmtDate(r.expires)+' ('+rel(r.expires)+')');if(r.updated)x.kv('updated',fmtDate(r.updated));
  if(r.status.length)x.kv('status',r.status.join(', '));r.ns.forEach((n,i)=>x.kv(i?'':'name servers',n));x.src('public registry data (RDAP) through rdap.org')},{u:'whois <domain or address>'});
C('ip',G5,'Owner, range and country of an address.',async(a,x)=>{const t=a[0];if(!t)return usage(x);if(!isIP4(t)&&!isIP6(t))return x.err('ip: give an IPv4 or IPv6 address. Example: ip 1.1.1.1');x.head(t);showIP(await rdapIP(t,x),x);x.src('public registry data (RDAP) through rdap.org')},{u:'ip <address>'});

/* ---------- curl, ping, http ---------- */
/* The relay is this site's one small Worker. It passes a request on and returns the answer. It stores and logs nothing. */
async function relay(req,x){let r;try{r=await get('/relay',x,{type:'res',method:'POST',headers:HOSTED?{'content-type':'application/json','x-thecli-mode':'hosted'}:{'content-type':'application/json'},body:JSON.stringify(req),timeout:20000})}catch(e){if(e instanceof Int)throw e;throw new Error('the relay did not answer.')}
  if(r.status===429)throw new Error('too many requests from this connection. Wait one minute.');
  const st=r.headers.get('x-relay-status');if(!st){let m='';try{m=(await r.json()).error}catch(e){}throw new Error(m||'the relay is available on thecli.ai.')}
  let h={};try{h=JSON.parse(decodeURIComponent(r.headers.get('x-relay-headers')||'%7B%7D'))}catch(e){}
  return {status:+st,headers:h,body:req.method==='HEAD'?'':await r.text(),via:'relay'}}
/* getj: a keyless public source, asked from the browser first and through the relay when the browser is turned away. */
async function getj(url,x,o){try{return await get(url,x,o)}catch(e){if(e instanceof Int||e.status===404||e.status===400||e.status===422)throw e;let r;try{r=await relay({url,method:'GET',headers:(o&&o.headers)||{}},x)}catch(e2){if(e2 instanceof Int)throw e2;throw e}
  if(r.status>=400){const er=new Error(r.status===404?'no result found.':'the source is busy. Try again in a minute.');er.status=r.status;throw er}try{return JSON.parse(r.body)}catch(e3){throw e}}}
const textual=ct=>!ct||/text|json|xml|javascript|html|csv|yaml|form|svg|event-stream/i.test(ct);
async function httpReq(q,x){
  const direct=async()=>{const r=await get(q.url,x,{type:'res',method:q.method,headers:q.headers,body:q.body,timeout:20000});const h={};r.headers.forEach((v,k)=>h[k]=v);
    return {status:r.status,headers:h,body:q.method==='HEAD'?'':textual(h['content-type'])?await r.text():'[binary data, '+(h['content-length']||'unknown')+' bytes, '+h['content-type']+']',via:'direct'}};
  if(q.mode==='direct')return direct();if(q.mode==='relay')return relay(q,x);
  if(!q.secret){try{return await relay(q,x)}catch(e){if(e instanceof Int)throw e;return direct()}}
  try{return await direct()}catch(e){if(e instanceof Int)throw e;return relay(q,x)}}
const VIA={direct:'sent straight from your browser',relay:'sent through the thecli.ai relay: encrypted in transit, nothing stored'};
C('curl',G5,'Request an https address. Headers and API keys work.',async(a,x)=>{
  const q={method:'',headers:{},body:undefined,mode:'',url:''};let head=false,inc=false,verb=false,follow=false;
  for(let i=0;i<a.length;i++){const t=a[i],nx=()=>a[++i]??'';
    if(t==='-I'||t==='--head')head=true;else if(t==='-i'||t==='--include')inc=true;else if(t==='-v'||t==='--verbose')verb=true;else if(t==='-L'||t==='--location')follow=true;
    else if(t==='-X'||t==='--request')q.method=nx().toUpperCase();
    else if(t==='-H'||t==='--header'){const h=nx(),k=h.indexOf(':');if(k>0)q.headers[h.slice(0,k).trim().toLowerCase()]=h.slice(k+1).trim()}
    else if(t==='-d'||t==='--data'||t==='--data-raw'||t==='--data-binary'){q.body=(q.body?q.body+'&':'')+nx();if(!q.headers['content-type'])q.headers['content-type']='application/x-www-form-urlencoded'}
    else if(t==='--json'){q.body=nx();q.headers['content-type']='application/json';q.headers.accept=q.headers.accept||'application/json'}
    else if(t==='-u'||t==='--user')q.headers.authorization='Basic '+b64e(nx());
    else if(t==='-A'||t==='--user-agent')q.headers['user-agent']=nx();else if(t==='-m'||t==='--max-time'||t==='--connect-timeout'||t==='--retry')nx();else if(t==='--direct')q.mode='direct';else if(t==='--relay')q.mode='relay';
    else if(t==='-o'||t==='--output'||t==='-O'||t==='--remote-name'||t==='-T'||t==='--upload-file'||t==='-F'||t==='--form'){return x.err('curl here prints to the screen. To save a file, type linux and use wget there.')}
    else if(/^-[sSkfgLIiv]{2,}$/.test(t)||/^-[sSkfg]$/.test(t)){if(/I/.test(t))head=true;if(/i/.test(t))inc=true;if(/v/.test(t))verb=true;if(/L/.test(t))follow=true}
    else if(t==='--silent'||t==='--show-error'||t==='--insecure'||t==='--compressed'||t==='--fail'||t==='--url'||t==='--globoff'){}
    else if(t.startsWith('-'))return x.err('curl: option '+t+' is outside this curl. Options: -A -H -I -i -v -L -X -d --json -u --direct --relay');
    else q.url=q.url||t}
  if(!q.url)return usage(x);if(!/^[a-z]+:\/\//i.test(q.url))q.url='https://'+q.url;
  let u;try{u=new URL(q.url)}catch(e){return x.err('curl: "'+cut(q.url,60)+'" is not an address')}
  if(u.protocol!=='https:')return x.err('curl: this curl speaks https. Example: curl https://example.com');
  q.method=q.method||(head?'HEAD':q.body!=null?'POST':'GET');
  /* A browser sends its own User-Agent, so a request that sets one goes through the relay. */
  if(q.headers['user-agent']&&!q.mode)q.mode='relay';
  if(!['GET','HEAD','POST'].includes(q.method))return x.err('curl: this terminal sends GET, HEAD and POST.');
  q.url=u.href;q.secret=mask(a.join(' '))!==a.join(' ')||!!q.headers.authorization||!!q.headers.cookie;q.wantHeaders=head||inc||verb;
  let r,hops=0;
  for(;;){x.req(q.method+' '+mask(q.url));if(verb)for(const k of Object.keys(q.headers))x.mute('> '+k+': '+mask(k+': '+q.headers[k]).slice(k.length+2));
    r=await httpReq(q,x);const loc=r.headers.location;
    if(follow&&r.status>=300&&r.status<400&&loc&&hops++<5){let n;try{n=new URL(loc,q.url)}catch(e){break}if(n.protocol!=='https:')break;if(n.host!==u.host){delete q.headers.authorization;delete q.headers.cookie}q.url=n.href;if(r.status===303){q.method='GET';q.body=undefined}continue}
    break}
  if(head||inc||verb){x.print('HTTP '+r.status);for(const k of Object.keys(r.headers).sort())x.print(k+': '+cut(r.headers[k],300));if(r.body)x.print('')}
  if(r.body){const b=r.body;x.print(b.length>MAXTEXT?b.slice(0,MAXTEXT):b);if(b.length>MAXTEXT)x.mute('shown: the first 60,000 characters')}
  else if(!head&&!inc&&!verb)x.mute('HTTP '+r.status+', empty body');
  x.mute(VIA[r.via]);return r.status>=400?22:0},{u:'curl [-I] [-A "user agent"] [-H "name: value"] [-d data] <https address>'});
C('ping',G5,'Time web requests to a host.',async(a,x)=>{const {f,r}=opts(a,'c');const d=dom(r[0])||(isIP4(r[0]||'')?r[0]:null);if(!d)return r[0]?x.err('ping: "'+cut(r[0],40)+'" is not a host name'):usage(x);
  const n=clamp(+(f.c||4)||4,1,10),u='https://'+d+'/',ts=[];/* An isolated page (the 64-bit Linux) may not send the plain request used elsewhere, so there each one goes through the relay. */
  const iso=W.crossOriginIsolated===true;x.print('Web requests to '+u+(iso?' timed through the thecli relay.':' timed from your browser.'));
  for(let i=1;i<=n;i++){const t=performance.now();try{if(iso)await relay({url:u,method:'HEAD'},x);else await get(u,x,{type:'res',mode:'no-cors',timeout:5000});const ms=performance.now()-t;ts.push(ms);x.print('reply from '+d+': seq='+i+' time='+ms.toFixed(1)+' ms')}catch(e){if(e instanceof Int)throw e;x.print('seq='+i+(iso&&e&&e.message?' '+e.message:' no reply within 5 seconds'))}
    if(i<n)await x.sleep(700)}
  x.print('');x.print('--- '+d+' ---');x.print(n+' sent, '+ts.length+' answered, '+Math.round((n-ts.length)/n*100)+'% lost');
  if(ts.length)x.print('min/avg/max = '+Math.min(...ts).toFixed(1)+'/'+(ts.reduce((p,c)=>p+c,0)/ts.length).toFixed(1)+'/'+Math.max(...ts).toFixed(1)+' ms');
  return ts.length?0:1},{u:'ping [-c count] <host>'});
C('traceroute tracert',G5,'What traceroute does.',(a,x)=>x.print('In a real terminal, traceroute lists each router between your computer and a host, with the time to reach each one.'));
C('ssh',G5,'What ssh does.',(a,x)=>x.print('In a real terminal, ssh opens an encrypted shell on a remote computer.'));
C('telnet nc netcat scp sftp ftp',G5,'What this tool does.',(a,x)=>x.print('In a real terminal, '+x.name+' opens a raw network connection to another computer.'),{hidden:true});
const tbar=(v,max,w)=>{const n=clamp(Math.round(v/max*w),v>0?1:0,w);return '█'.repeat(n)+'░'.repeat(w-n)};
C('http','your connection','Timing breakdown for one request.',async(a,x)=>{if((W.crossOriginIsolated===true))return x.err(x.name+': this runs on the standard page, '+SITE);let t=a[0];if(!t)return usage(x);if(!/^[a-z]+:\/\//i.test(t))t='https://'+t;let u;try{u=new URL(t)}catch(e){return x.err('http: "'+cut(t,60)+'" is not an address')}
  if(u.protocol!=='https:')return x.err('http: this command times https addresses.');
  x.req('GET '+mask(u.href));try{performance.clearResourceTimings()}catch(e){}
  const t0=performance.now();let status='';await get(u.href,x,{type:'res',mode:'no-cors',timeout:15000});
  const total=performance.now()-t0;try{status=(await relay({url:u.href,method:'HEAD',headers:{}},x)).status}catch(e){if(e instanceof Int)throw e}await x.sleep(60);const e=performance.getEntriesByType('resource').filter(p=>p.name===u.href).pop();
  const w=Math.min(24,cols()-26),row=(k,v)=>x.print(pad(k,12)+lpad(v.toFixed(1),8)+' ms  '+tbar(v,total,w));
  if(e&&e.requestStart>0){const tls=e.secureConnectionStart>0?e.connectEnd-e.secureConnectionStart:0;
    row('DNS',e.domainLookupEnd-e.domainLookupStart);row('connect',e.connectEnd-e.connectStart-tls);row('TLS',tls);row('first byte',e.responseStart-e.requestStart);row('download',e.responseEnd-e.responseStart);row('total',e.duration);
    if(e.nextHopProtocol)x.kv('protocol',e.nextHopProtocol,12);if(e.transferSize)x.kv('size',num(e.transferSize)+' bytes',12)}
  else{row('total',total);}
  if(status)x.kv('status',String(status),12)},{u:'http <https address>'});

/* ---------- your connection ---------- */
const GC='your connection';
C('myip',GC,'Your address, country and connection details.',async(a,x)=>{let t;try{t=await get('/cdn-cgi/trace',x,{type:'text',timeout:6000})}catch(e){if(e instanceof Int)throw e;return x.err('myip: the edge trace is available on thecli.ai.')}
  const m={};t.split('\n').forEach(l=>{const i=l.indexOf('=');if(i>0)m[l.slice(0,i)]=l.slice(i+1)});if(!m.ip)return x.err('myip: the edge trace is available on thecli.ai.');
  x.kv('address',m.ip);let c=m.loc||'';try{c=new Intl.DisplayNames(['en'],{type:'region'}).of(m.loc)+' ('+m.loc+')'}catch(e){}
  x.kv('country',c);x.kv('data center',m.colo||'');x.kv('HTTP',m.http||'');x.kv('TLS',m.tls||'');if(m.warp&&m.warp!=='off')x.kv('WARP',m.warp);x.src('this site\'s edge trace (/cdn-cgi/trace)')});
C('speedtest',GC,'Latency, jitter, download and upload speed.',async(a,x)=>{const B='https://speed.cloudflare.com',L=live(x),w=Math.min(26,cols()-24);
  const s={lat:null,jit:null,down:null,up:null,ph:'latency'},lg=v=>v==null?0:clamp(Math.log10(v+1)/3,0,1);
  const draw=()=>L.set([pad('latency',10)+(s.lat==null?'...':s.lat.toFixed(1)+' ms'),pad('jitter',10)+(s.jit==null?'...':s.jit.toFixed(1)+' ms'),
    pad('download',10)+tbar(lg(s.down),1,w)+' '+(s.down==null?(s.ph==='download'?'...':''):s.down.toFixed(1)+' Mbps'),pad('upload',10)+tbar(lg(s.up),1,w)+' '+(s.up==null?(s.ph==='upload'?'...':''):s.up.toFixed(1)+' Mbps'),s.ph==='done'?'':'measuring '+s.ph+' ...'].join('\n'));
  draw();const ts=[];
  for(let i=0;i<8;i++){const t=performance.now();await get(B+'/__down?bytes=0&r='+i,x,{type:'text',timeout:5000});ts.push(performance.now()-t);if(i){const v=ts.slice(1).sort((p,q)=>p-q);s.lat=v[Math.floor(v.length/2)];draw()}}
  const v=ts.slice(1);s.jit=v.slice(1).reduce((p,c,i)=>p+Math.abs(c-v[i]),0)/(v.length-1);s.ph='download';draw();
  let t0=performance.now(),bytes=0,best=0;
  for(const size of [2e5,2e6,1e7,2.5e7]){if(performance.now()-t0>5000)break;const r=await get(B+'/__down?bytes='+size,x,{type:'res',timeout:15000});const rd=r.body.getReader(),ts=performance.now();let b=0;
    for(;;){const c=await rd.read();if(c.done)break;b+=c.value.length;bytes+=c.value.length;const el=(performance.now()-ts)/1000;if(el>.15){s.down=Math.max(best,b*8/el/1e6);draw()}if(performance.now()-t0>7000){try{rd.cancel()}catch(e){}break}}
    const el=(performance.now()-ts)/1000;if(el>.05)best=Math.max(best,b*8/el/1e6);s.down=best;draw()}
  s.ph='upload';draw();t0=performance.now();best=0;const chunk=new Uint8Array(65536);crypto.getRandomValues(chunk);
  for(const size of [1e5,5e5,2e6,6e6]){if(performance.now()-t0>4500)break;const buf=new Uint8Array(size);for(let o=0;o<size;o+=65536)buf.set(chunk.subarray(0,Math.min(65536,size-o)),o);
    const ts=performance.now();await get(B+'/__up',x,{type:'res',method:'POST',body:buf,headers:{'content-type':'text/plain'},timeout:15000});const el=(performance.now()-ts-(s.lat||0))/1000;if(el>.02)best=Math.max(best,size*8/el/1e6);s.up=best;draw()}
  s.ph='done';draw();L.stop();x.src('Cloudflare speed test servers (speed.cloudflare.com)')});
C('net',GC,'Connection type and online state, live.',async(a,x)=>{const c=navigator.connection||navigator.mozConnection||navigator.webkitConnection,log=[];
  const L=live(x,{wrap:true,onStop(){W.removeEventListener('online',ev);W.removeEventListener('offline',ev);if(c&&c.removeEventListener)c.removeEventListener('change',ev)}});
  const draw=()=>L.set([pad('state',16)+(navigator.onLine?'online':'offline'),pad('type',16)+(c&&c.type?c.type:c?'reported as '+(c.effectiveType||'unknown')+' class':'not available on this device'),
    pad('estimated speed',16)+(c&&c.downlink!=null?c.downlink+' Mbps down':'not available on this device'),pad('round trip',16)+(c&&c.rtt!=null?c.rtt+' ms':'not available on this device'),pad('data saver',16)+(c&&c.saveData!=null?(c.saveData?'on':'off'):'not available on this device'),'',...log,'watching for changes ...'].join('\n'));
  function ev(e){log.push(new Date().toLocaleTimeString()+'  '+(e.type==='change'?'connection changed':'now '+e.type));if(log.length>8)log.shift();draw()}
  W.addEventListener('online',ev);W.addEventListener('offline',ev);if(c&&c.addEventListener)c.addEventListener('change',ev);draw();await L.done});

/* ---------- any domain ---------- */
const GD='any domain';
const MAILP=[['google.com','Google Workspace'],['googlemail.com','Google Workspace'],['outlook.com','Microsoft 365'],['zoho','Zoho Mail'],['protonmail.ch','Proton Mail'],['icloud.com','iCloud Mail'],['mx.cloudflare.net','Cloudflare Email Routing'],['pphosted.com','Proofpoint'],['mimecast','Mimecast'],['messagingengine.com','Fastmail'],['secureserver.net','GoDaddy'],['amazonaws.com','Amazon SES'],['mailgun.org','Mailgun'],['sendgrid.net','SendGrid'],['yahoodns.net','Yahoo Mail'],['improvmx.com','ImprovMX'],['forwardemail.net','Forward Email'],['migadu.com','Migadu'],['mxroute.com','MXroute'],['barracudanetworks.com','Barracuda'],['yandex','Yandex Mail'],['hostinger','Hostinger Mail'],['titan.email','Titan'],['registrar-servers.com','Namecheap'],['resend.com','Resend']];
const mailProv=mx=>{const h=mx.map(m=>m.split(' ').pop().toLowerCase().replace(/\.$/,''));for(const [k,n] of MAILP)if(h.some(s=>s.includes(k)))return n;return h.length?h[0].split('.').slice(-2).join('.'):''};
const needDom=(a,x)=>{const t=opts(a).r[0];if(!t){usage(x);return null}const d=dom(t);if(!d)x.err(x.name+': "'+cut(t,40)+'" is not a domain name. Example: '+x.name+' example.com');return d};
C('scan',GD,'One report: DNS, registration, name servers, mail.',async(a,x)=>{const d=needDom(a,x);if(!d)return 1;x.head(d);x.mute('reading records ...');
  const types=['A','AAAA','MX','NS','TXT'],[rs,reg]=await Promise.all([Promise.all(types.map(t=>dns(d,t,x).catch(e=>{if(e instanceof Int)throw e;return null}))),rdapDomain(d,x).catch(e=>{if(e instanceof Int)throw e;return null})]);
  if(x.tty)x.blk.lastChild.remove();x.buf.pop();
  if(rs.every(r=>!r))return x.err('scan: '+NOANS);if(rs[0]&&rs[0].status===3){x.print('This name has no DNS records (NXDOMAIN).');}
  types.forEach((t,i)=>{const v=rs[i]?of(rs[i],t):[];if(!v.length)return x.kv(t,'none',6);v.slice(0,8).forEach((s,k)=>x.kv(k?'':t,cut(s,400),6));if(v.length>8)x.kv('','and '+(v.length-8)+' more',6)});
  x.print('');const mx=rs[2]?of(rs[2],'MX'):[];x.kv('mail provider',mx.length?mailProv(mx):'none (no MX record)',15);
  if(reg){if(reg.registrar)x.kv('registrar',reg.registrar,15);if(reg.created)x.kv('registered',fmtDate(reg.created)+' ('+rel(reg.created)+')',15);if(reg.expires)x.kv('expires',fmtDate(reg.expires)+' ('+rel(reg.expires)+')',15);if(reg.ns.length)x.kv('name servers',reg.ns.join(', '),15)}
  else x.kv('registration','no public registry record for this name',15);
  x.src((rs.find(r=>r)||{}).src+'; public registry data (RDAP) through rdap.org')},{u:'scan <domain>'});
C('mail',GD,'Read SPF and DMARC in plain words.',async(a,x)=>{const d=needDom(a,x);if(!d)return 1;const [t,m,mx]=await Promise.all([dns(d,'TXT',x),dns('_dmarc.'+d,'TXT',x),dns(d,'MX',x)]);const ok=[],bad=[];
  x.head('SPF for '+d);const spf=of(t,'TXT').filter(s=>/^v=spf1/i.test(s));
  if(!spf.length){x.print('none');bad.push('SPF record is missing. Receivers cannot check which servers may send for this domain.')}else{if(spf.length>1)bad.push('Two or more SPF records exist. Receivers treat that as an error.');x.mute(cut(spf[0],400));
    for(const p of spf[0].split(/\s+/).slice(1)){const q=/^[+?~-]/.test(p)?p[0]:'+',b=p.replace(/^[+?~-]/,''),[k,v]=b.split(/[:=](.*)/s);const W1={'+':'allowed','-':'rejected','~':'accepted and marked as suspicious','?':'treated as neutral'}[q];let s;
      if(k==='include')s='senders approved by '+v+' are '+W1;else if(k==='ip4'||k==='ip6')s='servers at '+v+' are '+W1;else if(k==='a')s='the address of '+(v||'this domain')+' is '+W1;else if(k==='mx')s='the mail servers of '+(v||'this domain')+' are '+W1;
      else if(k==='redirect')s='the rules of '+v+' apply';else if(k==='exists')s='senders are '+W1+' when '+v+' resolves';else if(k==='all')s='every other sender is '+W1;else if(k==='exp')s='explanation text lives at '+v;else if(k==='ptr')s='servers whose reverse name matches are '+W1;else s='(unrecognized rule)';
      if(cols()<64){x.print('  '+p);x.print('      '+s)}else x.print('  '+pad(p,30)+' '+s)}
    const all=/([+?~-]?)all\b/i.exec(spf[0]);if(/redirect=/i.test(spf[0]))ok.push('SPF found and hands off to another domain.');else if(!all)bad.push('SPF has no "all" rule, so other senders get a neutral result.');else if(all[1]==='+'||all[1]==='')bad.push('SPF ends with +all, which allows every sender.');else if(all[1]==='?')bad.push('SPF ends with ?all, which gives receivers no instruction.');else ok.push('SPF found and ends with '+all[0]+'.')}
  x.print('');x.head('DMARC for '+d);const dm=of(m,'TXT').filter(s=>/^v=DMARC1/i.test(s));
  if(!dm.length){x.print('none');bad.push('DMARC record is missing. Receivers decide alone what to do with failed mail.')}else{x.mute(cut(dm[0],400));const tg={};dm[0].split(';').map(s=>s.trim()).filter(Boolean).forEach(s=>{const i=s.indexOf('=');if(i>0)tg[s.slice(0,i).trim().toLowerCase()]=s.slice(i+1).trim()});
    const P={none:'deliver failed mail as usual and only report',quarantine:'send failed mail to spam',reject:'refuse failed mail'};
    for(const k of Object.keys(tg)){const v=tg[k];let s=k==='v'?'DMARC version 1':k==='p'?'policy: '+(P[v]||v):k==='sp'?'policy for subdomains: '+(P[v]||v):k==='pct'?'applies to '+v+'% of mail':k==='rua'?'daily summary reports go to '+v.replace(/mailto:/g,''):k==='ruf'?'failure samples go to '+v.replace(/mailto:/g,''):k==='adkim'?'DKIM alignment: '+(v==='s'?'strict':'relaxed'):k==='aspf'?'SPF alignment: '+(v==='s'?'strict':'relaxed'):k==='fo'?'failure report options: '+v:k==='ri'?'report interval: '+v+' seconds':'';if(cols()<64){x.print('  '+k+'='+cut(v,30));x.print('      '+s)}else x.print('  '+pad(k+'='+cut(v,24),30)+' '+s)}
    if(tg.p==='none')bad.push('DMARC policy is "none": failed mail is still delivered.');else if(P[tg.p])ok.push('DMARC found with policy "'+tg.p+'".');else bad.push('DMARC has no valid policy (p=).');if(!tg.rua)bad.push('DMARC has no report address (rua=).')}
  x.print('');if(!of(mx,'MX').length)x.print('note: this domain has no MX record, so it receives no mail.');
  ok.forEach(s=>x.print('pass: '+s));bad.forEach(s=>x.print('problem: '+s,'h'));x.src(t.src);return bad.length?1:0},{u:'mail <domain>'});
C('propagation',GD,'Ask three DNS services and compare.',async(a,x)=>{const {r}=opts(a);const d=dom(r[0]);if(!d)return r[0]?x.err('propagation: "'+cut(r[0],40)+'" is not a domain name'):usage(x);const type=(r[1]||'A').toUpperCase();
  const rs=await Promise.all(DOH.map((s,i)=>dohq(d,type,x,i).then(v=>of(v,type).sort(),e=>{if(e instanceof Int)throw e;return null})));
  x.head(d+' '+type);const col=rs.map((v,i)=>['resolver '+(i+1),...(v===null?['no answer']:v.length?v.map(s=>cut(s,60)):['no record'])]),w=Math.max(...col.flat().map(s=>s.length))+2;
  if(w*3<=cols()){const n=Math.max(...col.map(c=>c.length));for(let i=0;i<n;i++)x.print(col.map(c=>pad(c[i]||'',w)).join('').trimEnd(),i?'':'m')}
  else col.forEach(c=>{x.mute(c[0]);c.slice(1).forEach(s=>x.print('  '+s))});
  const live=rs.filter(v=>v),same=live.length>1&&live.every(v=>v.join()===live[0].join());x.print('');x.print(live.length<2?'Only one service answered.':same?'match: all answers agree.':'differs: the services give different answers. A recent change may still be spreading.',same?'':'h');
  x.src(DOH.map((s,i)=>(i+1)+' '+s[0]).join(', '));return same?0:1},{u:'propagation <domain> [type]'});
C('watch',GD,'Run a command again on a timer and mark changes.',async(a,x)=>{const n=parseFloat(a[0]);if(!(n>0)||a.length<2)return usage(x);const sec=clamp(n,2,3600),cmd=a.slice(1).join(' ');
  if(/^\s*watch\b/.test(cmd))return x.err('watch: pick a command other than watch.');const L=live(x,{wrap:true});let prev=null,k=0;
  while(!L.stopped){k++;let t;try{t=await x.capture(cmd)}catch(e){if(e instanceof Int)break;t=String(e.message||e)}if(L.stopped)break;const lines=t.split('\n').slice(0,200);let ch=0;
    const body=lines.map((l,i)=>{const c=prev&&prev[i]!==l;if(c)ch++;return (c?'* ':'  ')+l});
    L.set(['every '+sec+'s: '+mask(cmd),'run '+k+' at '+new Date().toLocaleTimeString()+(prev?', '+ch+' changed line'+(ch===1?'':'s')+' (marked *)':''),'',...body].join('\n'));prev=lines;
    try{await x.sleep(sec*1000)}catch(e){break}}
  await L.done},{u:'watch <seconds> <command>'});
