/* ---------- open data: travel, markets, health and science, posts. Every source answers with no key ---------- */
const GTR='travel',GM='markets',GHS='health and science',GX='posts';
/* rj asks through the relay, for sources that answer servers and turn browsers away. */
async function rj(url,x,text){const ask=()=>relay({url,method:'GET',headers:{accept:text?'*/*':'application/json'}},x);let r=await ask();if(r.status===429||r.status>=500){await new Promise(f=>setTimeout(f,1500));r=await ask()}
  if(r.status===404){const e=new Error('no result found.');e.status=404;throw e}if(r.status>=400)throw new Error('the source is busy. Try again in a minute.');
  if(text)return r.body;try{return JSON.parse(r.body)}catch(e){throw new Error('the source sent an answer this command cannot read.')}}
const plain=s=>String(s==null?'':s).replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&rsquo;|&apos;/g,"'").replace(/\s+/g,' ').trim();
const dday=d=>{const t=new Date(d);return isNaN(t)?String(d||''):t.toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})};
const sgn=n=>(n>0?'+':'')+n.toFixed(2);

/* travel */
const AIRL={UA:'UAL',AA:'AAL',DL:'DAL',WN:'SWA',B6:'JBU',AS:'ASA',NK:'NKS',F9:'FFT',HA:'HAL',AC:'ACA',WS:'WJA',BA:'BAW',VS:'VIR',LH:'DLH',AF:'AFR',KL:'KLM',IB:'IBE',LX:'SWR',AY:'FIN',EI:'EIN',SK:'SAS',TP:'TAP',TK:'THY',EK:'UAE',QR:'QTR',EY:'ETD',SQ:'SIA',CX:'CPA',NH:'ANA',JL:'JAL',KE:'KAL',QF:'QFA',NZ:'ANZ',AM:'AMX',LA:'LAN',AV:'AVA',FR:'RYR',U2:'EZY'};
/* flight ASE to NYC [date]: the two airports, the flights on file for the route or the one-stop ways there, the ones flying now, and a link to that day's times. */
function fdate(t){if(!t)return null;let m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t),y,mo,d;if(m){y=+m[1];mo=+m[2];d=+m[3]}else if((m=/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))?$/.exec(t))){mo=+m[1];d=+m[2];const now=new Date();y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):now.getFullYear();if(!m[3]&&new Date(y,mo-1,d)<new Date(now.getFullYear(),now.getMonth(),now.getDate()))y++}else return null;
  const dt=new Date(Date.UTC(y,mo-1,d));return dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?dt:null}
/* city codes that cover several airports: the city, then its airports, the first one placing it on the map */
const METRO={NYC:['New York','JFK','LGA','EWR'],LON:['London','LHR','LGW','STN','LTN','LCY'],PAR:['Paris','CDG','ORY'],TYO:['Tokyo','HND','NRT'],CHI:['Chicago','ORD','MDW'],WAS:['Washington','DCA','IAD','BWI'],MIL:['Milan','MXP','LIN'],ROM:['Rome','FCO','CIA'],BUE:['Buenos Aires','EZE','AEP'],SAO:['Sao Paulo','GRU','CGH'],RIO:['Rio de Janeiro','GIG','SDU'],MOW:['Moscow','SVO','DME','VKO'],SEL:['Seoul','ICN','GMP'],OSA:['Osaka','KIX','ITM'],BJS:['Beijing','PEK','PKX'],STO:['Stockholm','ARN','BMA'],YTO:['Toronto','YYZ','YTZ'],YMQ:['Montreal','YUL']};
/* airlines that carry freight only: left out of a list of flights to take */
const FREIGHT=/^(UPS|FDX|GTI|ABX|ATN|CKS|CLX|BOX|GEC|DHK|DHL|BCS|PAC|NCA|CAO|ABW|CJT|MPH|SQC|KZR|WGN|NCR|SOO|ACP|CKK)/;
/* An airport's file on this site: where it is, the flights that leave it for each airport, and how many arrive from each. */
async function routeFile(c,x){try{const r=await get('/routes/'+c+'.json',x,{type:'res',timeout:8000});if(!r.ok)return null;const j=JSON.parse(await r.text());return j&&j.a===c&&j.d?j:null}catch(e){if(e instanceof Int)throw e;return null}}
const DEG=Math.PI/180,gnm=(a,b,c,d)=>3440.065*Math.acos(Math.max(-1,Math.min(1,Math.sin(a*DEG)*Math.sin(c*DEG)+Math.cos(a*DEG)*Math.cos(c*DEG)*Math.cos((d-b)*DEG)))),
  gbr=(a,b,c,d)=>(Math.atan2(Math.sin((d-b)*DEG)*Math.cos(c*DEG),Math.cos(a*DEG)*Math.sin(c*DEG)-Math.sin(a*DEG)*Math.cos(c*DEG)*Math.cos((d-b)*DEG))/DEG+360)%360,
  gmid=(a,b,c,d,f)=>{const g=gnm(a,b,c,d)/3440.065;if(g<1e-6)return [a,b];const p=Math.sin((1-f)*g)/Math.sin(g),q=Math.sin(f*g)/Math.sin(g),X=p*Math.cos(a*DEG)*Math.cos(b*DEG)+q*Math.cos(c*DEG)*Math.cos(d*DEG),Y=p*Math.cos(a*DEG)*Math.sin(b*DEG)+q*Math.cos(c*DEG)*Math.sin(d*DEG),Z=p*Math.sin(a*DEG)+q*Math.sin(c*DEG);return [Math.atan2(Z,Math.hypot(X,Y))/DEG,Math.atan2(Y,X)/DEG]};
