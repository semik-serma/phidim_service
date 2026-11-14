import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transform } = require('next/dist/build/swc');
const source = await readFile(new URL('../components/technician-dashboard/TechnicianProfile.js', import.meta.url), 'utf8');
const compiled = await transform(source + '\nexport { ProfileContent };', {
  filename: 'TechnicianProfile.jsx',
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } },
  module: { type: 'commonjs' },
});

function harness(fetchProfile, submitVerification = () => assert.fail('Unexpected upload')) {
  const states = [], effects = [], refs = [];
  let si, ei, ri, tree, pending = [];
  const module = { exports: {} };
  vm.runInNewContext(compiled.code, {
    module, exports: module.exports, React, AbortController,
    require: name => {
      if (name === 'react') return {
        useState(initial) { const i = si++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
        useRef(initial) { const i = ri++; return refs[i] ||= { current: initial }; },
        useEffect(fn, deps) { const i = ei++; if (!effects[i] || deps.some((dep, n) => dep !== effects[i].deps[n])) pending.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; }); },
      };
      if (name === 'lucide-react') return new Proxy({}, { get: () => () => null });
      if (name === '@/context/AuthContext') return { useAuth: () => ({}) };
      if (name === '@/lib/djangoClient') return { djangoBrowserUrl: url => url.replace('http://localhost:8000/', '/api/django/') };
      if (name === '@/services/technicianProfileService') return { fetchTechnicianProfile: fetchProfile, submitTechnicianVerification: submitVerification };
      throw new Error(`Unexpected import ${name}`);
    },
  });
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of React.Children.toArray(node.props?.children)) { const result = find(child, predicate); if (result) return result; }
    return null;
  }
  return {
    render() { si = ei = ri = 0; tree = module.exports.ProfileContent(); const html = renderToStaticMarkup(tree); const queued = pending; pending = []; queued.forEach(fn => fn()); return html; },
    click(label) { find(tree, node => node.type === 'button' && node.props.children === label).props.onClick(); },
    select(field, file) { find(tree, node => node.type === 'input' && node.props.name === field).props.onChange({ target: { files: [file] } }); },
    submit() { return find(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} }); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('verification button depends on all three uploaded documents, not account status', async () => {
  for (const { is_verified, documents, showsButton } of [
    { is_verified: true, documents: {}, showsButton: true },
    { is_verified: false, documents: {}, showsButton: true },
    { is_verified: true, documents: { nagarita_front: '/front.png', nagarita_back: '/back.png', certificate: '/certificate.png' }, showsButton: false },
    { is_verified: false, documents: { nagarita_front: '/front.png', nagarita_back: '/back.png', certificate: '/certificate.png' }, showsButton: false },
  ]) {
    const app = harness(async () => ({ first_name: 'Ram', email: 'ram@example.test', is_verified, profile: documents }));
    assert.match(app.render(), /Loading profile/);
    await settle();
    const html = app.render();
    assert.match(html, /Ram/);
    if (is_verified) assert.match(html, />Verified</);
    else assert.match(html, /Account not verified/);
    if (showsButton) {
      app.click('Verify account');
      const form = app.render();
      for (const field of ['nagarita_front', 'nagarita_back', 'certificate']) {
        const input = form.match(new RegExp(`<input[^>]*name="${field}"[^>]*>`))?.[0];
        assert.ok(input);
        assert.match(input, /type="file"/);
        assert.match(input, /accept="image\/\*"/);
        assert.match(input, /required=""/);
      }
    } else {
      assert.doesNotMatch(html, /Verify account/);
    }
    app.unmount();
  }
});

test('upload sends selected files once, refreshes status, and never verifies optimistically', async () => {
  let loads = 0, uploads = 0, finish;
  const selected = { nagarita_front: {}, nagarita_back: {}, certificate: {} };
  const app = harness(async () => { loads++; return { is_verified: false }; }, async files => {
    uploads++;
    for (const field of Object.keys(selected)) assert.equal(files[field], selected[field]);
    await new Promise(resolve => { finish = resolve; });
  });
  app.render(); await settle(); app.render(); app.click('Verify account'); app.render();
  for (const [field, file] of Object.entries(selected)) app.select(field, file);
  app.render();
  const pending = app.submit();
  assert.match(app.render(), /Submitting/);
  await app.submit(); assert.equal(uploads, 1);
  finish(); await pending; app.render(); await settle();
  const html = app.render();
  assert.match(html, /Documents submitted successfully/);
  assert.match(html, /Account not verified/);
  assert.doesNotMatch(html, />Verified</);
  assert.equal(loads, 2);
  app.unmount();
});

test('failed loading can be retried and unmount aborts pending requests', async () => {
  let calls = 0, signal;
  const app = harness(async options => { signal = options.signal; if (++calls === 1) throw new Error('Session expired'); return { is_verified: true }; });
  app.render(); await settle(); assert.match(app.render(), /role="alert"/);
  app.click('Retry profile'); app.render(); await settle(); assert.match(app.render(), />Verified</);
  app.unmount(); assert.equal(signal.aborted, true);
});

test('renders the complete nested profile, all service details and document previews', async () => {
  const app = harness(async () => ({
    id: 10, first_name: 'Ram', last_name: 'Rai', email: 'ram@example.test', role: 't',
    address: '', phone_number: '', is_verified: true,
    profile: { id: 9, user: 10, address: 'Koshi Nepal', phone_number: '9800000000', rating: 0,
      is_kyc_verified: true,
      services: [
        { id: 48, name: 'AC Installation', description: 'Air conditioner setup and piping.', image: null, category: 21 },
        { id: 55, name: 'Plumbing', description: 'Pipe repairs.', image: 'http://localhost:8000/media/service.avif', category: 22 },
      ],
      nagarita_front: 'http://localhost:8000/media/front.png', nagarita_back: 'http://localhost:8000/media/back.png', certificate: 'http://localhost:8000/media/certificate.png' },
  }));
  app.render(); await settle();
  const html = app.render();
  for (const label of ['Account ID', 'First name', 'Last name', 'Email', 'Role', 'Account phone number', 'Account address', 'Account verified', 'Profile ID', 'Linked user ID', 'Phone number', 'Address', 'Rating', 'KYC verified', 'Services (2)', 'AC Installation', 'Air conditioner setup and piping.', 'Plumbing', 'Pipe repairs.', 'Service ID', 'Category ID', 'Uploaded documents']) assert.ok(html.includes(label), `Missing ${label}`);
  for (const value of ['Technician (t)', 'Koshi Nepal', '9800000000', '>10<', '>9<', '>0<', '>48<', '>55<', '>21<', '>22<']) assert.ok(html.includes(value), `Missing ${value}`);
  for (const file of ['front.png', 'back.png', 'certificate.png', 'service.avif']) {
    assert.ok(html.includes(`src="/api/django/media/${file}"`));
    assert.ok(html.includes(`href="/api/django/media/${file}"`));
  }
  assert.match(html, /No image provided/);
  assert.match(html, /Not provided/);
  assert.doesNotMatch(html, /Verify account/);
  app.unmount();
});

test('account and KYC verification remain independent and missing services are handled', async () => {
  const app = harness(async () => ({ is_verified: true, profile: { is_kyc_verified: false, services: [] } }));
  app.render(); await settle();
  const html = app.render();
  assert.match(html, />Verified</);
  assert.match(html, /KYC not verified/);
  assert.match(html, /No services listed/);
  app.unmount();
});
