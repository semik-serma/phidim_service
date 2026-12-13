import assert from "node:assert/strict";
import test from "node:test";
import { POST as login } from "../app/api/auth/login/route.js";
import { GET, POST } from "../app/api/django/[...path]/route.js";
import { resolveDjangoPage } from "./djangoClient.js";

const hosted = "https://django-backend.phidimservice.com.np";
const local = "http://localhost:8000";
const context = { params: Promise.resolve({ path: ["bookings"] }) };
const route = "http://frontend.example/api/django/bookings/?page=2";

function mockBackends(t, ...outcomes) {
  const previousPrimary = process.env.DJANGO_API_URL;
  const previousLocal = process.env.DJANGO_LOCAL_API_URL;
  process.env.DJANGO_API_URL = hosted;
  process.env.DJANGO_LOCAL_API_URL = local;
  t.after(() => {
    if (previousPrimary === undefined) delete process.env.DJANGO_API_URL;
    else process.env.DJANGO_API_URL = previousPrimary;
    if (previousLocal === undefined) delete process.env.DJANGO_LOCAL_API_URL;
    else process.env.DJANGO_LOCAL_API_URL = previousLocal;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, method: options.method, body: options.body });
    const outcome = outcomes.shift();
    if (outcome instanceof Error) throw outcome;
    return typeof outcome === "number" ? new Response(null, { status: outcome }) : outcome;
  });
  return calls;
}

test("the Django proxy returns hosted application errors without trying localhost", async (t) => {
  const calls = mockBackends(t, 404);
  const response = await GET(new Request(route), context);
  assert.equal(response.status, 404);
  assert.deepEqual(calls.map(({ url }) => url), [hosted + "/bookings/?page=2"]);
});

test("the Django proxy retries an unavailable hosted read on localhost", async (t) => {
  const calls = mockBackends(t, 503, 200);
  const response = await GET(new Request(route), context);
  assert.equal(response.status, 200);
  assert.deepEqual(calls.map(({ url }) => url), [
    hosted + "/bookings/?page=2", local + "/bookings/?page=2",
  ]);
});

test("the Django proxy sends a write to localhost if the hosted availability check fails", async (t) => {
  const calls = mockBackends(t, new TypeError("Network error"), 201);
  const response = await POST(new Request(route, { method: "POST", body: "booking data" }), context);
  assert.equal(response.status, 201);
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    [hosted + "/bookings/?page=2", "HEAD"], [local + "/bookings/?page=2", "POST"],
  ]);
  assert.equal(new TextDecoder().decode(calls[1].body), "booking data");
});

test("the Django proxy never sends the same write to both backends", async (t) => {
  const calls = mockBackends(t, 405, 504);
  const response = await POST(new Request(route, { method: "POST", body: "booking data" }), context);
  assert.equal(response.status, 504);
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    [hosted + "/bookings/?page=2", "HEAD"], [hosted + "/bookings/?page=2", "POST"],
  ]);
});

test("registration goes directly to the configured Django origin without a fallback", async (t) => {
  const calls = mockBackends(t, Response.json({ email: "customer@example.com" }, { status: 201 }));
  delete process.env.DJANGO_LOCAL_API_URL;
  const payload = JSON.stringify({
    first_name: "First", last_name: "Last", email: "customer@example.com",
    phone_number: "9800000000", address: "Phidim Ward 1",
    password: "test-password", confirm_password: "test-password", role: "c",
  });
  const response = await POST(new Request("http://localhost:3000/api/django/user/register/", {
    method: "POST", body: payload,
  }), { params: Promise.resolve({ path: ["user", "register"] }) });
  assert.equal(response.status, 201);
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    [hosted + "/user/register/", "POST"],
  ]);
  assert.equal(new TextDecoder().decode(calls[0].body), payload);
});

test("pagination links from the configured fallback use the primary Django origin", (t) => {
  mockBackends(t);
  const current = hosted + "/bookings/";
  const next = resolveDjangoPage(local + "/bookings/?page=2", current, hosted);
  assert.equal(next.href, current + "?page=2");
});

test("password login uses the same localhost fallback when hosted Django is unavailable", async (t) => {
  const calls = mockBackends(t, 502, Response.json({ access: "test-token" }));
  const credentials = { email: "customer@example.com", password: "test-password" };
  const response = await login(new Request("http://frontend.example/api/auth/login", {
    method: "POST", body: JSON.stringify(credentials),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { access: "test-token" });
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    [hosted + "/login/", "HEAD"], [local + "/login/", "POST"],
  ]);
  assert.deepEqual(JSON.parse(calls[1].body), credentials);
});
