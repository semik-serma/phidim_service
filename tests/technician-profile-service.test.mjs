import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fetchTechnicianProfile, submitTechnicianVerification } from '../services/technicianProfileService.js';

const image = () => new File(['image-bytes'], 'document.png', { type: 'image/png' });
const files = () => ({ nagarita_front: image(), nagarita_back: image(), certificate: image() });

test('profile loads from the exact endpoint with access authentication and no caching', async () => {
  for (const is_verified of [true, false]) {
    const signal = new AbortController().signal;
    const result = await fetchTechnicianProfile({ token: 'access-token', baseUrl: 'http://localhost:8000///', signal, fetchImpl: async (url, options) => {
      assert.equal(url, 'http://localhost:8000/userprofile/');
      assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer access-token');
      assert.equal(options.cache, 'no-store');
      assert.equal(options.redirect, 'error');
      assert.equal(options.signal, signal);
      return Response.json({ first_name: 'Ram', profile: { is_verified } });
    }});
    assert.equal(result.is_verified, is_verified);
    assert.equal(result.first_name, 'Ram');
  }
});

test('missing credentials and incomplete or nonimage documents never send requests', async () => {
  const options = { token: '', fetchImpl: () => assert.fail('Unexpected request') };
  await assert.rejects(fetchTechnicianProfile(options), /sign in again/);
  await assert.rejects(submitTechnicianVerification(files(), options), /sign in again/);
  for (const invalid of [{}, { ...files(), certificate: new File(['pdf'], 'certificate.pdf', { type: 'application/pdf' }) }, { ...files(), nagarita_back: new File([], 'empty.png', { type: 'image/png' }) }]) {
    await assert.rejects(submitTechnicianVerification(invalid, { ...options, token: 'token' }), /Select an image/);
  }
});

test('preserves account and nested technician data without overwriting shared fields', async () => {
  const data = {
    id: 10, first_name: 'Ram', last_name: 'Rai', email: 'ram@example.test', role: 't',
    address: '', phone_number: '', is_verified: true,
    profile: { id: 9, user: 10, address: 'Koshi Nepal', phone_number: '9800000000', rating: 3,
      is_kyc_verified: false, services: [{ id: 48, name: 'AC Installation', description: 'Installation', image: null, category: 21 }],
      nagarita_front: '/media/front.png', nagarita_back: '/media/back.png', certificate: '/media/certificate.png' },
  };
  const result = await fetchTechnicianProfile({ token: 'token', fetchImpl: async () => Response.json(data) });
  assert.deepEqual(result, data);
});

test('verification serializes all three images as multipart over HTTP and sends the access token', async () => {
  let received = false;
  const server = createServer(async (req, res) => {
    try {
      assert.equal(req.url, '/profile/update/');
      assert.equal(req.method, 'PATCH');
      assert.equal(req.headers.authorization, 'Bearer access-token');
      assert.match(req.headers['content-type'], /^multipart\/form-data; boundary=/);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
      assert.deepEqual([...form.keys()], ['nagarita_front', 'nagarita_back', 'certificate']);
      for (const value of form.values()) {
        assert.equal(value.type, 'image/png');
        assert.equal(value.name, 'document.png');
        assert.equal(await value.text(), 'image-bytes');
      }
      received = true;
      res.writeHead(204).end();
    } catch (err) { res.writeHead(500).end(err.message); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await submitTechnicianVerification(files(), { token: 'access-token', baseUrl: `http://127.0.0.1:${server.address().port}` });
    assert.equal(received, true);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('profile and upload failures report authentication and backend validation errors', async () => {
  for (const run of [options => fetchTechnicianProfile(options), options => submitTechnicianVerification(files(), options)]) {
    await assert.rejects(run({ token: 'token', fetchImpl: async () => Response.json({ detail: 'Unauthorized' }, { status: 401 }) }), /session expired/);
    await assert.rejects(run({ token: 'token', fetchImpl: async () => Response.json({ certificate: ['Invalid image.'] }, { status: 400 }) }), /certificate: Invalid image/);
    await assert.rejects(run({ token: 'token', fetchImpl: async () => new Response('Offline', { status: 503 }) }), /Unable to/);
  }
  for (const value of [null, {}, { is_verified: 'true' }]) {
    await assert.rejects(fetchTechnicianProfile({ token: 'token', fetchImpl: async () => Response.json(value) }), /Invalid profile response/);
  }
});
