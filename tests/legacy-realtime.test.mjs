import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const { transform } = require("next/dist/build/swc");
const sources = {};
for (const file of ["lib/callSignaling.js", "realtime/client.js"]) {
  sources[file] = (await transform(await readFile(new URL(`../${file}`, import.meta.url), "utf8"), {
    filename: file,
    jsc: { parser: { syntax: "ecmascript" } },
    module: { type: "commonjs" },
  })).code;
}

function load(file, env = {}) {
  const module = { exports: {} };
  const requests = [], timers = new Map(), listeners = new Map(), storage = new Map(), sockets = [];
  vm.runInNewContext(sources[file], {
    module, exports: module.exports, process: { env }, Response, URLSearchParams,
    window: {
      addEventListener(type, callback) { listeners.set(type, callback); },
      removeEventListener(type) { listeners.delete(type); },
      dispatchEvent(event) { listeners.get(event.type)?.(event); },
    },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    setInterval(callback) { const id = timers.size + 1; timers.set(id, callback); return id; },
    clearInterval(id) { timers.delete(id); },
    setTimeout() {},
    require(name) {
      if (name === "@/lib/backendWarning") return { BACKEND_READY: true };
      if (name === "@/lib/apiClient") return { fetchWithFailover: async (...args) => { requests.push(args); return Response.json({}); } };
      if (name === "socket.io-client") return { io: options => { const socket = { options, disconnect() {} }; sockets.push(socket); return socket; } };
      throw new Error(name);
    },
  });
  return { api: module.exports, requests, timers, listeners, sockets };
}

test("default signaling makes no background or mutation requests and retains local call events", async () => {
  const app = load("lib/callSignaling.js");
  const events = [];
  const unsubscribe = app.api.subscribeCallSignaling({ email: "user@example.com", id: 11 }, type => events.push(type));
  const unsubscribeActive = app.api.subscribeCallSignaling({}, () => {}, "active-call");
  assert.equal(app.timers.size, 0);
  const session = await app.api.initiateCall({ caller: { email: "user@example.com" }, recipient: { email: "other@example.com" } });
  await app.api.sendSdpOffer(session.callId, {}, "user@example.com");
  await app.api.endCall(session.callId);
  assert.equal(app.requests.length, 0);
  // The active subscription owns the fake window listener; broadcast independently.
  unsubscribeActive();
  unsubscribe();
  const cleanup = app.api.subscribeCallSignaling({}, type => events.push(type));
  app.api.broadcastEvent("CALL_ACCEPTED", { callId: session.callId });
  assert.ok(events.includes("CALL_ACCEPTED"));
  cleanup();
  assert.equal(app.listeners.size, 0);
});

test("explicit opt-in restores server signaling and anonymous visitors do not poll", async () => {
  const app = load("lib/callSignaling.js", { NEXT_PUBLIC_ENABLE_CALL_SIGNALING: "true" });
  app.api.subscribeCallSignaling({}, () => {});
  assert.equal(app.timers.size, 0);
  const cleanup = app.api.subscribeCallSignaling({ email: "user@example.com", id: 11 }, () => {});
  await [...app.timers.values()][0]();
  assert.match(app.requests[0][0], /email=user%40example.com/);
  await app.api.sendSdpOffer("call-1", {}, "user@example.com");
  assert.equal(app.requests[1][1].method, "POST");
  cleanup();
  assert.equal(app.timers.size, 0);
});

test("Socket.IO connects only with explicit opt-in and reuses its connection", () => {
  const disabled = load("realtime/client.js");
  disabled.api.default.emit("login", {});
  disabled.api.subscribeToEvent("message", () => {})();
  assert.equal(disabled.api.getSocket(), null);
  assert.equal(disabled.sockets.length, 0);
  const enabled = load("realtime/client.js", { NEXT_PUBLIC_ENABLE_SOCKET_IO: "true" });
  assert.equal(enabled.api.getSocket(), enabled.api.getSocket());
  assert.equal(enabled.sockets.length, 1);
  assert.equal(enabled.sockets[0].options.path, "/api/realtime");
  enabled.api.disconnectSocket();
  assert.equal(enabled.api.default.connected, false);
});
