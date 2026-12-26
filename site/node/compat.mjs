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

  // readable-stream 3 calls Stream.call(this) the same way.
  const Stream = modules.stream;
  if (typeof Stream === 'function' && /^class[\s{]/.test(Function.prototype.toString.call(Stream))) {
    modules.stream = new Proxy(Stream, {
      apply(target, receiver, args) { if (receiver && typeof receiver === 'object') Object.assign(receiver, new target(...args)); },
    });
  }

  // Built-in modules and functions that packages in the top 100 ask for while loading.
  const os = modules.os?.constants || {};
  modules.constants ||= {
    ...os.errno, ...os.signals,
    O_RDONLY: 0, O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_EXCL: 128, O_TRUNC: 512, O_APPEND: 1024,
    S_IFMT: 61440, S_IFREG: 32768, S_IFDIR: 16384, S_IFLNK: 40960, F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1,
  };
  if (Stream) {
    modules['stream/promises'] ||= Stream.promises || {
      pipeline: (...streams) => new Promise((resolve, reject) => Stream.pipeline(...streams, error => error ? reject(error) : resolve())),
      finished: (stream, options) => new Promise((resolve, reject) => Stream.finished(stream, options || {}, error => error ? reject(error) : resolve())),
    };
    Stream.getDefaultHighWaterMark ||= objectMode => objectMode ? 16 : 16384;
    Stream.setDefaultHighWaterMark ||= () => {};
  }
  modules['timers/promises'] ||= {
    setTimeout: (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms)),
    setImmediate: value => new Promise(resolve => setTimeout(() => resolve(value), 0)),
  };
  if (modules.dns) modules['dns/promises'] ||= modules.dns.promises || new Proxy({}, {
    get: (_, key) => typeof modules.dns[key] !== 'function' ? undefined
      : (...args) => new Promise((resolve, reject) => modules.dns[key](...args, (error, ...out) => error ? reject(error) : resolve(out.length > 1 ? out : out[0]))),
  });
  if (modules.util?.types) modules['util/types'] ||= modules.util.types;
  if (modules.assert) modules['assert/strict'] ||= modules.assert.strict || modules.assert;
  if (modules.path) modules['path/posix'] ||= modules.path.posix || modules.path;
  modules['stream/web'] ||= { ReadableStream: globalThis.ReadableStream, WritableStream: globalThis.WritableStream, TransformStream: globalThis.TransformStream };
}
