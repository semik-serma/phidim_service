import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { transform } = require("next/dist/build/swc");
const { code } = await transform(await readFile(new URL("../components/calls/DemoVideoCall.js", import.meta.url), "utf8"), {
  filename: "DemoVideoCall.jsx",
  jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "classic" } } },
  module: { type: "commonjs" },
});

function harness({ role = "TECHNICIAN", getUserMedia } = {}) {
  let cursor = 0, now = 0, tree, closed = false;
  const hooks = [], effects = [], timers = [], intervals = [], spoken = [];
  const document = { body: { style: { overflow: "auto" } } };
  class FakeDate extends Date { static now() { return now; } }
  const module = { exports: {} };
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === "function" ? value(hooks[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; return hooks[index] ||= { current: initial }; },
    useEffect(fn, deps) {
      const index = cursor++;
      if (!hooks[index] || deps.some((value, i) => value !== hooks[index].deps[i])) {
        effects.push(() => { hooks[index]?.cleanup?.(); hooks[index] = { deps, cleanup: fn() }; });
      }
    },
  };
  vm.runInNewContext(code, {
    React, module, exports: module.exports, document, Date: FakeDate,
    navigator: { mediaDevices: { getUserMedia } },
    window: { speechSynthesis: { speak: value => spoken.push(value.text), cancel() {} }, SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } } },
    setTimeout(fn, delay) { timers.push({ fn, delay }); return timers.length; }, clearTimeout() {},
    setInterval(fn) { intervals.push(fn); return intervals.length; }, clearInterval() {},
    require(name) {
      if (name === "react") return react;
      if (name === "react-dom") return { createPortal: value => value };
      if (name === "lucide-react") return new Proxy({}, { get: () => () => null });
      if (name.endsWith(".module.css")) return new Proxy({}, { get: (_, key) => key });
      throw new Error(name);
    },
  });
  function find(node, label) {
    if (!React.isValidElement(node)) return;
    if (node.props["aria-label"] === label || node.props.label === label) return node;
    for (const child of React.Children.toArray(node.props.children)) { const match = find(child, label); if (match) return match; }
  }
  const app = {
    spoken, document,
    render() {
      cursor = 0;
      tree = module.exports.DemoVideoCall({ partner: { name: "Alex", role }, localName: "Sam", bookingId: 42, onClose() { closed = true; } });
      effects.splice(0).forEach(fn => fn());
      return renderToStaticMarkup(tree);
    },
    async click(label) { const button = find(tree, label); assert.ok(button, `Missing ${label}`); await button.props.onClick(); return app.render(); },
    connect() { now = 3100; timers.forEach(timer => timer.fn()); return app.render(); },
    advance(seconds) { now += seconds * 1000; intervals.forEach(fn => fn()); return app.render(); },
    cleanup() { hooks.forEach(hook => hook?.cleanup?.()); },
    get closed() { return closed; },
  };
  app.render();
  return app;
}

test("demo connects without signaling and advances the timer and participant dialogue", () => {
  const app = harness();
  assert.match(app.render(), /Calling/);
  const html = app.connect();
  assert.match(html, /Connected/);
  assert.match(html, /00:00/);
  assert.match(html, /No one is contacted/);
  assert.match(html, /take a look at what you need help with/);
  const later = app.advance(10);
  assert.match(later, /00:10/);
  assert.match(later, /show me the area/);
  app.cleanup();
  assert.equal(app.document.body.style.overflow, "auto");
});

test("customer dialogue, captions, demo voice and call dismissal work", async () => {
  const app = harness({ role: "USER" });
  assert.match(app.connect(), /discuss my service request/);
  await app.click("Demo voice");
  assert.match(app.spoken[0], /discuss my service request/);
  assert.doesNotMatch(await app.click("Captions"), /Sample dialogue/);
  assert.match(await app.click("Mute"), /Unmute/);
  await app.click("End call");
  assert.equal(app.closed, true);
  app.cleanup();
});

test("camera is opt-in, video-only and released on toggle and dismissal", async () => {
  let requests = 0, stopped = 0;
  const media = { getTracks: () => [{ stop() { stopped++; } }] };
  const app = harness({ getUserMedia: async options => { requests++; assert.equal(options.audio, false); return media; } });
  assert.equal(requests, 0);
  assert.match(await app.click("Camera on"), /Your local camera preview/);
  await app.click("Camera off");
  assert.equal(stopped, 1);
  await app.click("Camera on");
  app.cleanup();
  assert.equal(stopped, 2);
});

test("denied and late camera permissions leave no active stream", async () => {
  const denied = harness({ getUserMedia: async () => { throw new Error("denied"); } });
  assert.match(await denied.click("Camera on"), /Camera unavailable/);
  denied.cleanup();
  let resolve, stopped = false;
  const pending = harness({ getUserMedia: () => new Promise(done => { resolve = done; }) });
  const request = pending.click("Camera on");
  pending.cleanup();
  resolve({ getTracks: () => [{ stop() { stopped = true; } }] });
  await request;
  assert.equal(stopped, true);
});
