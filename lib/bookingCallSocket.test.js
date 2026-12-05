import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCallSocketUrl } from "./bookingCallSocket.js";

test("notification sockets use WSS and preserve encoded authentication tokens", () => {
  const url = new URL(buildCallSocketUrl("https://example.com/api/", "/ws/call/", "a+b&c", "https:"));
  assert.equal(url.protocol, "wss:");
  assert.equal(url.pathname, "/ws/call/");
  assert.equal(url.searchParams.get("token"), "a+b&c");
});

test("room sockets use the booking route and discard stale host query parameters", () => {
  assert.equal(buildCallSocketUrl("http://localhost:8000/?old=1#fragment", "/ws/call/booking_42/", "", "http:"), "ws://localhost:8000/ws/call/booking_42/");
});

test("reject insecure sockets on HTTPS pages and unsupported protocols", () => {
  assert.throws(() => buildCallSocketUrl("http://example.com", "/ws/call/", "", "https:"));
  assert.throws(() => buildCallSocketUrl("ftp://example.com", "/ws/call/", "", "http:"));
});
