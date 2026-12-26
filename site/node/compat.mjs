// npm can install one package under several names. Fetch the target while
// keeping the alias as the directory name and the dependency graph key.
export function registrySpec(name, range) {
  const alias = /^npm:((?:@[\w.-]+\/)?[\w.-]+)(?:@(.+))?$/.exec(range);
  return alias ? [alias[1], alias[2] || 'latest'] : [name, range];
}

// resolve-from uses the same lookup as require(), starting from a different file.
export function moduleLookup(resolve, dirname) {
  return {
    _nodeModulePaths(from) {
      const paths = [];
      while (from !== '/') {
        if (!from.endsWith('/node_modules')) paths.push(from + '/node_modules');
        const parent = dirname(from);
        if (parent === from) break;
        from = parent;
      }
      return [...paths, '/node_modules'];
    },
    _resolveFilename(id, parent) {
      return resolve(id, dirname(parent.filename));
    },
  };
}

export function configureBuiltins(modules, colors) {
  // The terminal is a plain stream. Libraries can still request explicit
  // ANSI formatting via util.styleText(..., { validateStream: false }).
  function styleText(format, text, options = {}) {
    const enabled = options.validateStream === false || options.stream?.isTTY;
    for (const name of [format].flat().reverse()) {
      if (!Object.hasOwn(colors, name)) throw new TypeError('Unknown text style: ' + name);
      const [open, close] = colors[name];
      if (enabled) text = '\x1b[' + open + 'm' + text + '\x1b[' + close + 'm';
    }
    return text;
  }
  modules.util = { ...modules.util, styleText };

  // Node exposes Buffer's static methods to libraries that copy them with
  // for-in (safer-buffer). The browser implementation uses class methods.
  const { Buffer } = modules.buffer;
  for (const key of Object.getOwnPropertyNames(Buffer)) {
    if (typeof Buffer[key] === 'function') Object.defineProperty(Buffer, key, { enumerable: true });
  }

  // Older stream constructors call EventEmitter.call(this). A JS class
  // only supports new, so copy its initial state when called as a function.
  const EventEmitter = new Proxy(modules.events.EventEmitter, {
    apply(target, receiver, args) { Object.assign(receiver, new target(...args)); },
  });
  // Calling this.addListener from on() recurses when a stream overrides both.
  EventEmitter.prototype.on = EventEmitter.prototype.addListener;
  EventEmitter.EventEmitter = EventEmitter;
  modules.events = EventEmitter;
}
