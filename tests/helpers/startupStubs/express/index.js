// Minimal stand-in for Express, used only by tests/startup.smoke.test.ts.
// Like the real Express it throws when a route is registered with a handler that is not a function, so a leftover
// reference to a removed helper makes the start-up test fail. It also lets the test call route handlers directly.
function check(kind, where, handlers) {
  handlers.flat(Infinity).forEach((h, i) => {
    if (typeof h !== "function") throw new Error(`${kind} ${where}: handler #${i} is ${typeof h} (Express would refuse this route)`);
  });
}
function express() {
  const app = function () {};
  app.routes = [];
  app.table = {};
  for (const m of ["get", "post", "put", "delete", "patch", "all"]) {
    app[m] = (path, ...hs) => {
      if (m === "get" && hs.length === 0) return undefined; // app.get("setting")
      check(m.toUpperCase(), path, hs);
      const key = `${m.toUpperCase()} ${path}`;
      app.routes.push(key);
      app.table[key] = hs.flat(Infinity);
      return app;
    };
  }
  app.use = (...a) => {
    const rest = typeof a[0] === "string" || Array.isArray(a[0]) || a[0] instanceof RegExp ? a.slice(1) : a;
    check("use", String(typeof a[0] === "function" ? "(all)" : a[0]), rest);
    return app;
  };
  app.disable = () => app;
  app.set = () => app;
  app.enable = () => app;
  app.dispatch = (method, path, body = {}, headers = {}) =>
    new Promise((resolve) => {
      const chain = app.table[`${method} ${path}`];
      if (!chain) return resolve({ status: 404, error: "no such route" });
      const chunks = [];
      const finish = (extra) => resolve({ status: res._s, stream: chunks.join(""), ...extra });
      const res = {
        _s: 200, writableEnded: false, headersSent: false,
        status(c) { this._s = c; return this; },
        json(b) { this.writableEnded = true; finish({ body: b }); },
        end(b) { this.writableEnded = true; finish({ body: b }); },
        write(c) { this.headersSent = true; chunks.push(String(c)); return true; },
        setHeader() {}, getHeader() {}, flushHeaders() { this.headersSent = true; }, on() {},
      };
      const req = { body, headers, query: {}, params: {}, method, url: path, on() {}, socket: {} };
      let i = 0;
      const next = () => {
        const h = chain[i++];
        if (!h) return;
        try {
          const rv = h(req, res, next);
          if (rv && typeof rv.catch === "function") rv.catch((e) => resolve({ status: 500, error: String(e) }));
        } catch (e) {
          resolve({ status: 500, error: String(e) });
        }
      };
      next();
    });
  app.listen = (...args) => {
    const cb = args.find((x) => typeof x === "function");
    const handlers = {};
    const server = {
      on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return server; },
      once(ev, fn) { return server.on(ev, fn); },
      removeListener(ev, fn) { handlers[ev] = (handlers[ev] || []).filter((f) => f !== fn); return server; },
      close(c) { c && c(); },
      address() { return { port: 0 }; },
      setTimeout() {},
    };
    globalThis.__SMOKE_APP = app;
    // like a real server: tell whoever waits for the "listening" event
    setImmediate(() => {
      cb && cb();
      (handlers["listening"] || []).slice().forEach((f) => f());
    });
    return server;
  };
  return app;
}
const pass = () => (_q, _r, n) => n();
express.json = pass; express.urlencoded = pass; express.static = pass; express.raw = pass; express.text = pass;
express.Router = () => express();
module.exports = express;
module.exports.default = express;
