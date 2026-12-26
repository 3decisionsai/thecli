
/* ---------- machines: switch the terminal's look-alike profile ---------- */
/* A machine is a profile: its prompt, home folder, system name and familiar command names.
   Every command still runs in the browser tab. To add one, add an entry to MACH. */
const MACH={
  cli:{label:'thecli',desc:'the default thecli prompt',uname:'thecli',os:null,alias:{}},
  linux:{label:'Linux',desc:'bash prompt, Linux names',uname:'Linux thecli 6.8.0-web x86_64 GNU/Linux',os:'Linux profile (bash)',
    alias:{ifconfig:'myip',lsb_release:'neofetch',hostnamectl:'neofetch',lscpu:'cpu',nproc:'cpu',xclip:'copy','xdg-open':'echo In a real Linux terminal, xdg-open opens a file or address in its default app.'}},
  mac:{label:'macOS',desc:'zsh prompt, Mac names, /Users home',uname:'Darwin thecli 25.0.0 arm64',os:'macOS profile (zsh)',
    alias:{pbcopy:'copy',sw_vers:'neofetch',system_profiler:'neofetch',ifconfig:'myip',sysctl:'cpu',networkQuality:'speedtest',open:'echo In a real Mac terminal, open launches a file, folder or app.',pbpaste:'echo In a real Mac terminal, pbpaste prints the clipboard.'}},
  windows:{label:'Windows',desc:'PowerShell prompt, dir, cls, Get-ChildItem',uname:'Microsoft Windows thecli 10.0 web',os:'Windows profile (PowerShell)',
    alias:{dir:'ls -l',cls:'clear',type:'cat',copy:'cp',move:'mv',del:'rm',erase:'rm',ren:'mv',md:'mkdir',rd:'rmdir',ipconfig:'myip',tasklist:'ps',findstr:'grep',where:'which',ver:'uname -a',systeminfo:'neofetch',tracert:'traceroute',more:'less',
      'Get-ChildItem':'ls -l',gci:'ls -l','Get-Content':'cat',gc:'cat','Get-Date':'date','Get-Location':'pwd',gl:'pwd','Get-Process':'ps',gps:'ps','Set-Location':'cd',sl:'cd',chdir:'cd','Clear-Host':'clear','Write-Output':'echo','Write-Host':'echo','Select-String':'grep',sls:'grep','Get-Help':'help','Get-Command':'help',gcm:'which','Test-Connection':'ping','Resolve-DnsName':'nslookup','Invoke-WebRequest':'curl',iwr:'curl','Invoke-RestMethod':'curl',irm:'curl','Get-History':'history','Get-ComputerInfo':'neofetch','Get-FileHash':'sha256sum','Measure-Object':'wc','Sort-Object':'sort','Get-Unique':'uniq','New-Guid':'uuidgen','Set-Clipboard':'copy','Remove-Item':'rm','Copy-Item':'cp','Move-Item':'mv','New-Item':'touch'}}};
S.machine='cli';
const winPath=p=>'C:'+p.replace(/^\/home\/guest/,'/Users/guest').replace(/\//g,'\\');
const showPath=p=>S.machine==='windows'?winPath(p):p;
function basePS(){const m=S.machine,p=S.env.PWD,h=S.env.HOME,short=p===h?'~':p.startsWith(h+'/')?'~'+p.slice(h.length):p;
  return m==='vm'?(typeof TABS!=='undefined'&&TABS[CUR].n>1?'linux '+TABS[CUR].n+' # ':'linux # '):m==='linux'?'guest@thecli:'+short+'$ ':m==='mac'?'guest@thecli '+(p===h?'~':p.split('/').pop()||'/')+' % ':m==='windows'?'PS '+winPath(p)+'> ':'cli $ '}
function machAlias(name){const a=MACH[S.machine].alias;if(S.machine==='windows'){const k=Object.keys(a).find(k=>k.toLowerCase()===name.toLowerCase());return k?a[k]:null}return Object.prototype.hasOwnProperty.call(a,name)?a[name]:null}
function setMachine(m){const home=FS.home?FS.home.guest:FS.Users.guest,rel=S.env.PWD.replace(/^\/(home|Users)\/guest/,'~');
  if(m==='mac'){FS.Users={guest:home};delete FS.home;S.env.HOME='/Users/guest';S.env.SHELL='/bin/zsh'}else{FS.home={guest:home};delete FS.Users;S.env.HOME='/home/guest';S.env.SHELL=m==='windows'?'powershell':m==='linux'?'/bin/bash':'/bin/cli'}
  S.env.PWD=rel.startsWith('~')?S.env.HOME+rel.slice(1):rel;delete S.env.OLDPWD;S.machine=m;if(!S.reader)setPS(basePS())}
C('machine machines','system views','Switch the terminal between machine profiles.',async(a,x)=>{const m=(a[0]||'').toLowerCase().replace(/^(linux-vm|linuxvm|real|v86|vm86|alpine|busybox)$/,'vm').replace(/^(macos|osx|darwin|zsh)$/,'mac').replace(/^(win|powershell|pwsh|cmd|ps)$/,'windows').replace(/^(bash|ubuntu|debian)$/,'linux').replace(/^(default|thecli)$/,'cli');
  
  if(!m){x.head('machines');for(const k of Object.keys(MACH))x.row('machine '+k,MACH[k].desc+(k===S.machine?'  (current)':''),'machine '+k);x.row('machine node','about the Node box: real npm, npx and node','machine node');x.print('');return 0}
  if(!MACH[m])return x.err('machine: choose one of '+Object.keys(MACH).join(', ')+', node');
  if(m==='vm')return x.run(['linux']);
  setMachine(m);x.print('machine: '+MACH[m].label+(MACH[m].os?' profile':''));
  },{u:'machine [cli|linux|mac|windows|vm|node]'});
