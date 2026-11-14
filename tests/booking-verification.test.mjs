import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { transform } = require("next/dist/build/swc");
const source = await readFile(new URL("../components/user-dashboard/BookingVerificationGate.js", import.meta.url), "utf8");
const compiled = await transform(source, {
  filename: "BookingVerificationGate.jsx",
  jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "classic" } } },
  module: { type: "commonjs" },
});
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(fetchCurrentProfile) {
  const states = [];
  let cursor = 0;
  let effect;
  const auth = { user: { id: 1, email: "customer@example.com", role: "USER" }, isAuthenticated: true, isLoading: false };
  const module = { exports: {} };
  vm.runInNewContext(compiled.code, {
    React, AbortController, module, exports: module.exports,
    require: name => {
      if (name === "react") return {
        useState(initial) {
          const index = cursor++;
          if (states[index] === undefined) states[index] = initial;
          return [states[index], value => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
        },
        useEffect(callback) { effect = callback; },
      };
      if (name === "@/context/AuthContext") return { useAuth: () => auth };
      if (name === "@/services/userProfileService") return { fetchCurrentProfile };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const tree = () => { cursor = 0; return module.exports.default({ children: React.createElement("form", null, "Create booking form") }); };
  return { auth, tree, html: () => renderToStaticMarkup(tree()), mount: () => { tree(); return effect(); } };
}

test("booking form stays hidden until the current profile explicitly verifies the account", async () => {
  for (const is_verified of [true, false, undefined, "true", 1]) {
    const app = harness(async () => ({ is_verified, profile: { is_kyc_verified: true, is_verified: true } }));
    assert.match(app.html(), /Checking account verification/);
    assert.doesNotMatch(app.html(), /<form/);
    app.mount();
    await tick();
    if (is_verified === true) assert.match(app.html(), /<form/);
    else {
      assert.match(app.html(), /Your account is not verified/);
      assert.doesNotMatch(app.html(), /<form/);
    }
  }
});

test("failed checks block booking and retry can load a verified user without technician fields", async () => {
  let calls = 0;
  const app = harness(async () => {
    if (++calls === 1) throw new Error("Profile unavailable");
    return { is_verified: true };
  });
  app.mount(); await tick();
  assert.match(app.html(), /role="alert"/);
  assert.match(app.html(), /Profile unavailable/);
  assert.doesNotMatch(app.html(), /<form/);
  React.Children.toArray(app.tree().props.children).find(child => child.type === "button").props.onClick();
  assert.match(app.html(), /Checking account verification/);
  app.mount(); await tick();
  assert.match(app.html(), /<form/);
});

test("an unverified account can recheck after verification", async () => {
  let verified = false;
  const app = harness(async () => ({ is_verified: verified }));
  app.mount(); await tick();
  verified = true;
  React.Children.toArray(app.tree().props.children).find(child => child.type === "button").props.onClick();
  app.mount(); await tick();
  assert.match(app.html(), /<form/);
});

test("changing accounts hides previous verification and aborted results cannot unlock booking", async () => {
  let resolve;
  let signal;
  const app = harness(options => { signal = options.signal; return new Promise(done => { resolve = done; }); });
  const cleanup = app.mount();
  cleanup();
  assert.equal(signal.aborted, true);
  resolve({ is_verified: true }); await tick();
  assert.doesNotMatch(app.html(), /<form/);

  app.mount(); resolve({ is_verified: true }); await tick();
  assert.match(app.html(), /<form/);
  app.auth.user = { id: 2, email: "other@example.com", role: "USER" };
  assert.doesNotMatch(app.html(), /<form/);
  app.auth.isAuthenticated = false;
  assert.match(app.html(), /Please sign in/);
});

test("authentication must finish before requesting the profile", () => {
  const app = harness(() => assert.fail("Must not request profile"));
  app.auth.isLoading = true;
  app.mount();
  assert.match(app.html(), /Checking account verification/);
  app.auth.isLoading = false;
  app.auth.isAuthenticated = false;
  app.mount();
  assert.doesNotMatch(app.html(), /<form/);
});
