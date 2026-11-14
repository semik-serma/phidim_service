import test from "node:test";
import assert from "node:assert/strict";
import { fetchCurrentProfile, updateCurrentProfile } from "../services/userProfileService.js";

const profile = { id: 10, first_name: "Semik", last_name: "Anaconda", email: "semik@example.com", role: "u", address: "", phone_number: "", is_verified: true };

test("current profile uses the authenticated userprofile endpoint", async () => {
  const signal = new AbortController().signal;
  const result = await fetchCurrentProfile({ token: "access", baseUrl: "http://localhost:8000///", signal, fetchImpl: async (url, options) => {
    assert.equal(url, "http://localhost:8000/userprofile/");
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer access");
    assert.equal(options.cache, "no-store");
    assert.equal(options.signal, signal);
    return Response.json(profile);
  }});
  assert.deepEqual(result, profile);
});

test("profile update trims and sends only editable fields", async () => {
  const fields = { first_name: "  Syam ", last_name: " Sharma ", address: " Kathmandu, Nepal ", phone_number: " 9812345678 ", role: "ADMIN" };
  const result = await updateCurrentProfile(fields, { token: "access", baseUrl: "http://localhost:8000", fetchImpl: async (url, options) => {
    assert.equal(url, "http://localhost:8000/update/profile/");
    assert.equal(options.method, "PATCH");
    assert.equal(options.headers.Authorization, "Bearer access");
    assert.deepEqual(JSON.parse(options.body), { first_name: "Syam", last_name: "Sharma", address: "Kathmandu, Nepal", phone_number: "9812345678" });
    return Response.json({ ...profile, first_name: "Syam", last_name: "Sharma", address: "Kathmandu, Nepal", phone_number: "9812345678" });
  }});
  assert.equal(result.first_name, "Syam");
});

test("profile requests reject missing auth, invalid input, backend errors, and invalid responses", async () => {
  await assert.rejects(fetchCurrentProfile({ token: "", fetchImpl: () => assert.fail("unexpected") }), /sign in again/);
  await assert.rejects(updateCurrentProfile({ first_name: "", last_name: "Rai" }, { token: "access", fetchImpl: () => assert.fail("unexpected") }), /required/);
  await assert.rejects(fetchCurrentProfile({ token: "access", fetchImpl: async () => Response.json({ detail: "Unauthorized" }, { status: 401 }) }), /session expired/);
  await assert.rejects(updateCurrentProfile({ first_name: "Ram", last_name: "Rai" }, { token: "access", fetchImpl: async () => Response.json({ phone_number: ["Invalid phone number."] }, { status: 400 }) }), /phone_number: Invalid phone number/);
  await assert.rejects(fetchCurrentProfile({ token: "access", fetchImpl: async () => Response.json({}) }), /Invalid profile response/);
});
