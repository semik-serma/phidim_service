import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transform } = require('next/dist/build/swc');
const compiled = await transform(await readFile(new URL('../components/admin-dashboard/HomepageCarouselManager.js', import.meta.url), 'utf8'), {
  filename: 'HomepageCarouselManager.jsx',
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } },
  module: { type: 'commonjs' },
});

function harness(create) {
  const states = [];
  let index = 0;
  let resets = 0;
  let refreshes = 0;
  const pending = { current: false };
  const module = { exports: {} };
  vm.runInNewContext(compiled.code, {
    React, module, exports: module.exports,
    FormData: class { constructor(form) { this.form = form; } get(key) { return this.form[key]; } },
    require: name => {
      if (name === 'react') return { ...React, useEffect: () => {}, useRef: () => pending, useState: initial => {
        const key = index++;
        if (states[key] === undefined) states[key] = initial;
        return [states[key], value => { states[key] = value; }];
      } };
      if (name === '@/services/heroBannerService') return { createHeroBanner: create };
      if (name === '@/lib/heroCarouselStore') return { refreshHeroCarouselSlides: async () => { refreshes++; } };
      throw new Error(name);
    },
  });
  const tree = () => { index = 0; return module.exports.HomepageCarouselManager(); };
  const nodes = node => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props?.children)];
  return {
    html: () => renderToStaticMarkup(tree()),
    select: (files, slot = 0) => {
      const target = { files, value: 'files' };
      nodes(tree()).filter(node => node.props?.type === 'file')[slot].props.onChange({ target });
      return target;
    },
    submit: () => nodes(tree()).find(node => node.type === 'form').props.onSubmit({ preventDefault() {}, currentTarget: { title: 'Offer', description: 'Details', reset() { resets++; } } }),
    get resets() { return resets; }, get refreshes() { return refreshes; },
  };
}

test('admin form provides three separate image pickers with only the first required', () => {
  const form = harness(async () => {});
  assert.match(form.html(), /<input(?=[^>]*name="title")(?=[^>]*required)[^>]*>/);
  assert.match(form.html(), /name="description" required/);
  assert.equal((form.html().match(/type="file"/g) || []).length, 3);
  assert.match(form.html(), /id="hero-banner-image-1"[^>]*required/);
  assert.doesNotMatch(form.html(), /id="hero-banner-image-[23]"[^>]*required/);
  const input = form.select([{ size: 3, type: 'text/plain' }]);
  assert.equal(input.value, '');
  assert.match(form.html(), /Choose a valid image file/);
  assert.match(form.html(), /0 selected/);
});

test('successful submission prevents duplicates, resets the draft and refreshes public slides', async () => {
  let calls = 0;
  let resolve;
  const form = harness(data => {
    calls++;
    assert.equal(data.images.length, 3);
    assert.equal(data.title, 'Offer');
    assert.equal(data.description, 'Details');
    return new Promise(done => { resolve = done; });
  });
  for (let slot = 0; slot < 3; slot++) {
    form.select([{ name: `image-${slot}.png`, size: 3, type: 'image/png' }], slot);
  }
  assert.match(form.html(), /3 selected/);
  const submitted = form.submit();
  await form.submit();
  assert.equal(calls, 1);
  assert.equal(form.resets, 0);
  assert.match(form.html(), /Creating hero carousel/);
  resolve();
  await submitted;
  assert.equal(form.resets, 1);
  assert.equal(form.refreshes, 1);
  assert.match(form.html(), /Hero banner created successfully/);
  assert.match(form.html(), /0 selected/);
});

test('replacing or rejecting an image preserves the other selected slots', async () => {
  let submittedImages;
  const form = harness(async data => { submittedImages = data.images; });
  const first = { name: 'first.png', size: 3, type: 'image/png' };
  const third = { name: 'third.png', size: 3, type: 'image/png' };
  const replacement = { name: 'replacement.png', size: 3, type: 'image/png' };
  form.select([first]);
  form.select([third], 2);
  form.select([replacement], 2);
  form.select([{ size: 0, type: 'image/png' }], 1);
  assert.match(form.html(), /2 selected/);
  await form.submit();
  assert.deepEqual(Array.from(submittedImages), [first, replacement]);
});

test('failed submission keeps selected images and allows retry', async () => {
  let calls = 0;
  const form = harness(async () => { calls++; throw new Error('Only admins can create hero banners.'); });
  form.select([{ size: 3, type: 'image/png' }]);
  await form.submit();
  assert.equal(form.resets, 0);
  assert.equal(form.refreshes, 0);
  assert.match(form.html(), /Only admins can create hero banners/);
  assert.match(form.html(), /1 selected/);
  await form.submit();
  assert.equal(calls, 2);
});
