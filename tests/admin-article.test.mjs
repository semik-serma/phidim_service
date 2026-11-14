import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transform } = require('next/dist/build/swc');
const compiled = await transform(await readFile(new URL('../components/admin-dashboard/CreateArticleForm.js', import.meta.url), 'utf8'), {
  filename: 'CreateArticleForm.jsx',
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'classic' } } },
  module: { type: 'commonjs' },
});

function harness(create) {
  const states = [];
  let index = 0;
  const pending = {current: false};
  const module = {exports: {}};
  vm.runInNewContext(compiled.code, {
    React, module, exports: module.exports,
    FormData: class { constructor(form) { this.form = form; } get(key) { return this.form[key]; } },
    require: name => {
      if (name === 'react') return {...React, useRef: () => pending, useState: initial => {
        const key = index++;
        if (states[key] === undefined) states[key] = initial;
        return [states[key], value => { states[key] = value; }];
      }};
      if (name === '@/services/articleService') return {createDjangoArticle: create};
      throw new Error(name);
    },
  });
  const tree = () => { index = 0; return module.exports.default(); };
  const form = tree().props.children.find(child => child.type === 'form');
  let resets = 0;
  const values = {title: 'Title', content: 'Body', image: 'selected image', reset() { resets++; }};
  return {html: () => renderToStaticMarkup(tree()), submit: () => form.props.onSubmit({preventDefault() {}, currentTarget: values}), get resets() {return resets;}};
}

test('article form requires title, content and image without rendering an article list', () => {
  const form = harness(async () => {});
  const html = form.html();
  assert.match(html, /<input(?=[^>]*name="title")(?=[^>]*required)[^>]*>/);
  assert.match(html, /name="content" required/);
  assert.match(html, /type="file" accept="image\/\*" required/);
  assert.doesNotMatch(html, /<article|<table|<ul/);
});

test('article submission blocks duplicate requests, reports success and resets only after saving', async () => {
  let calls = 0;
  let resolve;
  const form = harness(data => {
    calls++;
    assert.equal(data.title, 'Title');
    assert.equal(data.content, 'Body');
    assert.equal(data.image, 'selected image');
    return new Promise(done => {resolve = done;});
  });
  const submitted = form.submit();
  await form.submit();
  assert.equal(calls, 1);
  assert.match(form.html(), /Creating article/);
  assert.equal(form.resets, 0);
  resolve();
  await submitted;
  assert.equal(form.resets, 1);
  assert.match(form.html(), /role="status"[^>]*>Article created successfully/);
});

test('failed article submission keeps the draft and allows retry', async () => {
  let calls = 0;
  const form = harness(async () => {calls++; throw new Error('Invalid image.');});
  await form.submit();
  assert.match(form.html(), /role="alert"[^>]*>Invalid image/);
  assert.equal(form.resets, 0);
  await form.submit();
  assert.equal(calls, 2);
});