async function flightRoute(x,from,to,when){let old=false;
  /* one end of the route: an airport, or a city code and its airports */
  const end=async c=>{const M=METRO[c],codes=M?M.slice(1):[c],fs=(await Promise.all(codes.map(k=>routeFile(k,x)))).filter(Boolean);
    if(fs.length)return {iata:c,city:M?M[0]:fs[0].c,name:M?codes.join(', '):fs[0].n,la:fs[0].la,lo:fs[0].lo,codes,fs};
    let j;try{j=await rj('https://airport-data.com/api/ap_info.json?iata='+codes[0],x)}catch(e){if(e instanceof Int)throw e;j=null}if(!(j&&j.iata))return null;old=true;
    return {iata:c,city:M?M[0]:String(j.location||j.name||'').replace(/\w\S*/g,w=>w.length>2?w[0]+w.slice(1).toLowerCase():w),name:M?codes.join(', '):j.name,la:+j.latitude,lo:+j.longitude,codes,fs:[]}};
  const A=await end(from),B=await end(to);if(!A||!B)return x.err('flight: no airport with the code '+(!A?from:to)+'. Use three-letter airport or city codes, such as ASE to MIA or ASE to NYC.');
  let dt=null;if(when){dt=fdate(when);if(!dt)return x.err('flight: "'+cut(when,20)+'" is not a date this command reads. Use 1/15/27 or 2027-01-15.')}
  let W=80;if(x.tty)try{W=clamp(cols(),30,80)}catch(e){}
  /* a label, then its flight numbers, folded to the width of the screen */
  const short=n=>cut(String(n).replace(/\s+(Air ?lines?|Airways|Air Shuttle|International|Express)\b.*$/i,''),9),fold=(label,v)=>{const per=Math.max(1,Math.floor((W-12+1)/5));for(let i=0;i<v.length;i+=per)x.print('  '+pad(i?'':label,10)+v.slice(i,i+per).map(t=>pad(t,4)).join(' ').trimEnd())},
    byAir=list=>{const by={};for(const cs of list)(by[cs.slice(0,3)]=by[cs.slice(0,3)]||[]).push(cs.slice(3));for(const k of Object.keys(by).sort((p,q)=>by[q].length-by[p].length).slice(0,12)){const v=by[k].sort((p,q)=>parseInt(p)-parseInt(q));fold(short(al[k]||k),v.length>24?[...v.slice(0,23),'+'+(v.length-23)]:v)}};
  /* times: minutes into the day at each airport, as each flight last flew it */
  const tm=m=>m<0?'':((Math.floor(m/60)+11)%12+1)+':'+String(m%60).padStart(2,'0')+(m<720?'a':'p'),dayOf=fs=>{const f=fs.find(q=>q.day);return f?new Date(f.day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):''},
    timed=(fs,codes)=>{const r=[];for(const f of fs)for(const b of codes)for(const v of (f.t&&f.t[b])||[])if(!FREIGHT.test(v[0]))r.push([v[1],v[0],v[2],b]);return r.sort((p,q)=>p[0]-q[0])},cols3=()=>x.print('  '+pad('flight',9)+lpad('leaves',6)+'  '+lpad('lands',6),'m');
  const D=gnm(A.la,A.lo,B.la,B.lo),km=D*1.852,h=km/800+0.6,iso=dt?dt.toISOString().slice(0,10):'',mi=n=>num(Math.round(n*1.15078)),hm=t=>Math.floor(t)+' h '+String(Math.round(t%1*60)%60).padStart(2,'0')+' min';
  x.head(A.city+' ('+A.iata+') to '+B.city+' ('+B.iata+')');x.print(pad('from',10)+cut(A.name,W-10));x.print(pad('to',10)+cut(B.name,W-10));x.print(pad('distance',10)+mi(D)+' miles, '+num(Math.round(km))+' km');
  x.print(pad('air time',10)+'about '+hm(h)+' nonstop');if(dt)x.print(pad('date',10)+dt.toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}));
  /* the flights on file for the route, by airline */
  const go=new Map(),al={},spot={};let live=[],lead='';B.fs.forEach(f=>spot[f.a]=f);
  for(const f of A.fs){Object.assign(al,f.al);for(const b of B.codes)if(f.d[b])for(const cs of f.d[b].split(' '))if(!go.has(cs)&&!FREIGHT.test(cs))go.set(cs,b)}
  const near=async(la,lo,r)=>{try{const j=await rj('https://api.adsb.lol/v2/point/'+la.toFixed(3)+'/'+lo.toFixed(3)+'/'+r,x);return (j&&j.ac)||[]}catch(e){if(e instanceof Int)throw e;return []}};
  const calls=Math.min(5,10-A.codes.length-B.codes.length);
  let flown=0;
  if(go.size){const rows=timed(A.fs,B.codes);flown=rows.length;x.print('');
    if(rows.length){x.print(cut('nonstop, '+rows.length+' flown '+dayOf(A.fs)+', '+go.size+' on file',W));cols3();for(const r of rows.slice(0,40))x.print('  '+pad(r[1],9)+lpad(tm(r[0]),6)+'  '+lpad(tm(r[2]),6)+(B.codes.length>1?' '+r[3]:''));if(rows.length>40)x.print('  +'+(rows.length-40)+' later')
      /* the rest of the flights on file for the route, to make a list of 20, or all of them when that is a few more */
      const had=new Set(rows.map(r=>r[1])),rest=[...go.keys()].filter(c=>!had.has(c)).sort((p,q)=>p.slice(0,3)===q.slice(0,3)?parseInt(p.slice(3))-parseInt(q.slice(3)):p<q?-1:1),room=Math.max(0,20-Math.min(rows.length,40)),n=rest.length<=room+3?rest.length:room;
      if(n){x.print('  on file, other days','m');for(const c of rest.slice(0,n))x.print('  '+(B.codes.length>1?pad(c,9)+lpad('',14)+' '+go.get(c):c));if(rest.length>n)x.print('  +'+(rest.length-n)+' on file')}}
    else{const dy=dayOf(A.fs);x.print(cut('nonstop, '+go.size+' on file'+(dy?', none flown '+dy:''),W));byAir([...go.keys()])}
    if(calls>0&&B.fs.length){const n=Math.max(1,Math.min(calls-1,Math.ceil(D/400))),seen=new Set(),pts=[];for(let i=0;i<=n;i++)pts.push(gmid(A.la,A.lo,B.la,B.lo,n?i/n:0));
      for(const acs of await Promise.all(pts.map(p=>near(p[0],p[1],250))))for(const a of acs){const cs=String(a.flight||'').trim(),b=go.get(cs),s=spot[b];if(!s||seen.has(cs)||a.lat==null)continue;
        const dA=gnm(a.lat,a.lon,A.la,A.lo),dB=gnm(a.lat,a.lon,s.la,s.lo);if(dA+dB>D*1.15+80||(a.alt_baro==='ground'&&dA>8))continue;seen.add(cs);
        live.push([dB,'  '+pad(cs,9)+(a.alt_baro==='ground'?'on the ground at '+A.iata:b+(a.gs>250?' in '+hm(dB/a.gs)+', '+mi(dB)+' mi':', '+mi(dB)+' mi to go'))])}
      lead='in the air now'}}
  if(!flown&&A.fs.length&&B.fs.length){
    /* no nonstop flew: the airports one flight from here that have flights on to there */
    const out={},on={},nm2={};for(const f of A.fs){Object.assign(nm2,f.c2);for(const k in f.d)out[k]=(out[k]||0)+f.d[k].split(' ').length}for(const f of B.fs)for(const k in f.i)on[k]=(on[k]||0)+f.i[k];
    const hubs=Object.keys(out).filter(k=>on[k]&&!A.codes.includes(k)&&!B.codes.includes(k)).sort((p,q)=>Math.min(out[q],on[q])-Math.min(out[p],on[p]));
    if(hubs.length){const top=hubs.slice(0,6),nh=clamp(11-A.codes.length-B.codes.length,0,4),hf=await Promise.all(top.slice(0,nh).map(k=>routeFile(k,x))),day=dayOf(A.fs);
      const any=top.some(k=>timed(A.fs,[k]).length);
      for(let n=0;n<top.length;n++){const k=top[n],legs=timed(A.fs,[k]),onw=hf[n]?timed([hf[n]],B.codes):[];if(any&&!legs.length)continue;x.print('');
        if(legs.length){x.print(cut('via '+(nm2[k]||k)+' ('+k+'), flown '+day,W));x.print('  '+lpad('leaves',6)+'  '+pad('flights',17)+'  '+lpad('lands',6),'m');
          /* each flight there, with the next flight on that leaves 45 minutes to 5 hours after it lands */
          for(const g of legs){const c=g[2]<0?null:onw.find(o=>o[0]>=g[2]+45&&o[0]<=g[2]+300&&o[2]>=0);x.print(c?'  '+lpad(tm(g[0]),6)+'  '+pad(g[1]+' + '+c[1],17)+'  '+lpad(tm(c[2]),6)+(W>=40?' '+c[3]:''):'  '+lpad(tm(g[0]),6)+'  '+pad(g[1],17)+'  '+lpad(tm(g[2]),6)+(W>=40&&g[2]>=0?' '+k:''))}}
        else{x.print(cut('via '+(nm2[k]||k)+' ('+k+'), '+on[k]+' on to '+B.iata,W));const list=[];for(const f of A.fs)if(f.d[k])list.push(...f.d[k].split(' '));byAir([...new Set(list)])}}
      if(x.tty){x.print('');x.btns(hubs.slice(0,6).map(k=>[k+' to '+B.iata,'flights '+k+' '+B.iata]))}
      if(calls>0&&!lead){const to2={},seen=new Set();for(const f of A.fs)for(const k of hubs)if(f.d[k])for(const cs of f.d[k].split(' '))if(!to2[cs])to2[cs]=k;
        for(const a of await near(A.la,A.lo,200)){const cs=String(a.flight||'').trim(),k=to2[cs];if(!k||seen.has(cs)||a.lat==null)continue;const dA=gnm(a.lat,a.lon,A.la,A.lo),g=a.alt_baro==='ground';
          if(dA>200||(g&&dA>8)||(!g&&dA>8&&Math.abs(((gbr(A.la,A.lo,a.lat,a.lon)-(+a.track||0)+540)%360)-180)>90))continue;seen.add(cs);
          live.push([dA,'  '+pad(cs,9)+'to '+k+', '+(g?'on the ground':mi(dA)+' mi out')])}
        lead='leaving '+A.iata+' now'}}}
  if(live.length){x.print('');x.print(lead);live.sort((p,q)=>p[0]-q[0]).slice(0,8).forEach(r=>x.print(r[1]))}
  /* times and seats: that day's flights, today and tomorrow when no date is given */
  const gl=(label,d)=>x.link(label,'https://www.google.com/travel/flights?q='+encodeURIComponent('Flights from '+A.iata+' to '+B.iata+(d?' on '+d:'')+' one way')),ld=n=>{const t=new Date(Date.now()+n*864e5);return [t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'),t.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})]};
  x.print('');if(dt)gl('times and seats on this date',iso);else{const t0=ld(0),t1=ld(1);gl('times and seats today, '+t0[1],t0[0]);gl('times and seats tomorrow, '+t1[1],t1[0])}
  x.src((A.fs.length||B.fs.length?'adsb.lol':'')+(old?(A.fs.length||B.fs.length?', ':'')+'airport-data.com':'')+'. Links: Google Flights.');return 0}
C('flight flights',GTR,'A flight by number, or the flights between two airports.',async(a,x)=>{{const m=/^([a-z]{3})\s*(?:\s+to\s+|\s*-\s*|\s+)([a-z]{3})(?:\s+(?:on\s+)?(\S+))?$/i.exec(a.join(' ').trim());if(m)return flightRoute(x,m[1].toUpperCase(),m[2].toUpperCase(),m[3])}
  let c=a.join('').toUpperCase().replace(/[^A-Z0-9]/g,'');if(!c)return usage(x);
  const tries=[c],m=/^([A-Z][A-Z0-9]|[0-9][A-Z])(\d{1,4}[A-Z]?)$/.exec(c);if(m&&AIRL[m[1]])tries.unshift(AIRL[m[1]]+m[2]);
  /* the route: airline, origin and destination for a flight number, whether or not it is flying */
  let rt=null;for(const t of tries){try{const j=await getj('https://api.adsbdb.com/v0/callsign/'+t,x);if(j&&j.response&&j.response.flightroute){rt=j.response.flightroute;break}}catch(e){if(e instanceof Int)throw e}}
  let f=null,live=true;
  for(let i=0;i<tries.length;i++){const t=tries[i];let j;try{j=await rj('https://api.adsb.lol/v2/callsign/'+t,x)}catch(e){if(e instanceof Int)throw e;if(i===0&&!rt)throw e;live=false;break}f=(j.ac||[])[0];if(f){c=t;break}if(i<tries.length-1)await new Promise(r=>setTimeout(r,1100))}
  if(!f&&!rt)return x.err('flight: no flight '+c+' was found. Use the airline and number, such as UA1 or BAW117.');
  const ap=p=>p?(p.municipality||p.name||'')+' ('+(p.iata_code||p.icao_code||'')+')':'';
  x.head((rt?(rt.airline&&rt.airline.name?rt.airline.name+' ':'')+(rt.callsign_iata||rt.callsign||c):String(f.flight||c).trim())+(f&&f.t?'  '+f.t:'')+(f&&f.r?'  '+f.r:''));
  if(rt&&rt.origin&&rt.destination)x.print(pad('route',10)+ap(rt.origin)+' to '+ap(rt.destination));
  if(!f){x.print(pad('now',10)+(live?'not in the air':'position unknown right now'));x.mute('A flight operated by a partner airline can fly under that airline\'s code.')}
  else{x.print(pad('now',10)+(f.alt_baro==='ground'?'on the ground':'in the air'));
    if(f.alt_baro!=null&&f.alt_baro!=='ground')x.print(pad('altitude',10)+num(f.alt_baro)+' ft');
    if(f.gs!=null)x.print(pad('speed',10)+Math.round(f.gs)+' kt, '+Math.round(f.gs*1.852)+' km/h');
    if(f.track!=null)x.print(pad('heading',10)+Math.round(f.track)+' degrees');
    if(typeof f.lat==='number'&&typeof f.lon==='number'){x.print(pad('position',10)+f.lat.toFixed(3)+', '+f.lon.toFixed(3));x.link('open on a map','https://www.openstreetmap.org/?mlat='+f.lat.toFixed(4)+'&mlon='+f.lon.toFixed(4)+'#map=7/'+f.lat.toFixed(3)+'/'+f.lon.toFixed(3))}}
  x.src('adsbdb (routes) and adsb.lol (live positions)');return 0},{u:'flight <airline and number>  or  flight <from> to <to> [date]   examples: flight UA1, flight ASE to MIA 1/15/27'});
C('holidays',GTR,'Public holidays in a country.',async(a,x)=>{const cc=(a[0]||'').toUpperCase();if(!/^[A-Z]{2}$/.test(cc))return usage(x);
  const given=/^\d{4}$/.test(a[1]||''),y=given?+a[1]:new Date().getFullYear(),bad=()=>x.err('holidays: no country with the code '+cc+'. Use two letters, such as US, GB or JP.');
  const one=async yr=>{try{const j=await getj('https://date.nager.at/api/v3/PublicHolidays/'+yr+'/'+cc,x);return Array.isArray(j)?j:null}catch(e){if(e instanceof Int)throw e;return null}};
  let l=await one(y);if(!l)return bad();if(!given){const t=new Date().toISOString().slice(0,10);l=l.filter(h=>h.date>=t);if(l.length<4){const n=await one(y+1);if(n)l=l.concat(n)}l=l.slice(0,10)}
  {const seen=new Set();l=l.filter(h=>{const k=h.date+h.name;if(seen.has(k))return false;seen.add(k);return true})}
  x.head((given?'Public holidays in '+cc+', '+y:'Next public holidays in '+cc));
  for(const h of l){const d=new Date(h.date+'T00:00:00Z');x.print(pad(d.toLocaleDateString('en-US',{weekday:'short',year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}),19)+cut(h.name+(h.localName&&h.localName!==h.name?'  ('+h.localName+')':''),80))}
  x.src('Nager.Date');return 0},{u:'holidays <country code> [year]   example: holidays JP'});
C('advisory',GTR,'US travel advisory for a country.',async(a,x)=>{const q=a.join(' ').toLowerCase().trim(),j=await rj('https://cadataapi.state.gov/api/TravelAdvisories',x);if(!Array.isArray(j))throw new Error('the source sent an answer this command cannot read.');
  const lv=t=>+((/Level (\d)/.exec(t)||[])[1]||0);
  if(!q){x.head('US travel advisories');for(const n of [4,3,2,1])x.print('Level '+n+'  '+pad(['','normal precautions','increased caution','reconsider travel','do not travel'][n],20)+j.filter(e=>lv(e.Title)===n).length+' places');
    x.head('Level 4: do not travel');x.print(j.filter(e=>lv(e.Title)===4).map(e=>e.Title.split(' - ')[0]).sort().join(', '));x.src('US Department of State');return 0}
  const name=e=>String(e.Title||'').split(' - ')[0].toLowerCase(),e=j.find(e=>name(e)===q)||j.find(e=>name(e).startsWith(q))||j.find(e=>name(e).includes(q));
  if(!e)return x.err('advisory: no advisory for "'+cut(q,40)+'". Use the country name, such as Japan or Mexico.');
  x.head(e.Title);x.print('updated '+dday(e.Updated||e.Published));x.print(cut(plain(e.Summary),700));if(e.Link)x.link('full advisory',e.Link);x.src('US Department of State');return 0},{u:'advisory [country]   example: advisory Japan'});
C('alerts',GTR,'Active weather alerts for a US state.',async(a,x)=>{const s=(a[0]||'').toUpperCase();if(!/^[A-Z]{2}$/.test(s))return usage(x);let j;
  try{j=await getj('https://api.weather.gov/alerts/active?area='+s,x)}catch(e){if(e.status===400||e.status===404)return x.err('alerts: '+s+' is not a US state code. Example: alerts CA');throw e}
  const f=j.features||[];x.head(f.length+' active alert'+(f.length===1?'':'s')+' in '+s);
  for(const t of f.slice(0,12)){const p=t.properties||{};x.print(pad(cut(p.event||'',34),35)+pad(p.severity||'',10)+(p.ends||p.expires?'until '+new Date(p.ends||p.expires).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''));x.mute('  '+cut(p.areaDesc||'',110))}
  x.src('US National Weather Service');return 0},{u:'alerts <US state code>   example: alerts CA'});

/* markets */
C('stock quote',GM,'Price and day range for a stock symbol.',async(a,x)=>{let s=a.join(' ').trim();if(!s)return usage(x);
  const chart=async t=>{const j=await rj('https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(t.toUpperCase())+'?range=1d&interval=1d',x);return j&&j.chart&&j.chart.result&&j.chart.result[0]&&j.chart.result[0].meta};
  let m=null;if(/^[\w.^=-]{1,12}$/.test(s)){try{m=await chart(s)}catch(e){if(e instanceof Int)throw e}}
  if(!m||m.regularMarketPrice==null){let r;try{r=await rj('https://query1.finance.yahoo.com/v1/finance/search?q='+encodeURIComponent(s)+'&quotesCount=5&newsCount=0',x)}catch(e){if(e instanceof Int)throw e;r={}}
    const q=(r.quotes||[]).find(q=>q.symbol&&/EQUITY|ETF|INDEX|MUTUALFUND/.test(q.quoteType||''));if(!q)return x.err('stock: nothing found for "'+cut(s,30)+'". Use a symbol such as AAPL, or a company name.');m=await chart(q.symbol)}
  if(!m||m.regularMarketPrice==null)return x.err('stock: no price for "'+cut(s,30)+'".');
  const p=m.regularMarketPrice,pc=m.chartPreviousClose??m.previousClose,cur=m.currency||'';x.head((m.longName||m.shortName||m.symbol)+'  ('+m.symbol+')');
  x.print(pad('price',12)+num(p)+' '+cur+(pc?'   '+sgn(p-pc)+'  '+sgn((p-pc)/pc*100)+'%':''));
  if(m.regularMarketDayLow!=null)x.print(pad('day',12)+num(m.regularMarketDayLow)+' to '+num(m.regularMarketDayHigh));
  if(m.fiftyTwoWeekLow!=null)x.print(pad('52 weeks',12)+num(m.fiftyTwoWeekLow)+' to '+num(m.fiftyTwoWeekHigh));
  if(m.regularMarketVolume!=null)x.print(pad('volume',12)+num(m.regularMarketVolume));
  x.print(pad('market',12)+(m.fullExchangeName||m.exchangeName||'')+(m.regularMarketTime?', as of '+new Date(m.regularMarketTime*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''));
  x.src('Yahoo Finance. Prices can be delayed.');return 0},{u:'stock <symbol or company>   example: stock AAPL'});
C('crypto coin',GM,'Price and one-day change of a coin.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);
  const r=await getj('https://api.coingecko.com/api/v3/search?query='+encodeURIComponent(s),x),lc=s.toLowerCase(),L=r.coins||[],rank=c=>c.market_cap_rank||1e9,c=L.find(c=>String(c.id).toLowerCase()===lc||String(c.name).toLowerCase()===lc)||L.filter(c=>String(c.symbol).toLowerCase()===lc).sort((p,q)=>rank(p)-rank(q))[0]||L[0];
  if(!c)return x.err('crypto: no coin found for "'+cut(s,30)+'". Example: crypto bitcoin');
  const j=await getj('https://api.coingecko.com/api/v3/simple/price?ids='+encodeURIComponent(c.id)+'&vs_currencies=usd&include_24hr_change=true&include_market_cap=true',x),d=j[c.id]||{};if(d.usd==null)return x.err('crypto: no price for '+c.name+'.');
  x.head(c.name+'  ('+String(c.symbol).toUpperCase()+')');x.print(pad('price',12)+'$'+(d.usd<1?d.usd:num(d.usd))+(d.usd_24h_change!=null?'   '+sgn(d.usd_24h_change)+'% in 24 hours':''));
  if(d.usd_market_cap)x.print(pad('market cap',12)+'$'+num(Math.round(d.usd_market_cap)));if(c.market_cap_rank)x.print(pad('rank',12)+c.market_cap_rank);x.src('CoinGecko');return 0},{u:'crypto <coin>   example: crypto bitcoin'});

/* health and science */
const HNOTE='From the official label. Information only: ask a pharmacist or doctor before acting on it.';
C('drug medicine med',GHS,'What a medicine is for, and its warnings, from the official label.',async(a,x)=>{const s=a.join(' ').trim().replace(/["\\]/g,'');if(!s)return usage(x);let j;
  try{j=await getj('https://api.fda.gov/drug/label.json?search=(openfda.brand_name:"'+encodeURIComponent(s)+'"+openfda.generic_name:"'+encodeURIComponent(s)+'")&limit=12',x)}catch(e){if(e.status===404)return x.err('drug: no label found for "'+cut(s,40)+'". Use the brand or generic name, such as ibuprofen.');throw e}
  /* of the matching labels, the one whose brand name is the word asked for, else the plainest name */
  const lc=s.toLowerCase(),bn=r=>String(((r.openfda||{}).brand_name||[''])[0]).toLowerCase(),gn=r=>String(((r.openfda||{}).generic_name||[''])[0]).toLowerCase(),R=j.results||[];
  const d=R.find(r=>bn(r)===lc)||R.filter(r=>gn(r)===lc).sort((p,q)=>bn(p).length-bn(q).length)[0]||R.slice().sort((p,q)=>bn(p).length-bn(q).length)[0];if(!d)return x.err('drug: no label found for "'+cut(s,40)+'".');const o=d.openfda||{},one=k=>d[k]&&plain(Array.isArray(d[k])?d[k].join(' '):d[k]).replace(/^((purposes?|uses?|warnings?( and precautions)?|do not use|contraindications|indications (and|&) usage|boxed warning|\d+(\.\d+)?)\s*:?[\s\u200b]+)+(?=[A-Z0-9])/i,'').replace(/^(\d+(\.\d+)?\s+)?(INDICATIONS (AND|&) USAGE|CONTRAINDICATIONS|WARNINGS( AND PRECAUTIONS)?)\s+/,'');
  x.head((o.brand_name||[s])[0]+(o.generic_name?'  ('+String(o.generic_name[0]).toLowerCase()+')':''));
  if(o.manufacturer_name)x.print(pad('maker',10)+cut(o.manufacturer_name[0],70));if(o.route)x.print(pad('route',10)+String(o.route.join(', ')).toLowerCase());if(o.product_type)x.print(pad('type',10)+String(o.product_type[0]).toLowerCase());
  const use=one('purpose')||one('indications_and_usage'),box=one('boxed_warning'),warn=one('warnings')||one('warnings_and_cautions'),stop=one('do_not_use')||one('contraindications');
  if(use){x.head('used for');x.print(cut(use,600))}if(box){x.head('boxed warning');x.print(cut(box,600))}if(stop){x.head('do not use');x.print(cut(stop,500))}if(warn){x.head('warnings');x.print(cut(warn,600))}
  x.mute(HNOTE);x.src('openFDA drug labels (US Food and Drug Administration)');return 0},{u:'medicine <name>   example: medicine advil'});
C('recalls',GHS,'Recent US drug and food recalls that match a word.',async(a,x)=>{const s=a.join(' ').trim().replace(/["\\]/g,'');if(!s)return usage(x);
  const one=async k=>{try{const j=await getj('https://api.fda.gov/'+k+'/enforcement.json?search="'+encodeURIComponent(s)+'"&sort=report_date:desc&limit=5',x);return (j.results||[]).map(r=>({...r,kind:k}))}catch(e){if(e instanceof Int)throw e;return []}};
  const l=[...(await one('drug')),...(await one('food'))].sort((p,q)=>String(q.report_date).localeCompare(String(p.report_date))).slice(0,8);if(!l.length)return x.print('No recalls found for "'+cut(s,40)+'".');
  x.head('Recalls that match "'+cut(s,40)+'"');for(const r of l){const d=String(r.report_date||'');x.print(pad(d.replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3'),12)+pad(r.kind,6)+pad(r.classification||'',11)+cut(r.recalling_firm||'',40));x.print('  '+cut(plain(r.product_description),110));x.mute('  '+cut(plain(r.reason_for_recall),110))}
  x.src('openFDA enforcement reports (US Food and Drug Administration)');return 0},{u:'recalls <product or company>   example: recalls spinach'});
C('trials',GHS,'Clinical trials for a condition or treatment.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);
  const j=await getj('https://clinicaltrials.gov/api/v2/studies?query.term='+encodeURIComponent(s)+'&pageSize=8&countTotal=true&fields=NCTId,BriefTitle,OverallStatus,Phase',x),l=j.studies||[];
  if(!l.length)return x.print('No trials found for "'+cut(s,40)+'".');x.head(num(j.totalCount||l.length)+' trials for "'+cut(s,40)+'"');
  for(const t of l){const p=t.protocolSection||{},id=(p.identificationModule||{}).nctId||'',ph=((p.designModule||{}).phases||[]).join('/').replace(/PHASE/g,'phase ').toLowerCase();
    x.link(id,'https://clinicaltrials.gov/study/'+id,'');x.print('  '+String((p.statusModule||{}).overallStatus||'').toLowerCase().replace(/_/g,' ')+(ph?', '+ph:''));x.print('  '+cut((p.identificationModule||{}).briefTitle||'',120))}
  x.src('ClinicalTrials.gov (US National Library of Medicine)');return 0},{u:'trials <condition or treatment>   example: trials EGFR lung cancer'});
C('pubmed',GHS,'Medical research papers for a search.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);const E='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
  const r=await getj(E+'esearch.fcgi?db=pubmed&retmode=json&retmax=6&sort=relevance&term='+encodeURIComponent(s),x),ids=((r.esearchresult||{}).idlist)||[];if(!ids.length)return x.print('No papers found for "'+cut(s,40)+'".');
  const j=await getj(E+'esummary.fcgi?db=pubmed&retmode=json&id='+ids.join(','),x),R=j.result||{};x.head(num((r.esearchresult||{}).count||ids.length)+' papers for "'+cut(s,40)+'"');
  for(const id of ids){const p=R[id];if(!p)continue;x.print(cut(plain(p.title),150));x.link('pubmed.ncbi.nlm.nih.gov/'+id,'https://pubmed.ncbi.nlm.nih.gov/'+id+'/','  '+cut(((p.authors||[])[0]||{}).name||'',24)+((p.authors||[]).length>1?' et al.':'')+', '+cut(p.source||'',30)+', '+String(p.pubdate||'').slice(0,4)+'  ')}
  x.src('PubMed (US National Library of Medicine)');return 0},{u:'pubmed <words>   example: pubmed osimertinib resistance'});
C('arxiv',GHS,'Recent research preprints for a search.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);
  const t=await rj('https://export.arxiv.org/api/query?search_query='+encodeURIComponent('all:'+s)+'&max_results=6&sortBy=relevance',x,true),doc=new DOMParser().parseFromString(t,'application/xml'),l=[...doc.getElementsByTagName('entry')];
  if(!l.length)return x.print('No preprints found for "'+cut(s,40)+'".');const g=(e,n)=>{const v=e.getElementsByTagName(n)[0];return v?plain(v.textContent):''};x.head('Preprints for "'+cut(s,40)+'"');
  for(const e of l){const au=[...e.getElementsByTagName('author')].map(n=>g(n,'name')),id=g(e,'id').replace(/^http:/,'https:');x.print(cut(g(e,'title'),150));x.link(id.replace(/^https:\/\//,''),id,'  '+cut(au[0]||'',24)+(au.length>1?' et al.':'')+', '+g(e,'published').slice(0,10)+'  ')}
  x.src('arXiv');return 0},{u:'arxiv <words>   example: arxiv protein folding'});
C('papers',GHS,'Research papers in any field, with citation counts.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);
  const j=await getj('https://api.openalex.org/works?per-page=6&search='+encodeURIComponent(s),x),l=j.results||[];if(!l.length)return x.print('No papers found for "'+cut(s,40)+'".');x.head(num((j.meta||{}).count||l.length)+' papers for "'+cut(s,40)+'"');
  for(const p of l){const src=((p.primary_location||{}).source||{}).display_name||'',u=p.doi||p.id||'',au=(p.authorships||[]).map(n=>(n.author||{}).display_name||'');x.print(cut(plain(p.display_name||p.title),150));
    x.link(String(u).replace(/^https:\/\//,''),u,'  '+cut(au[0]||'',24)+(au.length>1?' et al.':'')+', '+(p.publication_year||'')+(src?', '+cut(src,30):'')+', cited '+num(p.cited_by_count||0)+'  ')}
  x.src('OpenAlex');return 0},{u:'papers <words>   example: papers attention is all you need'});

/* posts */
C('x tweet',GX,'Read a post or a profile on X.',async(a,x)=>{const s=(a[0]||'').trim();if(!s)return usage(x);const F='https://api.fxtwitter.com/';
  const m=/(?:x|twitter)\.com\/(\w{1,15})\/status\/(\d+)/i.exec(s),u=m?null:(/^@?(\w{1,15})$/.exec(s)||/(?:x|twitter)\.com\/(\w{1,15})\/?(?:[?#].*)?$/i.exec(s));if(!m&&!u)return usage(x);
  const say=(t,ind)=>{x.print(ind+(t.author?t.author.name+'  @'+t.author.screen_name:''));for(const ln of String(t.text||'').split('\n'))x.print(ind+ln);
    x.mute(ind+dday(t.created_at)+'   '+num(t.replies||0)+' replies, '+num(t.retweets||0)+' reposts, '+num(t.likes||0)+' likes'+(t.views?', '+num(t.views)+' views':''));const med=((t.media||{}).all||[]).length;if(med)x.mute(ind+med+' photo'+(med===1?'':'s')+' or video'+(med===1?'':'s')+' attached')};
  let j;try{j=await getj(F+(m?m[1]+'/status/'+m[2]:u[1]),x)}catch(e){if(e.status===404)return x.err('x: that '+(m?'post':'profile')+' could not be read.');throw e}
  if(m){const t=j.tweet;if(!t)return x.err('x: that post was not found.');say(t,'');if(t.quote){x.print('');x.mute('quoting:');say(t.quote,'  ')}x.link('open the post',t.url||s)}
  else{const p=j.user;if(!p)return x.err('x: that profile was not found.');x.head(p.name+'  @'+p.screen_name);if(p.description)x.print(plain(p.description));
    x.print(num(p.followers||0)+' followers, '+num(p.following||0)+' following, '+num(p.tweets||0)+' posts');if(p.joined)x.mute('joined '+dday(p.joined));x.link('open the profile',p.url||'https://x.com/'+p.screen_name)}
  x.src('FxTwitter');return 0},{u:'x <post link or @name>   example: x @jack'});

/* ---------- movie ---------- */
/* A film's facts come from its Wikipedia article: the summary from the opening, the credits from the article's fact box.
   The fact box is written in wiki markup, so mvClean turns one field of it into plain text and mvBox splits the box into fields. */
function mvCut(s,open,close){let d=0;for(let i=0;i<s.length;i++){if(s.startsWith(open,i)){d++;i+=open.length-1}else if(s.startsWith(close,i)){d--;i+=close.length-1;if(d===0)return i+1}}return -1}
function mvSplit(s){const out=[];let d=0,b=0,cur='';for(let i=0;i<s.length;i++){const two=s.substr(i,2);if(two==='{{'){d++;cur+=two;i++}else if(two==='}}'){d--;cur+=two;i++}else if(two==='[['){b++;cur+=two;i++}else if(two===']]'){b--;cur+=two;i++}else if(s[i]==='|'&&d===0&&b===0){out.push(cur);cur=''}else cur+=s[i]}out.push(cur);return out}
const MVMON=['January','February','March','April','May','June','July','August','September','October','November','December'];
function mvClean(v,depth=0){if(depth>6)return '';
  v=String(v).replace(/<!--[\s\S]*?-->/g,'').replace(/<ref\b[^>]*\/>/gi,'').replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi,'').replace(/<br\s*\/?>/gi,'\n').replace(/<\/?[a-z][^>]*>/gi,'');
  let out='';for(let i=0;i<v.length;){const j=v.indexOf('{{',i);if(j<0){out+=v.slice(i);break}out+=v.slice(i,j);const e=mvCut(v.slice(j),'{{','}}');if(e<0){out+=v.slice(j+2);break}
    const parts=mvSplit(v.slice(j+2,j+e-2)),name=parts[0].trim().toLowerCase().replace(/_/g,' '),args=parts.slice(1),pos=args.filter(a=>!/^\s*[a-z_ ]+\s*=/i.test(a));
    let r='';
    if(/^(film date|start date|release date)/.test(name)){const ds=[];for(let k=0;k<pos.length;){const y=pos[k]&&pos[k].trim();if(!/^\d{4}$/.test(y||'')){k++;continue}const m=+(pos[k+1]||'').trim(),d=+(pos[k+2]||'').trim();let t=(m>=1&&m<=12?MVMON[m-1]+' ':'')+(d?d+', ':'')+y;k+=m?(d?3:2):1;const loc=pos[k]&&!/^\s*\d{4}\s*$/.test(pos[k])?mvClean(pos[k],depth+1).trim():'';if(loc){t+=' ('+loc+')';k++}ds.push(t)}r=ds.slice(0,3).join('\n')}
    else if(/^(ubl|unbulleted list|plainlist|plain list|hlist|flatlist|flat list|bulleted list|unbulleted|ublist|collapsible list|cslist|cast listing|indented plainlist|plainlist indent)$/.test(name))r=pos.map(a=>mvClean(a,depth+1)).join('\n');
    else if(name==='based on')r=pos.map(a=>mvClean(a,depth+1).trim()).filter(Boolean).join(' by ');
    else if(/^(us\$|usd|\$)$/.test(name))r='$'+mvClean(pos[0]||'',depth+1).trim();
    else if(/^(gbp|£)$/.test(name))r='£'+mvClean(pos[0]||'',depth+1).trim();
    else if(/^(eur|€)$/.test(name))r='€'+mvClean(pos[0]||'',depth+1).trim();
    else if(/^(jpy|yen|¥)$/.test(name))r='¥'+mvClean(pos[0]||'',depth+1).trim();
    else if(/^(krw|₩)$/.test(name))r='₩'+mvClean(pos[0]||'',depth+1).trim();
    else if(/^(inr|inrconvert|₹)$/.test(name))r='₹'+mvClean(pos[0]||'',depth+1).trim()+(pos[1]&&/^[a-z]$/i.test(pos[1].trim())?({c:' crore',l:' lakh',b:' billion',m:' million'})[pos[1].trim().toLowerCase()]||'':'');
    else if(/^(nowrap|nobr|small|smaller|avoid wrap|noitalic|lang|native name|transliteration|nihongo|okina|title|ill|interlanguage link|sortname|no wrap|resize|big)$/.test(name))r=mvClean(name==='lang'||name==='native name'||name==='transliteration'?pos[1]||pos[0]||'':pos[0]||'',depth+1);
    else if(/^(efn|sfn|refn|citation needed|cn|r|cite|cite web|cite news|cite book|better source needed|update inline|dubious|clarify|fact|when|as of|#tag|notetag|ref|rp|failed verification|unreliable source\?|small ref)/.test(name))r='';
    else r=pos.length===1?mvClean(pos[0],depth+1):'';
    out+=r;i=j+e}
  return out.replace(/\[\[(?:File|Image):[^\]]*\]\]/gi,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g,'$1').replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g,'$1').replace(/\[https?:\/\/\S+\]/g,'').replace(/'{2,}/g,'').replace(/&nbsp;|&#160;/g,' ').replace(/&ndash;|&#8211;/g,'–').replace(/&amp;/g,'&')}
function mvList(v){return mvClean(v).split(/\n/).map(s=>s.replace(/^[\s*#:;]+/,'').replace(/\s+/g,' ').trim()).filter(s=>s&&!/^see (below|list|text)/i.test(s))}
function mvBox(w){const m=/\{\{\s*Infobox\s+(film|Hollywood cartoon)\b/i.exec(w);if(!m)return null;const e=mvCut(w.slice(m.index),'{{','}}');if(e<0)return null;const f={};
  for(const p of mvSplit(w.slice(m.index+2,m.index+e-2)).slice(1)){const k=p.indexOf('=');if(k<0)continue;const key=p.slice(0,k).trim().toLowerCase().replace(/[\s_]+/g,'_');if(key&&!(key in f))f[key]=p.slice(k+1)}return f}
C('movie film',GL,'A film: summary, cast, director and studio.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);
  const u='https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrlimit=8&gsrsearch='+encodeURIComponent('hastemplate:"Infobox film" '+q.slice(0,120))+'&prop=revisions%7Cdescription%7Cextracts&rvprop=content&rvslots=main&rvsection=0&exintro=1&explaintext=1&exsentences=3&exlimit=8';
  const j=await getj(u,x);const pages=((j&&j.query&&j.query.pages)||[]).slice().sort((p,r)=>(p.index||0)-(r.index||0));let pg=null,box=null;
  /* A page whose title is the words asked for comes first ("Casablanca (film)" for casablanca), then the search's own order. */
  const norm=t=>String(t).toLowerCase().replace(/\s*\((?:\d{4} )?(?:[a-z]+ )?film\)$/,'').replace(/[^a-z0-9]+/g,' ').trim(),want=norm(q);
  pages.sort((p,r)=>(norm(r.title)===want)-(norm(p.title)===want));
  for(const p of pages){const w=p.revisions&&p.revisions[0]&&p.revisions[0].slots&&p.revisions[0].slots.main&&p.revisions[0].slots.main.content;const b=w&&mvBox(w);if(b){pg=p;box=b;break}}
  if(!pg)return x.err('movie: no film named "'+cut(q,40)+'" was found.');
  const one=k=>{for(const n of k){if(box[n]!=null){const l=mvList(box[n]);if(l.length)return l}}return null};
  const rel=one(['released','release_date']),yr=rel&&(/\b(1[89]\d\d|20\d\d)\b/.exec(rel.join(' '))||[])[1];
  x.head(pg.title.replace(/\s*\((?:\d{4} )?film\)$/,'')+(yr?' ('+yr+')':''));if(pg.description)x.mute(pg.description);
  const ex=String(pg.extract||'').replace(/\s+/g,' ').trim();if(ex){x.print('');x.print(cut(ex,700));x.print('')}
  const show=(label,keys,max)=>{const l=one(keys);if(!l)return;const more=max&&l.length>max?', and '+(l.length-max)+' more':'';x.kv(label,cut((max?l.slice(0,max):l).join(', ')+more,400))};
  show('Director',['director','directors']);show('Writer',['writer','writers','screenplay']);if(box.story&&(box.writer||box.screenplay))show('Story',['story']);else if(!box.writer&&!box.screenplay)show('Writer',['story']);
  show('Based on',['based_on']);show('Cast',['starring'],10);show('Narrator',['narrator','narrated_by']);show('Producer',['producer','producers'],5);show('Music',['music']);show('Camera',['cinematography']);
  show('Studio',['studio','production_companies','production_company'],6);show('Distributor',['distributor','distributors'],4);
  if(rel)x.kv('Released',cut(rel.slice(0,3).join('; '),300));show('Runtime',['runtime']);show('Country',['country','countries']);show('Language',['language','languages']);show('Budget',['budget']);show('Box office',['gross','box_office']);
  x.link('https://en.wikipedia.org/wiki/'+encodeURIComponent(pg.title.replace(/ /g,'_')),'https://en.wikipedia.org/wiki/'+encodeURIComponent(pg.title.replace(/ /g,'_')));x.src('Wikipedia')},{u:'movie <title>'});

/* ---------- SEC filings: 10q, 10k, 8k, 13f, sec, filings ---------- */
/* Everything here is read from the SEC's EDGAR system. A company is found by name or ticker, its list of filings gives the
   one asked for, and the key figures come from the numbers the company tagged in that same filing, so they are the
   filing's own figures and not a later revision. */
const GSEC='company filings',SECMON=['january','february','march','april','may','june','july','august','september','october','november','december'];
/* What the common forms are, for the list of filings. */
const SECFORM={'10-Q':'Quarterly report','10-K':'Annual report','8-K':'Current report','DEF 14A':'Proxy statement (annual meeting)','DEFA14A':'Additional proxy material','S-1':'Registration of new shares','S-3':'Shelf registration','S-8':'Shares for employee plans','4':'Insider trade','3':'New insider','5':'Insider annual statement','144':'Notice of an insider\'s planned sale','13F-HR':'Fund holdings','SC 13G':'Large shareholder stake','SC 13D':'Activist shareholder stake','SCHEDULE 13G':'Large shareholder stake','SCHEDULE 13D':'Activist shareholder stake','20-F':'Annual report (non-US company)','6-K':'Report of a non-US company','11-K':'Employee plan annual report','424B2':'Prospectus','424B3':'Prospectus','424B5':'Prospectus','FWP':'Free writing prospectus','ARS':'Annual report to shareholders','SD':'Specialized disclosure','PX14A6G':'Shareholder letter on a vote','25-NSE':'Delisting notice','CORRESP':'Letter to the SEC','UPLOAD':'Letter from the SEC'};
const SECITEM={'1.01':'Entry into a material agreement','1.02':'Termination of a material agreement','1.03':'Bankruptcy or receivership','1.05':'Material cybersecurity incident','2.01':'Completed acquisition or sale of assets','2.02':'Results of operations (earnings)','2.03':'New direct financial obligation','2.04':'Triggering event on an obligation','2.05':'Exit or disposal costs','2.06':'Material impairment','3.01':'Listing notice or delisting','3.02':'Unregistered sale of equity','3.03':'Change to holders\' rights','4.01':'Change of auditor','4.02':'Earlier financial statements not to be relied on','5.01':'Change in control','5.02':'Director or officer change','5.03':'Change to bylaws or fiscal year','5.07':'Shareholder vote results','5.08':'Shareholder director nominations','7.01':'Regulation FD disclosure','8.01':'Other events','9.01':'Financial statements and exhibits'};
/* A phone shows about 45 characters a line, so there the tables drop a column. */
function secNarrow(x){if(!x.tty)return false;try{const n=cols();return n>0&&n<62}catch(e){return false}}
function secDate(d){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(d||'');return m?SECMON[+m[2]-1][0].toUpperCase()+SECMON[+m[2]-1].slice(1)+' '+(+m[3])+', '+m[1]:(d||'')}
function secDays(a,b){return Math.round((Date.parse(b)-Date.parse(a))/864e5)}
function secMoney(v,per){if(v==null||!isFinite(v))return '';const n=Math.abs(v),s=v<0?'-':'';if(per)return s+'$'+n.toFixed(2);
  return s+'$'+(n>=1e12?(n/1e12).toFixed(2)+' T':n>=1e9?(n/1e9).toFixed(n>=1e11?1:2)+' B':n>=1e6?(n/1e6).toFixed(n>=1e8?0:1)+' M':n>=1e3?(n/1e3).toFixed(0)+' K':n.toFixed(0))}
function secPct(a,b){if(a==null||b==null||!b)return '';const p=(a-b)/Math.abs(b)*100;return (p>=0?'+':'')+(Math.abs(p)>=100?p.toFixed(0):p.toFixed(1))+'%'}
/* The words after the company that say which filing: q2 2026, fy2025, 2025, december 2026, dec 2026, 12/26, 12/2026, 2026-12. */
function secWhen(words){const w=words.slice(),out={};
  for(let n=0;n<3&&w.length>1;n++){const t=w[w.length-1].toLowerCase().replace(/[,.]$/,'');let m;
    if(m=/^q([1-4])$/.exec(t)){out.q=+m[1];w.pop()}
    else if(m=/^q([1-4])[-']?((?:19|20)?\d\d)$/.exec(t)){out.q=+m[1];out.y=+m[2]<100?2000+ +m[2]:+m[2];w.pop()}
    else if(m=/^fy[-']?((?:19|20)?\d\d)$/.exec(t)){out.y=+m[1]<100?2000+ +m[1]:+m[1];out.fy=true;w.pop()}
    else if(m=/^((?:19|20)\d\d)$/.exec(t)){if(out.y)break;out.y=+m[1];w.pop()}
    else if(m=/^(\d{1,2})\/((?:19|20)?\d\d)$/.exec(t)){if(+m[1]<1||+m[1]>12)break;out.m=+m[1];out.y=+m[2]<100?2000+ +m[2]:+m[2];w.pop()}
    else if(m=/^((?:19|20)\d\d)-(\d{1,2})$/.exec(t)){if(+m[2]<1||+m[2]>12)break;out.m=+m[2];out.y=+m[1];w.pop()}
    else{const i=SECMON.findIndex(k=>t.length>=3&&k.startsWith(t));if(i<0||out.m)break;out.m=i+1;w.pop()}}
  return {name:w.join(' '),when:out}}
/* Who files under a name or ticker, and their list of filings. One request to this site, which asks the SEC (src/worker.js, secApi).
   A name can match several filers; forms says which form is wanted, so the filer that has filed it is the one returned. */
async function secCompany(q,x,forms){let r;try{r=await get('/api/sec/company?q='+encodeURIComponent(q.slice(0,80))+(forms?'&forms='+encodeURIComponent(forms.join(',')):''),x,{type:'res',timeout:30000})}catch(e){if(e instanceof Int)throw e;throw new Error('the SEC data could not be reached. Try again in a minute.')}
  if(r.status===404)return null;let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok||!j||!j.list)throw new Error((j&&j.error)||'the SEC data could not be read. Try again in a minute.');return j}
function secUrl(c,f){const base='https://www.sec.gov/Archives/edgar/data/'+(+c.cik)+'/'+f.acc.replace(/-/g,'');return {doc:f.doc?base+'/'+f.doc:base+'/',index:base+'/'+f.acc+'-index.htm',base}}
/* Fiscal quarter of a period end, from the month the company's fiscal year ends in. */
function secQuarter(c,period){const fm=+String(c.fye).slice(0,2)||12,m=+period.slice(5,7);const k=((m-fm+12)%12);const q=k===0?4:Math.min(4,Math.max(1,Math.round(k/3)));const y=+period.slice(0,4)+(m>fm?1:0);return {q,y}}
/* Picks the filing: the newest of that form, or the one whose period (or, failing that, filing date) matches what was asked. */
function secPick(c,forms,when){const both=c.list.filter(f=>forms.includes(f.form));if(!both.length)return {};const w=when||{};
  /* The original filing comes before an amendment to it, which often carries no figures. */
  const first=both.filter(f=>f.form===forms[0]),all=first.length?first.concat(both.filter(f=>f.form!==forms[0])):both;
  if(w.q==null&&w.m==null&&w.y==null)return {f:all[0]};
  const fit=f=>{const d=f.period||f.filed;if(w.q!=null){const fq=secQuarter(c,d);return fq.q===w.q&&(w.y==null||fq.y===w.y)}
    if(w.m!=null)return +d.slice(5,7)===w.m&&(w.y==null||+d.slice(0,4)===w.y);
    if(w.fy)return secQuarter(c,d).y===w.y;return +d.slice(0,4)===w.y};
  let f=all.find(fit);if(!f&&w.m!=null)f=all.find(g=>+g.filed.slice(5,7)===w.m&&(w.y==null||+g.filed.slice(0,4)===w.y));
  return f?{f}:{f:null,latest:all[0]}}
function secAsk(w){return (w.q!=null?'Q'+w.q+' ':'')+(w.m!=null?SECMON[w.m-1][0].toUpperCase()+SECMON[w.m-1].slice(1)+' ':'')+(w.y!=null?w.y:'')}
/* The figures a filing reports for one tagged concept: this period, and the same period a year earlier (or, for a balance, the
   last fiscal year end). facts is what /api/sec/facts returned: for each tag, the values tagged in this one filing. */
function secFact(facts,tags,o){const days=o.days,unit=o.unit||'USD';
  for(const tag of tags){const a=(facts[tag]&&facts[tag][unit])||[];if(!a.length)continue;
    const end=a.reduce((m,v)=>v.end>m?v.end:m,'');const span=v=>v.start?secDays(v.start,v.end):0;
    let now=a.filter(v=>v.end===end);if(days)now.sort((p,r)=>Math.abs(span(p)-days)-Math.abs(span(r)-days));const cur=now[0];if(!cur)continue;
    let prev=null;if(days){const cs=span(cur);prev=a.filter(v=>v!==cur&&v.start&&Math.abs(span(v)-cs)<=12&&Math.abs(secDays(v.end,end)-365)<=25)[0]||null}
    else if(o.yend)prev=a.filter(v=>v.end<end&&Math.abs(secDays(v.end,o.yend))<=20).sort((p,r)=>Math.abs(secDays(p.end,o.yend))-Math.abs(secDays(r.end,o.yend)))[0]||null;
    return {v:cur.val,p:prev?prev.val:null}}
  return null}
async function secReport(a,x,forms,label){const {name,when}=secWhen(a);if(!name)return usage(x);
  const c=await secCompany(name,x,forms);if(!c)return x.err(x.name+': no company named "'+cut(name,40)+'" was found at the SEC.');
  let {f,latest}=secPick(c,forms,when);const annual=forms[0]==='10-K';
  if(f===undefined)return x.err(x.name+': '+c.name+' has filed no '+forms[0]+'. Companies based outside the US file other forms.');
  if(!f){if(!annual&&when.q===4){const k=secPick(c,['10-K','10-K/A'],{y:when.y,fy:when.y!=null});if(k.f){x.print('The fourth quarter is reported in the annual 10-K, so that is shown.','m');return secShow(c,k.f,x,true)}}
    x.print('No '+forms[0]+' for '+secAsk(when).trim()+' has been filed. The most recent one is shown.','m');f=latest}
  return secShow(c,f,x,annual)}
async function secShow(c,f,x,annual){const fq=secQuarter(c,f.period||f.filed),u=secUrl(c,f);
  x.head(c.name+(c.ticker?' ('+c.ticker+')':'')+'  '+f.form);
  x.print((annual?'Fiscal year ended ':'Quarter ended ')+secDate(f.period)+(annual?' (fiscal '+fq.y+')':' (fiscal Q'+fq.q+' '+fq.y+')')+', filed '+secDate(f.filed));x.print('');
  const nar=secNarrow(x),D=annual?365:91,W=nar?18:19,N=nar?13:16,pe=f.period||f.filed,mmdd=(c.fye||'1231').replace(/^(\d\d)(\d\d)$/,'$1-$2');
  const yend=annual?new Date(Date.parse(pe)-365*864e5).toISOString().slice(0,10):((pe.slice(5)>mmdd?pe.slice(0,4):String(+pe.slice(0,4)-1))+'-'+mmdd);
  const want=[['Revenue',['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenuesNetOfInterestExpense','SalesRevenueNet','RevenueFromContractWithCustomerIncludingAssessedTax'],{days:D}],['Gross profit',['GrossProfit'],{days:D}],['Operating income',['OperatingIncomeLoss'],{days:D}],['Net income',['NetIncomeLoss','ProfitLoss'],{days:D}],['EPS, diluted',['EarningsPerShareDiluted'],{days:D,unit:'USD/shares'}],
    ['Operating cash',['NetCashProvidedByUsedInOperatingActivities'],{days:annual?365:0,ytd:true}],['Cash',['CashAndCashEquivalentsAtCarryingValue'],{}],['Total assets',['Assets'],{}],['Total liabilities',['Liabilities'],{}],['Equity',['StockholdersEquity','StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],{}]];
  const got={};let facts={};
  /* One request to this site gathers the filing's tagged figures from the SEC (src/worker.js, secFacts). */
  try{const j=await get('/api/sec/facts?cik='+c.cik+'&acc='+f.acc,x,{timeout:25000});facts=(j&&j.facts)||{}}catch(e){if(e instanceof Int)throw e}
  for(const [k,tags,o] of want)got[k]=secFact(facts,tags,{days:o.ytd&&!annual?secQuarter(c,pe).q*91:o.days,unit:o.unit,yend});
  const line=(k,per)=>{const g=got[k];if(!g)return;x.print(pad(k,W)+pad(secMoney(g.v,per),N)+(nar?'':pad(g.p!=null?secMoney(g.p,per):'',N))+secPct(g.v,g.p))};
  const top=(a,b)=>x.print(pad('',W)+pad(a,N)+(nar?'':pad(b,N))+(nar?(/earlier/.test(b)?'vs last year':'vs year end'):'change'),'m');
  const any=k=>k.some(n=>got[n]);
  if(any(['Revenue','Gross profit','Operating income','Net income','EPS, diluted'])){top(annual?'this year':'this quarter','a year earlier');
    line('Revenue');line('Gross profit');line('Operating income');line('Net income');line('EPS, diluted',true);
    const r=got['Revenue'],m=(k,l)=>{const g=got[k];if(g&&r&&r.v)x.print(pad(l,W)+pad((g.v/r.v*100).toFixed(1)+'%',N)+(g.p!=null&&r.p?(nar?'was ':'')+(g.p/r.p*100).toFixed(1)+'%':''))};
    m('Gross profit','Gross margin');m('Operating income','Operating margin');m('Net income','Net margin');x.print('')}
  if(got['Operating cash']){const g=got['Operating cash'];top(annual?'this year':'year to date','a year earlier');line('Operating cash');x.print('')}
  if(any(['Cash','Total assets','Total liabilities','Equity'])){top(nar?'period end':'at period end','last year end');line('Cash');line('Total assets');line('Total liabilities');line('Equity');x.print('')}
  if(!Object.values(got).some(Boolean))x.mute('This filing carries no tagged figures to read.');
  x.link(u.doc,u.doc,'filing    ');x.link(u.index,u.index,'all files ');x.src('SEC EDGAR')}
C('10q 10-q',GSEC,'A company\'s quarterly report, with its key figures.',(a,x)=>secReport(a,x,['10-Q','10-Q/A'],'10-Q'),{u:'10q <company> [q2 2026 | 12/26 | december 2026]'});
C('10k 10-k',GSEC,'A company\'s annual report, with its key figures.',(a,x)=>secReport(a,x,['10-K','10-K/A'],'10-K'),{u:'10k <company> [2025]'});
C('8k 8-k',GSEC,'A company\'s current reports: what each one announced.',async(a,x)=>{const {name,when}=secWhen(a);if(!name)return usage(x);const c=await secCompany(name,x,['8-K']);if(!c)return x.err('8k: no company named "'+cut(name,40)+'" was found at the SEC.');
  let all=c.list.filter(f=>f.form==='8-K'||f.form==='8-K/A');if(!all.length)return x.err('8k: '+c.name+' has filed no 8-K.');
  if(when.m!=null||when.y!=null){const pick=all.filter(f=>(when.m==null||+f.filed.slice(5,7)===when.m)&&(when.y==null||+f.filed.slice(0,4)===when.y));if(pick.length)all=pick;else x.print('No 8-K for '+secAsk(when).trim()+' was found. The most recent ones are shown.','m')}
  x.head(c.name+(c.ticker?' ('+c.ticker+')':'')+'  8-K');
  for(const f of all.slice(0,6)){x.print('');x.print('Filed '+secDate(f.filed)+(f.period&&f.period!==f.filed?', about '+secDate(f.period):''));for(const it of f.items.split(',').map(s=>s.trim()).filter(Boolean))x.print('  '+pad(it,6)+(SECITEM[it]||'Other item'));const u=secUrl(c,f);x.link(u.doc,u.doc,'  ')}
  x.print('');x.src('SEC EDGAR')},{u:'8k <company> [december 2026]'});
C('13f 13-f',GSEC,'What a fund manager holds: its largest positions.',async(a,x)=>{const {name,when}=secWhen(a);if(!name)return usage(x);const c=await secCompany(name,x,['13F-HR','13F-HR/A']);if(!c)return x.err('13f: no manager named "'+cut(name,40)+'" was found at the SEC.');
  let {f,latest}=secPick(c,['13F-HR','13F-HR/A'],when);if(f===undefined)return x.err('13f: '+c.name+' has filed no 13F. Only managers of $100 million or more file one.');
  if(!f){x.print('No 13F for '+secAsk(when).trim()+' was found. The most recent one is shown.','m');f=latest}
  const u=secUrl(c,f);x.head(c.name+'  '+f.form);x.print('Holdings at '+secDate(f.period)+', filed '+secDate(f.filed));x.print('');
  let h=null;try{h=await get('/api/sec/holdings?cik='+c.cik+'&acc='+f.acc,x,{timeout:40000})}catch(e){if(e instanceof Int)throw e}
  if(h&&h.tooBig){x.print('The holdings table is '+Math.round(h.tooBig/1048576)+' MB, too large to read here.');x.link(h.table,h.table,'table     ');x.src('SEC EDGAR');return}
  if(!h||!h.rows||!h.rows.length){x.print('The holdings table of this filing could not be read.','m');x.link(u.index,u.index,'all files ');x.src('SEC EDGAR');return}
  const total=h.total;
  /* Since 2023 values are in dollars; before that they were in thousands. */
  const mult=f.period<'2022-12-31'?1000:1,list=h.rows;
  x.print(pad('Total reported',22)+secMoney(total*mult));x.print(pad('Positions',22)+h.count);x.print('');const nar=secNarrow(x),NW=nar?22:30;x.print(pad('',NW)+pad('value',nar?10:12)+pad('share',8)+(nar?'':'shares'),'m');
  for(const e of list.slice(0,15)){const pm=/^(.*?)( \((?:put|call)\))?$/.exec(e.name),sfx=pm[2]||'';x.print(pad(cut(pm[1],NW-2-sfx.length)+sfx,NW)+pad(secMoney(e.v*mult),nar?10:12)+pad((total?e.v/total*100:0).toFixed(1)+'%',8)+(nar?'':(e.sh>=1e6?(e.sh/1e6).toFixed(1)+' M':e.sh.toLocaleString('en-US'))))}
  if(h.count>15)x.print('and '+(h.count-15)+' more','m');x.print('');x.link(u.index,u.index,'all files ');x.src('SEC EDGAR')},{u:'13f <manager> [q2 2026]'});
C('filings sec',GSEC,'A company\'s recent SEC filings, or the latest of one form.',async(a,x)=>{if(!a.length)return usage(x);let form='';if(a.length>1&&/^(\d{1,2}-?[a-z]|s-\d|def ?14a|13[dfg](-hr)?|sc ?13[dg]|form ?\d|[346]|20-f|6-k|424b\d|144)(\/a)?$/i.test(a[0])){form=a[0].toUpperCase();a=a.slice(1)}
  const {name,when}=secWhen(a);const c=await secCompany(name,x);if(!c)return x.err('filings: no company named "'+cut(name,40)+'" was found at the SEC.');
  const norm=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,'');let all=c.list;if(form){const k=norm(form.replace(/^FORM ?/,''));all=all.filter(f=>norm(f.form)===k||norm(f.form).startsWith(k))}
  if(when.m!=null||when.y!=null)all=all.filter(f=>(when.m==null||+f.filed.slice(5,7)===when.m)&&(when.y==null||+f.filed.slice(0,4)===when.y));
  /* Without a form asked for, insider and prospectus paperwork is left out: for a large company it would fill the list. */
  let hid=0;if(!form){const keep=all.filter(f=>!/^(3|4|5|144|424B\d|FWP)(\/A)?$/.test(f.form));hid=all.length-keep.length;if(keep.length)all=keep;else hid=0}
  if(!all.length)return x.err('filings: nothing matching was found for '+c.name+'.');
  x.head(c.name+(c.ticker?' ('+c.ticker+')':''));if(c.sic)x.mute(c.sic);x.print('');
  for(const f of all.slice(0,form?5:15)){x.print(pad(cut(f.form,secNarrow(x)?9:13),secNarrow(x)?10:14)+pad(f.filed,secNarrow(x)?11:12)+cut(f.items?f.items.split(',').map(s=>SECITEM[s.trim()]||s.trim()).filter(s=>s!==SECITEM['9.01']).join('; ')||SECITEM['9.01']:SECFORM[f.form.replace(/\/A$/,'')]?SECFORM[f.form.replace(/\/A$/,'')]+(/\/A$/.test(f.form)?', amended':''):(f.desc&&f.desc.toUpperCase()!==f.form&&!/^FORM /i.test(f.desc)?f.desc:''),secNarrow(x)?21:64));if(form){const u=secUrl(c,f);x.link(u.doc,u.doc,'  ')}}
  x.print('');if(hid)x.mute('Left out: '+hid+' insider and prospectus filings. sec 4 '+(c.ticker||'<company>').toLowerCase()+' lists insider trades.');x.mute('10q, 10k, 8k and 13f show a filing\'s key figures.');x.src('SEC EDGAR')},{u:'filings <company>   or   sec <form> <company>'});

/* ---------- finance ---------- */
/* Markets, rates, company fundamentals and economics. Market data and rates come through this site's own addresses
   (/api/mkt/..., src/worker.js), company figures from the SEC (/api/sec/...), economics from the World Bank, currencies
   from the European Central Bank's reference rates. Each command also answers to the code a Bloomberg terminal uses for it. */
const GFIN='finance';
async function finGet(path,x){let r;try{r=await get(path,x,{type:'res',timeout:30000})}catch(e){if(e instanceof Int)throw e;throw new Error('the data could not be reached. Try again in a minute.')}
  let j=null;try{j=await r.json()}catch(e){}if(r.status===404)return null;if(!r.ok||!j)throw new Error((j&&j.error)||'the data could not be read. Try again in a minute.');return j}
function finNum(v,d){if(v==null||!isFinite(v))return '';const a=Math.abs(v);return v.toLocaleString('en-US',{minimumFractionDigits:d!=null?d:(a>=1000?0:a>=10?2:a>=1?3:4),maximumFractionDigits:d!=null?d:(a>=1000?0:a>=10?2:a>=1?3:4)})}
function finChg(p,prev){if(p==null||prev==null||!prev)return '';const c=(p-prev)/Math.abs(prev)*100;return (c>=0?'+':'')+c.toFixed(2)+'%'}
function finAgo(t){if(!t)return '';return new Date(t*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}
/* A small chart drawn with block characters: one column for each slice of time, rows high. */
function finChart(vals,w,h){if(vals.length<2)return [];const n=Math.min(w,vals.length),cols=[];for(let i=0;i<n;i++){const a=Math.floor(i*vals.length/n),b=Math.max(a+1,Math.floor((i+1)*vals.length/n));let s=0;for(let k=a;k<b;k++)s+=vals[k];cols.push(s/(b-a))}
  const lo=Math.min(...cols),hi=Math.max(...cols),span=hi-lo||1,B=' ▁▂▃▄▅▆▇█',rows=[];
  for(let r=h-1;r>=0;r--){let line='';for(const v of cols){const f=(v-lo)/span*h-r;line+=f>=1?B[8]:f<=0?(r===0?B[1]:' '):B[Math.max(1,Math.round(f*8))]}rows.push(line)}
  return {rows,lo,hi}}
function finBoard(code,set,title,note){return async(a,x)=>{const j=await finGet('/api/mkt/board?set='+set,x);if(!j)return x.err(x.name+': nothing to show right now.');const nar=secNarrow(x),W=nar?21:26;
  x.head(title);x.print(pad('',W)+pad(nar?'last':'last',nar?11:13)+'day','m');let t=0;
  for(const r of j.rows){t=Math.max(t,r.time||0);x.print(pad(cut(r.name,W-1),W)+pad(finNum(r.price),nar?11:13)+finChg(r.price,r.prev))}
  if(note)x.mute(note);x.mute('as of '+finAgo(t));x.src('Yahoo Finance')}}
C('indices wei markets',GFIN,'World stock indices and how each moved today.',finBoard('WEI','indices','World indices'),{u:'indices'});
C('commodities glco',GFIN,'Oil, gas, metals and crops: prices and the day\'s move.',finBoard('GLCO','commodities','Commodities','Futures prices, nearest contract.'),{u:'commodities'});
C('currencies fxc',GFIN,'Major currencies against the US dollar.',finBoard('FXC','currencies','Currencies','Euro, pound, Australian and New Zealand dollar: dollars for one. The rest: units for one dollar.'),{u:'currencies'});
C('movers mov most',GFIN,'Today\'s biggest gainers, losers and most traded US stocks.',async(a,x)=>{const j=await finGet('/api/mkt/movers',x);if(!j)return x.err('movers: nothing to show right now.');const nar=secNarrow(x);
  const part=(title,list)=>{if(!list||!list.length)return;x.head(title);for(const r of list.slice(0,nar?5:6))x.print(pad(r.symbol,7)+pad(cut(r.name,nar?15:26),nar?16:28)+pad(finNum(r.price,2),nar?9:10)+pad(r.pct!=null?(r.pct>=0?'+':'')+r.pct.toFixed(1)+'%':'',9)+(nar?'':r.volume!=null?secMoney(r.volume).replace('$','')+' shares':''));x.print('')};
  part('Gainers',j.gainers);part('Losers',j.losers);part('Most active',j.active);x.src('Yahoo Finance')},{u:'movers'});
C('chart hp gp prices',GFIN,'A stock\'s price history as a chart, with the change over the period.',async(a,x)=>{let range='1y';const w=a.slice();if(w.length>1&&/^(1m|3m|6m|ytd|1y|2y|5y|10y|max)$/i.test(w[w.length-1]))range=w.pop().toLowerCase();const q=w.join(' ').trim();if(!q)return usage(x);
  const j=await finGet('/api/mkt/history?q='+encodeURIComponent(q)+'&range='+range,x);if(!j||!j.points||j.points.length<2)return x.err('chart: nothing found for "'+cut(q,30)+'". Use a symbol such as AAPL, or a company name.');
  const v=j.points.map(p=>p[1]),first=v[0],last=v[v.length-1],nar=secNarrow(x);let wd=60;try{wd=Math.max(24,Math.min(72,cols()-12))}catch(e){}if(!x.tty)wd=60;
  const c=finChart(v,wd,nar?7:9),d=t=>new Date(t*1000).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  x.head(j.name+'  ('+j.symbol+')');x.print(finNum(j.price,2)+' '+j.currency+'   '+finChg(last,first)+' over '+({'1m':'1 month','3m':'3 months','6m':'6 months',ytd:'this year','1y':'1 year','2y':'2 years','5y':'5 years','10y':'10 years',max:'all time'})[j.range||range]);x.print('');
  c.rows.forEach((r,i)=>x.print(r+' '+(i===0?finNum(c.hi,2):i===c.rows.length-1?finNum(c.lo,2):'')));x.print(pad(d(j.points[0][0]),Math.max(1,c.rows[0].length-12))+d(j.points[j.points.length-1][0]),'m');x.print('');
  const hi=Math.max(...v),lo=Math.min(...v);x.kv('start',finNum(first,2));x.kv('high',finNum(hi,2)+'  on '+d(j.points[v.indexOf(hi)][0]));x.kv('low',finNum(lo,2)+'  on '+d(j.points[v.indexOf(lo)][0]));x.kv('now',finNum(j.price,2)+'  '+finAgo(j.time));
  x.mute('Ranges: 1m 3m 6m ytd 1y 2y 5y 10y max');x.src('Yahoo Finance')},{u:'chart <symbol or company> [1m|3m|6m|ytd|1y|2y|5y|10y|max]'});
C('dividends dvd',GFIN,'A stock\'s dividends, yield and splits.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const j=await finGet('/api/mkt/history?q='+encodeURIComponent(q)+'&range=5y',x);if(!j)return x.err('dividends: nothing found for "'+cut(q,30)+'".');
  const d=t=>new Date(t*1000).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});x.head(j.name+'  ('+j.symbol+')');
  if(!j.dividends.length){x.print('No dividends in the last five years.')}else{const yr=Date.now()/1000-366*86400,last12=j.dividends.filter(v=>v.t>=yr).reduce((s,v)=>s+v.amount,0);
    x.kv('last 12 months',finNum(last12,2)+' '+j.currency+' a share',16);if(j.price)x.kv('yield',(last12/j.price*100).toFixed(2)+'%  at a price of '+finNum(j.price,2),16);x.kv('paid',j.dividends.filter(v=>v.t>=yr).length+' times in the last year',16);x.print('');
    for(const v of j.dividends.slice(-8).reverse())x.print(pad(d(v.t),16)+finNum(v.amount,v.amount<1?3:2))}
  if(j.splits.length){x.print('');for(const s of j.splits)x.print(pad(d(s.t),16)+'split '+s.ratio)}x.src('Yahoo Finance')},{u:'dividends <symbol or company>'});
C('rates btmm yields',GFIN,'US interest rates: the Fed, Treasuries and mortgages.',async(a,x)=>{const j=await finGet('/api/mkt/rates',x);if(!j)return x.err('rates: nothing to show right now.');
  if(/^(history|chart|year|1y)$/i.test(a[0]||'')){let wd=60;try{wd=Math.max(24,Math.min(72,cols()-10))}catch(e){}if(!x.tty)wd=60;const nar=secNarrow(x),draw=(title,pts,dates)=>{if(!pts||pts.length<2)return;const c=finChart(pts,wd,nar?5:6);x.head(title);x.print(pts[pts.length-1].toFixed(2)+'% now   '+((pts[pts.length-1]-pts[0])*100>=0?'+':'')+Math.round((pts[pts.length-1]-pts[0])*100)+' bp over a year');
      c.rows.forEach((r,i)=>x.print(r+' '+(i===0?c.hi.toFixed(2)+'%':i===c.rows.length-1?c.lo.toFixed(2)+'%':'')));x.print(pad(dates[0],Math.max(1,c.rows[0].length-dates[1].length))+dates[1],'m');x.print('')};
    const h=j.mortgageHistory||[];if(h.length)draw('30-year mortgage',h.map(v=>v[1]),[h[0][0],h[h.length-1][0]]);
    let t=null;try{t=await finGet('/api/mkt/history?q=%5ETNX&range=1y',x)}catch(e){if(e instanceof Int)throw e}
    if(t&&t.points&&t.points.length>1){const d=v=>new Date(v*1000).toLocaleDateString('en-US',{month:'numeric',day:'numeric',year:'numeric',timeZone:'UTC'});draw('10-year Treasury',t.points.map(p=>p[1]),[d(t.points[0][0]),d(t.points[t.points.length-1][0])])}
    x.src('Freddie Mac, Yahoo Finance');return 0}const bp=(v,p)=>v==null||p==null?'':((v-p)*100>=0?'+':'')+Math.round((v-p)*100)+' bp';
  x.head('US interest rates');
  if(j.fed){x.kv('Fed target',j.fed.from.toFixed(2)+'% to '+j.fed.to.toFixed(2)+'%',18);x.kv('Fed funds, actual',j.fed.rate.toFixed(2)+'%  ('+j.fed.date+')',18)}
  if(j.sofr)x.kv('SOFR',j.sofr.rate.toFixed(2)+'%  ('+j.sofr.date+')',18);
  if(j.mortgage){x.kv('Mortgage, 30 year',j.mortgage.r30.toFixed(2)+'%  '+bp(j.mortgage.r30,j.mortgage.prev30)+', week',18);if(j.mortgage.r15!=null)x.kv('Mortgage, 15 year',j.mortgage.r15.toFixed(2)+'%  '+bp(j.mortgage.r15,j.mortgage.prev15)+', week',18)}
  if(j.curve){x.print('');x.print(pad('Treasury yields',18)+pad(j.curve.date,12)+'day','m');for(const t of j.curve.tenors)x.print(pad(t.t.replace(' Mo',' month').replace(' Yr',' year'),18)+pad(t.v.toFixed(2)+'%',12)+bp(t.v,t.prev));
    const g=n=>(j.curve.tenors.find(t=>t.t===n)||{}).v;if(g('2 Yr')!=null&&g('10 Yr')!=null){x.print('');x.kv('10 year less 2',Math.round((g('10 Yr')-g('2 Yr'))*100)+' bp'+(g('10 Yr')<g('2 Yr')?'  (inverted)':''),18)}}
  x.src('New York Fed, US Treasury, Freddie Mac')},{u:'rates [history]'});
const FINROWS=[['Revenue',['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenuesNetOfInterestExpense','SalesRevenueNet','RevenueFromContractWithCustomerIncludingAssessedTax']],['Gross profit',['GrossProfit']],['Operating income',['OperatingIncomeLoss']],['Net income',['NetIncomeLoss','ProfitLoss']],['EPS, diluted',['EarningsPerShareDiluted'],true],['Operating cash',['NetCashProvidedByUsedInOperatingActivities']],['Cash',['CashAndCashEquivalentsAtCarryingValue']],['Total assets',['Assets']],['Total liabilities',['Liabilities']],['Equity',['StockholdersEquity','StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest']]];
/* The row for one figure: each year from the first tag in the list that has it, since a company can change tags over the years. */
function finRow(h,tags){let out=null;for(const t of tags){const r=h.rows[t];if(!r)continue;if(!out)out=r.slice();else r.forEach((v,i)=>{if(out[i]==null)out[i]=v})}return out&&out.some(v=>v!=null)?out:null}
C('financials fa',GFIN,'A company\'s last years side by side: sales, profit, cash and balance sheet.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const c=await secCompany(q,x,['10-K']);if(!c)return x.err('financials: no company named "'+cut(q,40)+'" was found at the SEC.');
  const h=await finGet('/api/sec/history?cik='+c.cik,x);if(!h||!h.ends||!h.ends.length)return x.err('financials: '+c.name+' has no annual figures at the SEC. Companies based outside the US file other forms.');
  const nar=secNarrow(x),keep=Math.min(nar?3:5,h.ends.length),from=h.ends.length-keep,W=nar?14:19,N=nar?8:11,SH={'Operating income':'Oper. income','Operating cash':'Oper. cash','Total assets':'Assets','Total liabilities':'Liabilities'};
  x.head(c.name+(c.ticker?' ('+c.ticker+')':'')+'  fiscal years');x.print(pad('',W)+h.ends.slice(from).map(e=>pad(e.slice(0,4),N)).join('')+(nar?'':'last yr'),'m');
  const m=(v,per)=>v==null?'':per?v.toFixed(2):secMoney(v).replace('$','').replace(/\.(\d)\d (?=[BT])/,'.$1 ').replace(' ','');
  for(const [k,tags,per] of FINROWS){const r=finRow(h,tags);if(!r)continue;const s=r.slice(from);x.print(pad(nar?(SH[k]||k):k,W)+s.map(v=>pad(m(v,per),N)).join('')+(nar?'':secPct(s[s.length-1],s[s.length-2])));if(k==='EPS, diluted'||k==='Operating cash')x.print('')}
  const rev=finRow(h,FINROWS[0][1]),ni=finRow(h,FINROWS[3][1]);if(rev&&ni){x.print('');x.print(pad('Net margin',W)+rev.slice(from).map((v,i)=>pad(v&&ni[from+i]!=null?(ni[from+i]/v*100).toFixed(1)+'%':'',N)).join(''))}
  x.mute('B is billions, M is millions.');x.mute('10k '+(c.ticker||q).toLowerCase()+' shows one year in detail.');x.src('SEC EDGAR')},{u:'financials <company>'});
C('company des',GFIN,'A company at a glance: what it is, its size, and where to read more.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const c=await secCompany(q,x,['10-K','10-Q']);if(!c)return x.err('company: no company named "'+cut(q,40)+'" was found at the SEC.');
  x.head(c.name+(c.ticker?' ('+c.ticker+')':''));const [h,p,w]=await Promise.all([finGet('/api/sec/history?cik='+c.cik,x).catch(e=>{if(e instanceof Int)throw e;return null}),c.ticker?finGet('/api/mkt/history?q='+encodeURIComponent(c.ticker)+'&range=1y',x).catch(e=>{if(e instanceof Int)throw e;return null}):null,
    getj('https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrlimit=1&gsrsearch='+encodeURIComponent(c.name.replace(/[,.]|\b(inc|corp|co|ltd|plc|llc|lp|holdings?|company|corporation|the)\b/gi,' ').replace(/\/[A-Z]+\/?/,' ').trim()+' company')+'&prop=extracts&exintro=1&explaintext=1&exsentences=2',x).catch(e=>{if(e instanceof Int)throw e;return null})]);
  const ex=w&&w.query&&w.query.pages&&w.query.pages[0]&&String(w.query.pages[0].extract||'').replace(/\s*\((?:[,;:]|[^)]*[\u0250-\u02ff\u0259])[^)]*\)/g,'').replace(/\s+/g,' ').trim();if(ex){x.print('');x.print(cut(ex,420));x.print('')}
  const nar=secNarrow(x),W=nar?12:19,cap=t=>t.replace(/\b\w+/g,v=>v.length<3?v:v[0]+v.slice(1).toLowerCase());let room=60;try{room=Math.max(20,cols()-W-1)}catch(e){}
  if(c.sic)x.kv('Industry',nar?cut(c.sic[0]+c.sic.slice(1).toLowerCase(),room):c.sic[0]+c.sic.slice(1).toLowerCase(),W);if(c.city||c.state)x.kv('Based in',[c.city&&cap(c.city),c.state&&cap(c.state)].filter(Boolean).join(', '),W);if(c.exchange)x.kv('Listed on',c.exchange,W);
  if(c.fye)x.kv(nar?'Year ends':'Fiscal year ends',SECMON[+c.fye.slice(0,2)-1][0].toUpperCase()+SECMON[+c.fye.slice(0,2)-1].slice(1)+' '+(+c.fye.slice(2)),W);
  if(p&&p.price!=null){if(nar){x.kv('Share price',finNum(p.price,2)+' '+p.currency,W);x.kv('In a year',finChg(p.price,p.points[0][1]),W)}else x.kv('Share price',finNum(p.price,2)+' '+p.currency+'   '+finChg(p.price,p.points[0][1])+' in a year',W);if(p.lo52!=null)x.kv('52 weeks',finNum(p.lo52,2)+' to '+finNum(p.hi52,2),W)}
  if(h&&h.shares&&p&&p.price!=null){if(nar){x.kv('Value',secMoney(h.shares.value*p.price),W);x.kv('Shares',secMoney(h.shares.value).replace('$',''),W)}else x.kv('Market value',secMoney(h.shares.value*p.price)+'  ('+secMoney(h.shares.value).replace('$','')+' shares)',W)}
  if(h&&h.ends&&h.ends.length){const y=h.ends.length-1,rev=finRow(h,FINROWS[0][1]),ni=finRow(h,FINROWS[3][1]);if(rev&&rev[y]!=null)x.kv('Revenue',secMoney(rev[y])+(nar?'':' in fiscal '+h.ends[y].slice(0,4))+(rev[y-1]?'  '+secPct(rev[y],rev[y-1]):''),W);if(ni&&ni[y]!=null)x.kv('Net income',secMoney(ni[y])+(ni[y-1]?'  '+secPct(ni[y],ni[y-1]):''),W);
    if(nar&&rev&&rev[y]!=null)x.kv('Fiscal year',h.ends[y].slice(0,4),W);
    if(ni&&ni[y]>0&&h.shares&&p&&p.price!=null)x.kv(nar?'P/E':'Price to earnings',(h.shares.value*p.price/ni[y]).toFixed(1)+(nar?'':'  on last fiscal year\'s profit'),W)}
  if(c.website)x.kv('Website',c.website,W);x.print('');const t=(c.ticker||q).toLowerCase();x.mute('More: financials '+t+', chart '+t+', 10q '+t);x.src('SEC EDGAR, Yahoo Finance, Wikipedia')},{u:'company <name or ticker>'});
const FINWB=[['NY.GDP.MKTP.CD','GDP',v=>secMoney(v)],['NY.GDP.MKTP.KD.ZG','GDP growth',v=>v.toFixed(1)+'%'],['NY.GDP.PCAP.CD','GDP per person',v=>'$'+Math.round(v).toLocaleString('en-US')],['FP.CPI.TOTL.ZG','Inflation',v=>v.toFixed(1)+'%'],['SL.UEM.TOTL.ZS','Unemployment',v=>v.toFixed(1)+'%'],['SP.POP.TOTL','Population',v=>secMoney(v).replace('$','')],['NE.TRD.GNFS.ZS','Trade, share of GDP',v=>v.toFixed(0)+'%'],['BN.CAB.XOKA.GD.ZS','Current account',v=>v.toFixed(1)+'% of GDP'],['GC.DOD.TOTL.GD.ZS','Government debt',v=>v.toFixed(0)+'% of GDP'],['FR.INR.LEND','Lending rate',v=>v.toFixed(1)+'%']];
C('econ ecst economy',GFIN,'A country\'s economy in numbers: size, growth, inflation, jobs.',async(a,x)=>{const q=a.join(' ').trim()||'us';let code=/^[a-z]{2,3}$/i.test(q)?q.toUpperCase():'';if(code==='UK')code='GB';
  if(!code){let list;try{list=await getj('https://api.worldbank.org/v2/country?format=json&per_page=320',x)}catch(e){if(e instanceof Int)throw e;list=null}
    const all=((list&&list[1])||[]).filter(c=>c.region&&c.region.id!=='NA'),lq=q.toLowerCase(),hit=all.find(c=>c.name.toLowerCase()===lq)||all.find(c=>c.name.toLowerCase().startsWith(lq))||all.find(c=>c.name.toLowerCase().includes(lq));if(!hit)return x.err('econ: no country named "'+cut(q,30)+'" was found.');code=hit.iso2Code}
  let j;try{j=await getj('https://api.worldbank.org/v2/country/'+encodeURIComponent(code)+'/indicator/'+FINWB.map(f=>f[0]).join(';')+'?source=2&format=json&per_page=60&mrnev=1',x)}catch(e){if(e instanceof Int)throw e;j=null}
  const rows=(j&&j[1])||[];if(!rows.length)return x.err('econ: nothing found for "'+cut(q,30)+'". Use a country name or its two-letter code.');
  x.head(rows[0].country.value);for(const [id,label,fmt] of FINWB){const r=rows.find(v=>v.indicator.id===id&&v.value!=null&&+v.date>=new Date().getFullYear()-6);if(r)x.print(pad(label,21)+pad(fmt(r.value),18)+r.date,'')}
  x.mute('Each line is the latest year the World Bank has.');x.src('World Bank')},{u:'econ <country>   example: econ japan'});
C('finance fin bloomberg',GFIN,'The finance commands, with the terminal code each one answers to.',(a,x)=>{x.head('Finance');
  for(const [n,d,r] of [['indices','world stock indices  (WEI)'],['movers','gainers, losers, most active  (MOV, MOST)'],['stock <name>','a quote','stock apple'],['chart <name> [1y]','price history as a chart  (GP, HP)','chart apple'],['dividends <name>','dividends, yield, splits  (DVD)','dividends coca cola'],['company <name>','a company at a glance  (DES)','company nvidia'],['financials <name>','five years side by side  (FA)','financials microsoft'],['10q <name>','latest quarterly report','10q apple'],['10k <name>','latest annual report','10k apple'],['8k <name>','what a company just announced','8k tesla'],['13f <manager>','what a fund holds  (OWN)','13f berkshire'],['insiders <name>','insider buys and sells','insiders apple'],['filings <name>','recent SEC filings  (CN)','filings ford'],['rates','Fed, Treasuries, mortgages  (BTMM)'],['rates history','a year of mortgage and Treasury rates','rates history'],['mortgage 800000','a monthly payment at today\'s rate','mortgage 800000 down 20%'],['currencies','major currencies  (FXC)'],['fx 100 usd eur','convert money','fx 100 usd eur'],['commodities','oil, metals, crops  (GLCO)'],['crypto <coin>','a coin\'s price','crypto bitcoin'],['econ <country>','an economy in numbers  (ECST)','econ japan']])x.row(n,d,r||n.split(' ')[0]);
  x.mute('Each also answers to its code: wei, mov, gp, dvd, des, fa, btmm, fxc, glco, ecst.')},{u:'finance'});

/* ---------- insiders, sports, mortgage, chargers, maps, music, interactions, delays, country ---------- */
/* Each source answers with no key. Scores, chargers and insider filings come through this site's own addresses
   (/api/sports, /api/ev, /api/sec in src/worker.js); the rest are asked from the browser, or through the relay. */
const GSP='sports',GMAP='maps',GMU='music';
const moreTime=(t,x,o)=>{const d=new Date(t);if(isNaN(d))return '';const f={weekday:'short',month:'short',day:'numeric',...(o||{})};if(!x.tty)f.timeZone='America/New_York';return d.toLocaleString('en-US',f)};
/* Where the reader is, asked of the browser only when a command needs it. Off the page there is no location to ask for. */
async function moreHere(x){if(!x.tty||HOSTED||typeof navigator==='undefined'||!navigator.geolocation)return null;x.mute('asking the browser for your location ...');
  try{const p=await new Promise((res,rej)=>{navigator.geolocation.getCurrentPosition(res,rej,{enableHighAccuracy:false,timeout:15000,maximumAge:300000});x.signal.addEventListener('abort',()=>rej(new Int()),{once:true})});return {lat:p.coords.latitude,lon:p.coords.longitude,name:'your location'}}catch(e){if(e instanceof Int)throw e;return null}}
/* A place from words: a US ZIP code, a street address, a landmark or a city. */
async function morePlace(q,x){q=String(q||'').trim();if(!q)return null;const al=NEARBY[q.toLowerCase()];if(al)q=al;
  if(/^\d{5}$/.test(q)){try{const j=await getj('https://api.zippopotam.us/us/'+q,x);const p=(j.places||[])[0];if(p)return {lat:+p.latitude,lon:+p.longitude,name:p['place name']+', '+p['state abbreviation']+' '+q}}catch(e){if(e instanceof Int)throw e}return null}
  let j;try{j=await getj('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en&q='+encodeURIComponent(q),x)}catch(e){if(e instanceof Int)throw e;j=null}
  const p=j&&j[0];if(!p)return null;const a=p.address||{},city=a.city||a.town||a.village||a.suburb||a.county||'',nm=[p.name&&p.name!==city?p.name:'',a.road&&p.name!==a.road&&!p.name?((a.house_number?a.house_number+' ':'')+a.road):'',city,a.state||'',a.country_code&&a.country_code!=='us'?a.country:''].filter(Boolean);
  return {lat:+p.lat,lon:+p.lon,name:cut([...new Set(nm)].join(', ')||String(p.display_name||q),60)}}
const moreMi=(a,b)=>{const R=Math.PI/180,la=a.lat*R,lb=b.lat*R,dl=(b.lon-a.lon)*R;return 3958.8*Math.acos(Math.min(1,Math.sin(la)*Math.sin(lb)+Math.cos(la)*Math.cos(lb)*Math.cos(dl)))};
const moreRoom=(x,used)=>{let c=80;if(x.tty){try{c=cols()}catch(e){}}return Math.max(16,c-used)};
const morePair=s=>{const m=/^(.+?)\s+(?:to|->|→)\s+(.+)$/i.exec(s.replace(/^from\s+/i,''));return m?[m[1].trim(),m[2].trim()]:null};

/* insider trades */
C('insiders insider own',GSEC,'Insider trades at a company: who bought or sold, how much, at what price.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const c=await secCompany(q,x,['10-K','10-Q']);if(!c)return x.err('insiders: no company named "'+cut(q,40)+'" was found at the SEC.');
  const j=await finGet('/api/sec/insiders?cik='+c.cik,x);if(!j)return x.err('insiders: nothing found for '+c.name+'.');
  x.head(c.name+(c.ticker?' ('+c.ticker+')':'')+'  insider trades');if(!j.filings.length){x.print('No trades by insiders in the company\'s latest filings.');x.src('SEC EDGAR, Form 4');return 0}
  const nar=secNarrow(x),nm=n=>{const p=String(n).split(/\s+/);return p.length>1?(p.slice(1).join(' ')+' '+p[0]).replace(/\b(\w)(\w*)/g,(m,f,r)=>f.toUpperCase()+r.toLowerCase()):n};let buy=0,sell=0,bn=0,sn=0;
  for(const f of j.filings){const who=nm(f.name);x.print(pad(dday(f.moves[0].date||f.filed),nar?14:15)+cut(who,nar?22:30)+(f.role&&!nar?'  '+cut(f.role,34):''));if(f.role&&nar)x.mute('  '+cut(f.role,34));
    for(const m of f.moves){if(m.code==='P'){buy+=m.value;bn++}if(m.code==='S'){sell+=m.value;sn++}
      if(nar)x.print('  '+({'exercised options':'exercised','withheld for tax':'tax withheld','returned to company':'returned'}[m.what]||m.what)+' '+num(Math.round(m.shares))+' sh'+(m.price?' at $'+m.price.toFixed(2):''),m.code==='P'||m.code==='S'?'':'m');else x.print(pad('',15)+pad(m.what,19)+pad(num(Math.round(m.shares))+' sh',15)+(m.price?'at $'+m.price.toFixed(2)+'  = '+secMoney(m.value):''),m.code==='P'||m.code==='S'?'':'m')}
    if(f.plan&&f.moves.some(m=>m.code==='S'))x.mute(pad('',nar?2:15)+'under a pre-set trading plan')}
  x.print('');x.kv('Open-market buys',bn?bn+', '+secMoney(buy):'none',18);x.kv('Open-market sales',sn?sn+', '+secMoney(sell):'none',18);
  x.mute('From the last '+j.looked+' insider filings. Grants, option exercises and tax withholding are pay, not a view on the stock.');x.src('SEC EDGAR, Form 4');return 0},{u:'insiders <company>   example: insiders apple'});

/* sports */
const SPORTS_NAMES='hawks celtics nets hornets bulls cavaliers cavs mavericks mavs nuggets pistons warriors rockets pacers clippers lakers grizzlies heat bucks timberwolves wolves pelicans knicks thunder magic 76ers sixers suns blazers kings spurs raptors jazz wizards cardinals falcons ravens bills panthers bears bengals browns cowboys broncos lions packers texans colts jaguars jags chiefs raiders chargers rams dolphins vikings patriots pats saints giants jets eagles steelers 49ers niners seahawks buccaneers bucs titans commanders diamondbacks dbacks braves orioles cubs reds guardians rockies tigers astros royals angels dodgers marlins brewers twins mets yankees athletics phillies pirates padres mariners rays rangers nationals nats ducks bruins sabres flames hurricanes canes blackhawks avalanche avs stars oilers wild canadiens habs predators preds devils islanders senators sens flyers penguins pens sharks kraken blues lightning bolts leafs canucks capitals caps mammoth'.split(' ');
const SPORTS_TWO=['red sox','white sox','blue jays','trail blazers','red wings','blue jackets','maple leafs','golden knights'];
/* A line that is only a team's name, such as "knicks" or "red sox", is read as "team knicks". */
function sportsIsTeam(words){const s=words.join(' ').toLowerCase().trim();if(!s||words.length>4)return false;const w=s.split(/\s+/),l1=w[w.length-1],l2=w.slice(-2).join(' ');return SPORTS_TWO.includes(l2)||(SPORTS_NAMES.includes(l1)&&(w.length===1||w.length<=3))}
function sportsRec(t){return t.w+'-'+t.l+(t.otl?'-'+t.otl:t.t&&t.t!=='0'?'-'+t.t:'')}
function sportsTable(x,tb,mine){x.print(tb.name,'m');const hasPts=tb.teams.some(t=>t.pts),hasGb=tb.teams.some(t=>t.gb);const nar=secNarrow(x);tb.teams.forEach((t,i)=>{x.print(pad(String(i+1),nar?3:4)+pad(cut(t.name,nar?13:15),nar?14:16)+pad(sportsRec(t),nar?9:10)+(hasPts?pad(t.pts+(nar?'':' pts'),nar?5:9):hasGb?pad(t.gb==='-'||t.gb==='0'?'':t.gb+(nar?'':' back'),nar?6:10):pad(t.pct,nar?6:7))+(t.streak||'')+(mine&&t.abbr===mine&&!nar?'  <':''),mine&&t.abbr!==mine?'m':'')})}
function sportsGame(x,g,me){const when=g.state==='pre'?moreTime(g.t,x,{hour:'numeric',minute:'2-digit'}):moreTime(g.t,x);
  if(me){const home=g.mine?g.mine==='home':g.home.abbr===me,us=home?g.home:g.away,them=home?g.away:g.home;
    if(g.state==='pre')return x.print(pad(when+(x.tty?'':' ET'),x.tty?23:27)+(home?'vs ':'at ')+them.name);
    return x.print(pad(when,13)+pad(g.state==='in'?'now':us.win?'W':them.win?'L':'T',4)+pad(us.score+'-'+them.score,9)+(home?'vs ':'at ')+them.name+(g.state==='in'?'  '+g.detail:/OT|SO/.test(g.detail)?'  '+g.detail.replace(/^Final\/?/,''):''))}
  if(g.state==='pre')return x.print(pad(g.away.abbr,5)+'at '+pad(g.home.abbr,6)+when+(x.tty?'':' ET'));
  x.print(pad(g.away.abbr,5)+pad(g.away.score,5)+pad(g.home.abbr,5)+pad(g.home.score,5)+(g.state==='in'?g.detail:g.detail+'  '+moreTime(g.t,x,{weekday:undefined})))}
C('team',GSP,'A team: record, place, last games and next games. NBA, NFL, MLB, NHL.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const j=await finGet('/api/sports/team?q='+encodeURIComponent(q),x);
  if(!j||!j.teams)return x.err('team: no team named "'+cut(q,30)+'" in the NBA, NFL, MLB or NHL. Use the team name, such as knicks or yankees.');
  j.teams.forEach((T,i)=>{if(i)x.print('');const t=T.team,ord=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');x.head(t.full+'  ('+T.league+')');
    x.print(sportsRec(t)+'   '+ord(T.place)+' in '+T.table.name);const ex=[(t.gb&&t.gb!=='-'&&t.gb!=='0'?t.gb+' games back':''),(t.pts?t.pts+' points':''),(t.streak?'streak '+t.streak:'')].filter(Boolean).join('   ');if(ex)x.print(ex);
    if(T.live.length){x.print('');x.print('Now','m');T.live.forEach(g=>sportsGame(x,g,t.abbr))}
    if(T.recent.length){x.print('');x.print('Last games','m');T.recent.slice().reverse().forEach(g=>sportsGame(x,g,t.abbr))}
    if(T.next.length){x.print('');x.print('Next','m');T.next.forEach(g=>sportsGame(x,g,t.abbr))}
    if(!T.recent.length&&!T.next.length&&!T.live.length)x.mute('No games in the last two weeks or the next one.');
    x.print('');sportsTable(x,T.table,t.abbr)});
  x.src('ESPN');return 0},{u:'team <name>   example: team knicks   (or only: knicks)'});
function sportsLeague(lg){return async(a,x)=>{const want=(a[0]||'').toLowerCase();if(want&&!/^(scores?|standings?|table|games)$/.test(want))return CM.team.fn([lg,...a],x);
  const j=await finGet('/api/sports/league?l='+lg,x);if(!j)return x.err(lg+': nothing to show right now.');x.head(j.league);
  if(!/^(standings?|table)$/.test(want)){if(j.games.length){j.games.forEach(g=>sportsGame(x,g,null))}else x.mute('No games in the last day or the next.');x.print('')}
  if(!/^(scores?|games)$/.test(want))j.tables.forEach((t,i)=>{if(i)x.print('');sportsTable(x,t,null)});
  x.src('ESPN');return 0}}
for(const [lg,d] of [['nba','NBA scores and standings.'],['nfl','NFL scores and standings.'],['mlb','MLB scores and standings.'],['nhl','NHL scores and standings.']])C(lg,GSP,d,sportsLeague(lg),{u:lg+' [scores|standings|<team>]'});

/* mortgage */
C('mortgage',GFIN,'The monthly payment on a home loan at today\'s average rate.',async(a,x)=>{const s=a.join(' ').toLowerCase().replace(/[$,]/g,'');const money=t=>{const m=/^(\d+(?:\.\d+)?)(k|m)?$/.exec(t);return m?+m[1]*(m[2]==='k'?1e3:m[2]==='m'?1e6:1):NaN};
  const w=s.split(/\s+/).filter(Boolean);let price=money(w[0]||''),down=0,years=30,rate=null;if(!(price>0))return usage(x);
  for(let i=1;i<w.length;i++){const t=w[i];let m;if(t==='down'&&w[i+1]){const d=w[++i];down=/%$/.test(d)?price*parseFloat(d)/100:money(d)||0}else if((m=/^(\d+(?:\.\d+)?)%$/.exec(t)))rate=+m[1];else if((m=/^(\d{1,2})(y|yr|yrs|years?)?$/.exec(t))&&+m[1]>=5&&+m[1]<=40)years=+m[1];else if(t==='at'&&w[i+1])rate=parseFloat(w[++i])}
  let src='';if(rate==null){const j=await finGet('/api/mkt/rates',x);const mg=j&&j.mortgage;if(!mg)return x.err('mortgage: today\'s rate could not be read. Give one: mortgage 800000 6.5%');rate=years<=20&&mg.r15?mg.r15:mg.r30;src=(years<=20&&mg.r15?'15':'30')+'-year average, week of '+mg.date}
  const loan=Math.max(0,price-down),pay=(L,r,y)=>{const i=r/1200,n=y*12;return i?L*i/(1-Math.pow(1+i,-n)):L/n},p=pay(loan,rate,years),usd=v=>'$'+Math.round(v).toLocaleString('en-US');
  x.head('Mortgage');x.kv('Loan',usd(loan)+(down?'  ('+usd(price)+' less '+usd(down)+' down)':''),15);x.kv('Rate',rate.toFixed(2)+'%'+(src?'  '+src:''),15);x.kv('Term',years+' years',15);x.print('');
  x.kv('Monthly',usd(p)+'  principal and interest',15);x.kv('Total interest',usd(p*years*12-loan),15);x.print('');
  for(const d of [-1,-0.5,0.5,1])if(rate+d>0)x.print(pad('at '+(rate+d).toFixed(2)+'%',15)+usd(pay(loan,rate+d,years))+' a month','m');
  x.mute('Taxes, insurance and fees are extra.');if(src)x.src('Freddie Mac');return 0},{u:'mortgage <price> [down <amount or %>] [years] [rate%]   example: mortgage 800000 down 20% 30'});

/* Tesla chargers */
C('tesla supercharger superchargers',GMAP,'Tesla Superchargers near a place: address, stalls and power.',async(a,x)=>{const w=a.filter(t=>!/^(charging|chargers?|superchargers?|stations?|near|in|at)$/i.test(t)),q=w.join(' ').trim();let path;
  if(/^\d{5}$/.test(q))path='zip='+q;else if(q)path='q='+encodeURIComponent(NEARBY[q.toLowerCase()]||q);else{const h=await moreHere(x);if(!h)return x.err('tesla: give a ZIP code or a city. Example: tesla charging 10014');path='lat='+h.lat.toFixed(4)+'&lon='+h.lon.toFixed(4)}
  const j=await finGet('/api/ev/tesla?'+path,x);if(!j||!j.sites||!j.sites.length)return x.err('tesla: no place found for "'+cut(q,30)+'". Use a city or a US ZIP code.');
  x.head('Tesla Superchargers near '+(j.place||'you'));
  for(const s of j.sites){const rm=moreRoom(x,10);x.print(pad(s.miles.toFixed(1)+' mi',9)+cut(s.at||s.name,Math.min(rm,40)));x.print(pad('',9)+cut(s.street,rm));x.print(pad('',9)+cut([s.city,s.state].filter(Boolean).join(', '),rm));x.print(pad('',9)+s.stalls+' stalls'+(s.kw?', up to '+s.kw+' kW':'')+(s.open?', open to other cars':''),'m');
    x.link('map','https://www.google.com/maps/search/?api=1&query='+s.lat+','+s.lon,pad('',9))}
  x.mute('Distances are straight lines.');x.src('supercharge.info');return 0},{u:'tesla charging [ZIP or city]   example: tesla charging 10014'});

/* maps */
C('zipcode postcode',GMAP,'A US ZIP code: its town, state and place on the map.',async(a,x)=>{const z=(a[0]||'').trim();if(!/^\d{5}$/.test(z))return usage(x);const p=await morePlace(z,x);if(!p)return x.err('zipcode: no US ZIP code '+z+' was found.');
  x.head(p.name);x.kv('coordinates',p.lat.toFixed(4)+', '+p.lon.toFixed(4));x.link('map','https://www.google.com/maps/search/?api=1&query='+p.lat+','+p.lon);x.mute('weather '+z+' and tesla charging '+z+' work too.');x.src('zippopotam.us');return 0},{u:'zipcode <five digits>   example: zipcode 10014'});
C('distance dist',GMAP,'How far apart two places are.',async(a,x)=>{const pr=morePair(a.join(' '));if(!pr)return usage(x);const A=await morePlace(pr[0],x),B=await morePlace(pr[1],x);if(!A||!B)return x.err('distance: no place found for "'+cut(!A?pr[0]:pr[1],30)+'".');
  const mi=moreMi(A,B),h=mi*1.609/800+0.6;x.head(A.name+' to '+B.name);x.kv('straight line',num(Math.round(mi))+' miles, '+num(Math.round(mi*1.609))+' km',15);if(mi>150)x.kv('by air','about '+Math.floor(h)+' h '+String(Math.round(h%1*60)).padStart(2,'0')+' min nonstop',15);
  x.mute('directions '+pr[0]+' to '+pr[1]+' gives the drive.');x.src('OpenStreetMap');return 0},{u:'distance <place> to <place>   example: distance nyc to cabo'});
C('directions route drive',GMAP,'Driving distance, time and turns between two places.',async(a,x)=>{const pr=morePair(a.join(' '));if(!pr)return usage(x);const A=await morePlace(pr[0],x),B=await morePlace(pr[1],x);if(!A||!B)return x.err('directions: no place found for "'+cut(!A?pr[0]:pr[1],30)+'".');
  if(moreMi(A,B)>3500)return x.err('directions: these are too far apart to drive. Try: distance '+pr[0]+' to '+pr[1]);
  let j;try{j=await getj('https://router.project-osrm.org/route/v1/driving/'+A.lon.toFixed(5)+','+A.lat.toFixed(5)+';'+B.lon.toFixed(5)+','+B.lat.toFixed(5)+'?overview=false&steps=true',x)}catch(e){if(e instanceof Int)throw e;j=null}
  const r=j&&j.routes&&j.routes[0];if(!r)return x.err('directions: no road route was found between these places.');
  const mi=m=>m/1609.34,dur=s=>{const m=Math.round(s/60);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min'},far=m=>mi(m)<0.1?Math.round(m*3.281/10)*10+' ft':mi(m).toFixed(mi(m)<10?1:0)+' mi';
  x.head(A.name+' to '+B.name);x.kv('drive',num(Math.round(mi(r.distance)*10)/10)+' miles',8);x.kv('time',dur(r.duration)+' with no traffic',8);x.print('');
  const steps=((r.legs[0]||{}).steps||[]).filter(s=>s.maneuver&&s.maneuver.type!=='arrive'&&s.distance>30&&(s.name||s.ref||/^(turn|depart|roundabout|rotary|end of road)$/.test(s.maneuver.type))),say=s=>{const m=s.maneuver,nm=s.name||s.ref||'',mod=(m.modifier||'').replace('slight ','slightly ').replace('sharp ','sharply ');
    switch(m.type){case 'depart':return 'Start on '+(nm||'the road');case 'turn':return 'Turn '+mod+(nm?' onto '+nm:'');case 'merge':return 'Merge'+(nm?' onto '+nm:'');case 'on ramp':return 'Take the ramp'+(nm?' to '+nm:'');case 'off ramp':return 'Take the exit'+(nm?' to '+nm:'');case 'fork':return 'Keep '+mod+(nm?' for '+nm:'');case 'roundabout':case 'rotary':return 'At the roundabout take exit '+(m.exit||'')+(nm?' onto '+nm:'');case 'end of road':return 'At the end of the road turn '+mod+(nm?' onto '+nm:'');case 'new name':case 'continue':return 'Continue'+(nm?' on '+nm:'');default:return nm?'Follow '+nm:''}};
  /* The long stretches tell the route; a drive of many small turns is trimmed to its longest ones, kept in order. */
  let keep=steps.map((s,i)=>({i,s,t:say(s)})).filter(k=>k.t);if(keep.length>12){const top=new Set(keep.slice().sort((p,q)=>q.s.distance-p.s.distance).slice(0,12).map(k=>k.i));keep=keep.filter(k=>top.has(k.i))}
  const rm=moreRoom(x,10);keep.forEach(k=>x.print(pad(far(k.s.distance),9)+cut(k.t.replace(/Expressway/g,rm<40?'Expy':'Expressway').replace(/Parkway/g,rm<40?'Pkwy':'Parkway').replace(/slightly /g,rm<40?'':'slightly '),rm)));if(steps.length>keep.length)x.mute('The '+(steps.length-keep.length)+' shortest turns are left out.');
  x.link('open in maps','https://www.google.com/maps/dir/?api=1&origin='+A.lat+','+A.lon+'&destination='+B.lat+','+B.lon);x.src('OpenStreetMap, OSRM');return 0},{u:'directions <place> to <place>   example: directions soho nyc to jfk airport'});
C('near nearby',GMAP,'Places of a kind near a ZIP code, a city or you.',async(a,x)=>{const s=a.join(' ').trim();if(!s)return usage(x);let what=s,where='';let m=/^(.+?)\s+(?:in|near|around|at)\s+(.+)$/i.exec(s);if(m){what=m[1];where=m[2]}else if((m=/^(.+?)\s+(\d{5})$/.exec(s))){what=m[1];where=m[2]}
  what=what.replace(/^(a|an|the|some)\s+/i,'');let c=where?await morePlace(where,x):await moreHere(x);if(!c)return x.err(where?'near: no place found for "'+cut(where,30)+'".':'near: say where. Example: near coffee 10014');
  const kind={coffee:'cafe',cafes:'cafe',gas:'gas station',food:'restaurant',restaurants:'restaurant',groceries:'supermarket',grocery:'supermarket',drugstore:'pharmacy',atms:'atm',bars:'bar',hotels:'hotel',parks:'park',gyms:'gym',banks:'bank'}[what.toLowerCase()]||what;
  let l=[];for(const d of [0.012,0.04,0.15]){if(d>0.02)await x.sleep(1100);let j;try{j=await getj('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=30&addressdetails=1&accept-language=en&bounded=1&viewbox='+(c.lon-d*1.3).toFixed(4)+','+(c.lat+d).toFixed(4)+','+(c.lon+d*1.3).toFixed(4)+','+(c.lat-d).toFixed(4)+'&q='+encodeURIComponent(kind),x)}catch(e){if(e instanceof Int)throw e;j=null}
    l=(j||[]).filter(p=>p.name).map(p=>({p,mi:moreMi(c,{lat:+p.lat,lon:+p.lon})})).sort((p,q)=>p.mi-q.mi);if(l.length>=3)break}
  if(!l.length)return x.print('Nothing named or tagged "'+cut(what,30)+'" was found near '+c.name+'.');
  x.head(what[0].toUpperCase()+what.slice(1)+' near '+c.name);const seen=new Set();for(const {p,mi} of l){const ad=p.address||{},st=[(ad.house_number?ad.house_number+' ':'')+(ad.road||''),ad.neighbourhood||ad.suburb||''].filter(t=>t.trim()).join(', '),k=p.name+'|'+st;if(seen.has(k)||seen.size>=10)continue;seen.add(k);
    x.print(pad(mi<0.1?Math.round(mi*5280/10)*10+' ft':mi.toFixed(1)+' mi',9)+cut(p.name,moreRoom(x,10)));if(st)x.mute(pad('',9)+cut(st,moreRoom(x,10)))}
  x.mute('From the open map, which lists what its volunteers have added.');x.src('OpenStreetMap');return 0},{u:'near <what> <ZIP or place>   example: near coffee 10014'});

/* music */
const muGet=(q,x)=>rj('https://api.deezer.com/'+q,x),muLen=sec=>{const s=Math.round(sec||0);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},muYear=d=>String(d||'').slice(0,4),muList=j=>(j&&Array.isArray(j.data)?j.data:[]);
C('artist band',GMU,'A musician or band: who they are, albums and best-known songs.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const ar=muList(await muGet('search/artist?limit=1&q='+encodeURIComponent(q),x))[0];if(!ar)return x.err('artist: no artist named "'+cut(q,40)+'" was found.');
  const quiet=p=>p.catch(e=>{if(e instanceof Int)throw e;return null});
  const [so,al,wk]=await Promise.all([quiet(muGet('artist/'+ar.id+'/top?limit=6',x)),quiet(muGet('artist/'+ar.id+'/albums?limit=100',x)),
    quiet(getj('https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&titles='+encodeURIComponent(ar.name)+'|'+encodeURIComponent(ar.name+' (band)')+'|'+encodeURIComponent(ar.name+' (musician)')+'|'+encodeURIComponent(ar.name+' (singer)')+'&prop=extracts|pageprops&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=2',x))]);
  x.head(ar.name);const pgs=((wk&&wk.query&&wk.query.pages)||[]).filter(p=>p.extract&&!p.missing&&!(p.pageprops&&'disambiguation' in p.pageprops)),MU=/band|singer|musician|rapper|songwriter|group|duo|composer|DJ|producer/i,pg=pgs.find(p=>/\((band|musician|singer)\)$/.test(p.title)&&MU.test(p.extract))||pgs.find(p=>MU.test(p.extract)),ex=pg&&String(pg.extract).replace(/\s*\((?:[,;:]|[^)]*[\u0250-\u02ff\u0259])[^)]*\)/g,'').replace(/\s+/g,' ').trim();
  if(ex){x.print(cut(ex,380));x.print('')}
  const songs=muList(so);if(songs.length){x.print('Best known','m');songs.forEach(t=>x.print(pad(cut(t.title,34),36)+cut((t.album||{}).title||'',30)))}
  const seen=new Set(),albums=muList(al).filter(r=>r.record_type==='album').sort((p,q)=>String(p.release_date).localeCompare(String(q.release_date))).filter(r=>{const k=r.title.replace(/\s*[\(\[].*$/,'').toLowerCase();if(seen.has(k))return false;seen.add(k);return true});
  if(albums.length){x.print('');x.print('Albums','m');albums.slice(-14).forEach(r=>x.print(pad(muYear(r.release_date),6)+cut(r.title,50)))}
  if(ar.link)x.link('listen',ar.link);x.mute('album <name> lists the tracks. song <name> finds a song.');x.src('Deezer catalog, Wikipedia');return 0},{u:'artist <name>   example: artist radiohead'});
C('album',GMU,'An album: artist, year and track list.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const f=muList(await muGet('search/album?limit=5&q='+encodeURIComponent(q),x)),hit=f.find(r=>r.record_type==='album')||f[0];if(!hit)return x.err('album: no album named "'+cut(q,40)+'" was found.');
  const al=await muGet('album/'+hit.id,x),tr=muList(al.tracks);x.head(al.title||hit.title);x.kv('artist',(al.artist||hit.artist||{}).name||'',8);if(al.release_date)x.kv('year',muYear(al.release_date),8);const g=muList(al.genres).map(v=>v.name).slice(0,2).join(', ');if(g)x.kv('genre',g,8);if(al.label)x.kv('label',cut(al.label,40),8);
  if(tr.length)x.kv('length',Math.round((al.duration||0)/60)+' min, '+(al.nb_tracks||tr.length)+' tracks',8);x.print('');
  tr.slice(0,40).forEach((r,i)=>x.print(pad(String(i+1),4)+pad(cut(r.title,40),42)+muLen(r.duration)));if(tr.length>40)x.mute('and '+(tr.length-40)+' more');
  if(al.link)x.link('listen',al.link);x.src('Deezer catalog');return 0},{u:'album <name>   example: album ok computer'});
C('song track',GMU,'A song: artist, album, length and a 30-second preview.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);const l=muList(await muGet('search/track?limit=8&q='+encodeURIComponent(q),x));if(!l.length)return x.err('song: no song named "'+cut(q,40)+'" was found.');
  const s=l[0];let yr='';try{const al=await muGet('album/'+s.album.id,x);yr=muYear(al.release_date)}catch(e){if(e instanceof Int)throw e}
  x.head(s.title);x.kv('artist',(s.artist||{}).name||'',8);x.kv('album',cut((s.album||{}).title||'',56),8);if(yr)x.kv('year',yr,8);x.kv('length',muLen(s.duration),8);
  if(s.preview)x.link('play a 30-second preview',s.preview);if(s.link)x.link('listen',s.link);
  const rest=l.slice(1).filter(r=>(r.artist||{}).name!==(s.artist||{}).name||r.title!==s.title).slice(0,4);if(rest.length){x.print('');x.print('Also','m');rest.forEach(r=>x.print(pad(cut(r.title,26),28)+cut((r.artist||{}).name||'',28),'m'))}
  x.src('Deezer catalog');return 0},{u:'song <name>   example: song creep radiohead'});

/* medicines taken together */
C('interactions interaction',GHS,'What two medicines\' official labels say about taking them together.',async(a,x)=>{const s=a.join(' ').replace(/\b(and|with|\+|vs)\b/gi,' ').replace(/["\\]/g,'').trim().split(/\s*,\s*|\s+/).filter(Boolean);if(s.length<2)return usage(x);const names=s.length===2?s:[s.slice(0,Math.ceil(s.length/2)).join(' '),s.slice(Math.ceil(s.length/2)).join(' ')];
  const lab=async n=>{let j;try{j=await getj('https://api.fda.gov/drug/label.json?search=(openfda.brand_name:"'+encodeURIComponent(n)+'"+openfda.generic_name:"'+encodeURIComponent(n)+'")&limit=8',x,{max:9e6})}catch(e){if(e instanceof Int)throw e;return null}
    const R=(j&&j.results)||[],lc=n.toLowerCase(),bn=r=>String(((r.openfda||{}).brand_name||[''])[0]).toLowerCase(),gn=r=>String(((r.openfda||{}).generic_name||[''])[0]).toLowerCase(),sec=r=>['drug_interactions','warnings','warnings_and_cautions','do_not_use','ask_doctor','ask_doctor_or_pharmacist','boxed_warning','contraindications'].map(k=>r[k]?plain(Array.isArray(r[k])?r[k].join(' '):r[k]):'').join(' ');
    /* the label with the most to say: prescription labels carry a full interactions section */
    const d=R.filter(r=>bn(r)===lc||gn(r)===lc).sort((p,q)=>sec(q).length-sec(p).length)[0]||R.slice().sort((p,q)=>sec(q).length-sec(p).length)[0];if(!d)return null;const o=d.openfda||{};
    return {asked:n,brand:(o.brand_name||[n])[0],generic:String((o.generic_name||[n])[0]).toLowerCase(),cls:[...(o.pharm_class_epc||[]),...(o.pharm_class_moa||[])].map(c=>String(c).replace(/\s*\[(EPC|MoA)\]/i,'').toLowerCase()),text:sec(d)}};
  const A=await lab(names[0]),B=await lab(names[1]);if(!A||!B)return x.err('interactions: no label found for "'+cut(!A?names[0]:names[1],30)+'". Use brand or generic names, such as advil and warfarin.');
  /* Words that stand for a medicine in another label: its names, and plain names for its class. */
  const CLS=[[/nonsteroidal anti-inflammatory|ibuprofen|naproxen|aspirin|diclofenac|celecoxib|ketorolac|meloxicam/,['nsaid','nonsteroidal anti-inflammatory','non-steroidal anti-inflammatory']],[/vitamin k antagonist|warfarin|factor xa|thrombin inhibitor|apixaban|rivaroxaban|dabigatran|heparin|anticoagulant/,['anticoagulant','blood thinn','warfarin']],[/serotonin reuptake|sertraline|fluoxetine|escitalopram|citalopram|paroxetine|venlafaxine|duloxetine/,['ssri','snri','serotonin reuptake','serotonergic','antidepressant']],[/monoamine oxidase/,['maoi','monoamine oxidase']],[/opioid/,['opioid','narcotic']],[/benzodiazepine/,['benzodiazepine','sedative','tranquilizer']],[/hmg-coa|statin/,['statin','hmg-coa']],[/angiotensin converting|angiotensin 2 receptor|lisinopril|losartan/,['ace inhibitor','angiotensin','blood pressure']],[/diuretic/,['diuretic','water pill']],[/corticosteroid/,['steroid','corticosteroid']],[/platelet aggregation inhibitor|clopidogrel/,['antiplatelet','platelet']]];
  const terms=d=>{const t=new Set([d.generic.split(/[ ,;]/)[0],d.brand.toLowerCase(),d.asked.toLowerCase()]);const hay=d.generic+' '+d.cls.join(' ');for(const [re,ws] of CLS)if(re.test(hay))ws.forEach(w=>t.add(w));return [...t].filter(w=>w&&w.length>2)};
  /* A sentence that names the other medicine; a long run of label text is cut to the part around the name. */
  const find=(from,about)=>{const ts=terms(about),out=[];for(const sen of from.text.split(/(?<=[.;])\s+(?=[A-Z0-9•])/)){const l=sen.toLowerCase(),t=ts.find(v=>l.includes(v));if(!t||sen.length<=25)continue;let cutout=sen;if(sen.length>420){const k=l.indexOf(t),a0=Math.max(0,sen.lastIndexOf(' ',Math.max(0,k-180))),b0=Math.min(sen.length,k+240);cutout=(a0>0?'… ':'')+sen.slice(a0,b0).trim()+(b0<sen.length?' …':'')}if(!out.includes(cutout))out.push(cutout);if(out.length>=3)break}return out};
  const ab=find(A,B),ba=find(B,A);x.head(A.brand+' ('+A.generic+') with '+B.brand+' ('+B.generic+')');
  if(!ab.length&&!ba.length){x.print('Neither official label names the other medicine or its class.');x.print('That is not a finding that they are safe together: labels do not list every combination. Ask a pharmacist.')}
  else{if(ab.length){x.print('');x.print('The '+A.brand+' label says','m');ab.forEach(t=>x.print('- '+cut(t,420)))}if(ba.length){x.print('');x.print('The '+B.brand+' label says','m');ba.forEach(t=>x.print('- '+cut(t,420)))}}
  x.print('');x.mute(HNOTE);x.src('openFDA drug labels (US Food and Drug Administration)');return 0},{u:'interactions <medicine> <medicine>   example: interactions advil warfarin'});

/* airport delays */
C('delays delay',GTR,'Delays, ground stops and closures at US airports right now.',async(a,x)=>{const ap=(a[0]||'').toUpperCase().replace(/[^A-Z]/g,'').replace(/^K(?=[A-Z]{3}$)/,'');const t=await rj('https://nasstatus.faa.gov/api/airport-status-information',x,true);
  const tag=(s,n)=>{const m=new RegExp('<'+n+'>([\\s\\S]*?)</'+n+'>').exec(s);return m?plain(m[1]):''},rows=[];
  for(const m of String(t).matchAll(/<Delay_type>([\s\S]*?)<\/Delay_type>/g)){const kind=tag(m[1],'Name');for(const b of m[1].matchAll(/<(Airport|Ground_Delay|Program|Delay)>([\s\S]*?)<\/\1>/g)){const s=b[2],code=tag(s,'ARPT');if(!code)continue;const reason=tag(s,'Reason');
    if(/closure/i.test(kind)){if(/NON SKED|TRANSIENT|GA ACFT|VTOL|PPR/i.test(reason))continue;rows.push([code,'closed',[tag(s,'Start')&&'from '+tag(s,'Start'),tag(s,'Reopen')&&'reopens '+tag(s,'Reopen')].filter(Boolean).join(', ')])}
    else if(/ground stop/i.test(kind))rows.push([code,'ground stop',cut(reason,40)+(tag(s,'End_Time')?', until '+tag(s,'End_Time'):'')]);
    else if(/ground delay/i.test(kind))rows.push([code,'ground delay','average '+tag(s,'Avg')+(tag(s,'Max')?', up to '+tag(s,'Max'):'')+', '+cut(reason,36)]);
    else{const ad=/<Arrival_Departure[^>]*Type="(\w+)"/.exec(s);rows.push([code,(ad?ad[1].toLowerCase()+' ':'')+'delay',[tag(s,'Min'),tag(s,'Max')].filter(Boolean).join(' to ')+(reason?', '+cut(reason,36):'')])}}}
  const when=tag(t,'Update_Time');if(ap){const mine=rows.filter(r=>r[0]===ap);x.head(ap+' airport');if(!mine.length)x.print('No delays, ground stops or closures reported.');else mine.forEach(r=>x.print(pad(r[1],22)+r[2]))}
  else{x.head('US airport delays');if(!rows.length)x.print('No delays, ground stops or closures reported.');else rows.slice(0,30).forEach(r=>x.print(pad(r[0],6)+pad(r[1],20)+cut(r[2],60)))}
  if(when)x.mute('as of '+when.replace(/ \d{4} GMT$/,' GMT'));x.src('Federal Aviation Administration');return 0},{u:'delays [airport code]   example: delays jfk'});

/* a country at a glance */
C('country',GTR,'A country for a traveler: capital, money, language, plugs, driving side.',async(a,x)=>{const q=a.join(' ').trim();if(!q)return usage(x);let code=/^[a-z]{2}$/i.test(q)?q.toUpperCase():'';if(code==='UK')code='GB';
  if(!code){const fix={usa:'United States',america:'United States',uk:'United Kingdom',britain:'United Kingdom',england:'United Kingdom',korea:'Korea, Rep.','south korea':'Korea, Rep.',russia:'Russian Federation',egypt:'Egypt, Arab Rep.',turkey:'Turkiye',uae:'United Arab Emirates',bahamas:'Bahamas, The',vietnam:'Viet Nam'}[q.toLowerCase()]||q;let list;try{list=await getj('https://api.worldbank.org/v2/country?format=json&per_page=320',x)}catch(e){if(e instanceof Int)throw e;list=null}
    const all=((list&&list[1])||[]).filter(c=>c.region&&c.region.id!=='NA'),lq=fix.toLowerCase(),hit=all.find(c=>c.name.toLowerCase()===lq)||all.find(c=>c.name.toLowerCase().startsWith(lq))||all.find(c=>c.name.toLowerCase().includes(lq));if(!hit)return x.err('country: no country named "'+cut(q,30)+'" was found.');code=hit.iso2Code}
  const sp='SELECT ?cLabel ?capLabel ?pop ?curLabel ?curCode ?langLabel ?call ?sideLabel ?plugLabel ?volt ?tldLabel WHERE{?c wdt:P297 "'+code+'". OPTIONAL{?c wdt:P36 ?cap} OPTIONAL{?c wdt:P1082 ?pop} OPTIONAL{?c wdt:P38 ?cur. OPTIONAL{?cur wdt:P498 ?curCode}} OPTIONAL{?c wdt:P37 ?lang} OPTIONAL{?c wdt:P474 ?call} OPTIONAL{?c wdt:P1622 ?side} OPTIONAL{?c wdt:P2853 ?plug} OPTIONAL{?c wdt:P2436 ?volt} OPTIONAL{?c wdt:P78 ?tld} SERVICE wikibase:label{bd:serviceParam wikibase:language "en"}} LIMIT 400';
  let j;try{j=await getj('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(sp),x,{headers:{accept:'application/sparql-results+json'}})}catch(e){if(e instanceof Int)throw e;j=null}
  const B=(j&&j.results&&j.results.bindings)||[];if(!B.length)return x.err('country: nothing found for "'+cut(q,30)+'". Use a country name or its two-letter code.');
  const set=k=>[...new Set(B.map(b=>b[k]&&b[k].value).filter(v=>v&&!/^Q\d+$/.test(v)))],one=k=>set(k)[0]||'',W=13;x.head(one('cLabel'));
  if(one('capLabel'))x.kv('Capital',set('capLabel').slice(0,2).join(', '),W);const pop=Math.max(0,...set('pop').map(Number).filter(isFinite));if(pop)x.kv('Population',secMoney(pop).replace('$',''),W);
  const cur=[...new Map(B.filter(b=>b.curLabel&&b.curCode).map(b=>[b.curCode.value,b.curLabel.value])).entries()];
  if(cur.length){let rate='';if(cur[0][0]!=='USD'){try{const f=await getj('https://api.frankfurter.dev/v1/latest?base=USD&symbols='+cur[0][0],x);const r=f&&f.rates&&f.rates[cur[0][0]];if(r)rate='   $1 = '+finNum(r)+' '+cur[0][0]}catch(e){if(e instanceof Int)throw e}}x.kv('Money',cur.slice(0,2).map(c=>c[1]+' ('+c[0]+')').join(', ')+rate,W)}
  if(set('langLabel').length)x.kv('Language',set('langLabel').slice(0,4).join(', '),W);if(one('call'))x.kv('Calling code',one('call'),W);if(one('sideLabel'))x.kv('Drives on','the '+one('sideLabel'),W);
  const plugs=set('plugLabel').map(p=>p.replace(/^(AC power plugs and sockets: |plug )/i,'')).slice(0,5);if(plugs.length)x.kv('Plugs',plugs.join(', ')+(set('volt').length?'   '+set('volt').map(v=>Math.round(+v)).filter(Boolean).slice(0,2).join(' / ')+' V':''),W);if(one('tldLabel'))x.kv('Web ending',one('tldLabel'),W);
  x.print('');const nm=one('cLabel').toLowerCase();x.mute('More: advisory '+nm+', holidays '+nm+', econ '+nm+(one('capLabel')?', weather '+one('capLabel').toLowerCase():''));x.src('Wikidata, World Bank'+(cur.length&&cur[0][0]!=='USD'?', European Central Bank':''));return 0},{u:'country <name>   example: country japan'});
