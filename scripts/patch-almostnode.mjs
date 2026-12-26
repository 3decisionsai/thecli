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
// Use Node's own ANSI pairs, including non-enumerable aliases.
const colors = Object.fromEntries(Object.getOwnPropertyNames(inspect.colors).map(key => [key, inspect.colors[key]]));
bundle += `
import { configureBuiltins, moduleLookup, registrySpec } from './compat.mjs';
configureBuiltins(Sn, ${JSON.stringify(colors)});
`;
writeFileSync(path, bundle);
