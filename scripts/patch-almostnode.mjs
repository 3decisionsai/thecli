// Run once on the freshly built almostnode 0.2.14 bundle (site/node/NOTICE.txt).
// Stop on a different build instead of silently patching the wrong code.
import { inspect } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';

const path = new URL('../site/node/almostnode.js', import.meta.url);
let bundle = readFileSync(path, 'utf8');
function replaceOnce(before, after) {
  const parts = bundle.split(before);
  if (parts.length !== 2) throw new Error('Expected one copy of ' + before);
  bundle = parts.join(after);
}

// npm also lists optional dependencies in dependencies. With includeOptional
// off, exclude the duplicates or TypeScript downloads every native build.
replaceOnce('Object.assign(m,p.dependencies),l.includeOptional&&p.optionalDependencies&&Object.assign(m,p.optionalDependencies);',
  'Object.assign(m,p.dependencies);if(p.optionalDependencies){if(l.includeOptional)Object.assign(m,p.optionalDependencies);else for(const key of Object.keys(p.optionalDependencies))delete m[key]}');

// A trailing slash bypasses Node's built-in of the same name, but still
// selects the npm package's main entry (e.g. string_decoder/ and punycode/).
replaceOnce('if(h===c){let y;typeof d.browser', 'if(h===c||h+"/"===c){let y;typeof d.browser');

// Leave the compatibility code readable and independently testable.
replaceOnce('let u=await s.getPackageManifest(e),h=Object.keys(u.versions)',
  'let [target,range]=registrySpec(e,t);t=range;let u=await s.getPackageManifest(target),h=Object.keys(u.versions)');
replaceOnce('if(e==="module")return{...jT,createRequire:',
  'if(e==="module")return{...jT,...moduleLookup(resolveModule,Cr),createRequire:');
// Version ranges with one or two parts (^4, ~7.9, >=2) match the way npm matches them.
replaceOnce('function rp(e,t){let r=dc(e);',
  'function rp(e,t){{const m=/^\\s*([\\^~])\\s*v?(\\d+)(?:\\.(\\d+|[xX*]))?(?:\\.([xX*]))?\\s*$/.exec(t);if(m){const R=dc(e);if(!R||R.prerelease)return!1;const M=+m[2],h=m[3]!==undefined&&/^\\d+$/.test(m[3]);if(!h)return R.major===M;const N=+m[3];if(m[1]==="~")return R.major===M&&R.minor===N;return M===0?R.major===0&&R.minor===N:R.major===M&&R.minor>=N}t=t.replace(/([<>=]\\s*)v?(\\d+)(?=\\s|$)/g,"$1$2.0.0").replace(/([<>=]\\s*)v?(\\d+\\.\\d+)(?=\\s|$)/g,"$1$2.0")}let r=dc(e);');

// The install is flat: one version per package name. When two ranges clash, the newer version wins.
replaceOnce('if(a.has(e)){let u=a.get(e);return rp(u.version,t),void 0}',
  'if(a.has(e)){let u0=a.get(e);if(t==="latest"||t==="*"||rp(u0.version,t))return;try{let m0=await s.getPackageManifest(e),y0=nue(Object.keys(m0.versions),t);if(!y0||nr(y0,u0.version)<=0)return}catch{return}}');

// require('.') and require('..') mean the folder's index file.
replaceOnce('resolveModule=(e,t)=>{if(e.startsWith("node:")&&(e=e.slice(5)),',
  'resolveModule=(e,t)=>{if(e==="."||e==="..")e+="/";if(e.startsWith("node:")&&(e=e.slice(5)),');
replaceOnce('require=e=>{if(e.startsWith("node:")&&(e=e.slice(5)),e==="fs")return fsShim;',
  'require=e=>{if(e==="."||e==="..")e+="/";if(e.startsWith("node:")&&(e=e.slice(5)),e==="fs")return fsShim;');

// process.emitWarning exists (graceful-fs and fs-extra call it while loading).
replaceOnce('nextTick(a,...o){queueMicrotask(()=>a(...o))},stdout:m0(',
  'emitWarning(){},nextTick(a,...o){queueMicrotask(()=>a(...o))},stdout:m0(');

// A node run that the page can stop (it passes a signal) used to wait for Ctrl+C whenever the script
// had not exited by itself. It now ends when its child processes, and the timers, intervals and web
// requests counted by engine.js (globalThis.__tcp), are finished and it has been quiet for 250 ms.
replaceOnce('if(o.length>0||l.length>0)return await new Promise(S=>setTimeout(S,0)),{stdout:o,stderr:l,exitCode:c?u:0};let b=S=>',
  'if(!ws&&(o.length>0||l.length>0))return await new Promise(S=>setTimeout(S,0)),{stdout:o,stderr:l,exitCode:c?u:0};let b=S=>');
replaceOnce('if(M>I?(I=M,E=0):E+=50,!R){let F=w?100:500;if(I>0&&E>=F)break}',
  'if(M>I?(I=M,E=0):E+=50,R){if(ny<=0&&(globalThis.__tcp?globalThis.__tcp():0)<=0&&E>=250)break}else{let F=w?100:500;if(I>0&&E>=F)break}');

// Use Node's own ANSI pairs, including non-enumerable aliases.
const colors = Object.fromEntries(Object.getOwnPropertyNames(inspect.colors).map(key => [key, inspect.colors[key]]));
bundle += `
import { configureBuiltins, moduleLookup, registrySpec } from './compat.mjs?v=2';
configureBuiltins(Sn, ${JSON.stringify(colors)});
`;
writeFileSync(path, bundle);
