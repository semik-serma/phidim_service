import test from 'node:test';
import assert from 'node:assert/strict';
import { selectNewestArticle, resolveArticleImage, fetchNewestDjangoArticle, createDjangoArticle } from '../services/articleService.js';
import { createServer } from 'node:http';
import { once } from 'node:events';

const image = () => new File(['image data'], 'article.png', {type: 'image/png'});

test('create uploads the selected image and required fields over HTTP with authentication', async (t) => {
  let received;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const form = await new Request('http://localhost', {method: 'POST', headers: request.headers, body: Buffer.concat(chunks)}).formData();
    received = {path: request.url, method: request.method, token: request.headers.authorization, title: form.get('title'), content: form.get('content'), image: form.get('image'), fields: [...form.keys()]};
    response.writeHead(201, {'Content-Type': 'application/json'});
    response.end(JSON.stringify({id: 42}));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {server.close(resolve); server.closeAllConnections();}));
  await createDjangoArticle({title: ' Title ', content: ' Content ', image: image(), token: 'test-token', baseUrl: `http://127.0.0.1:${server.address().port}`});
  assert.equal(received.path, '/articles/');
  assert.equal(received.method, 'POST');
  assert.equal(received.token, 'Bearer test-token');
  assert.equal(received.title, 'Title');
  assert.equal(received.content, 'Content');
  assert.deepEqual(received.fields, ['title', 'content', 'image']);
  assert.equal(received.image.name, 'article.png');
  assert.equal(received.image.type, 'image/png');
  assert.equal(await received.image.text(), 'image data');
});

test('create rejects missing fields, invalid uploads and missing authentication before sending', async () => {
  const valid = {title: 'Title', content: 'Content', image: image(), token: 'token', fetchImpl: () => assert.fail('Unexpected request')};
  for (const invalid of [{title: ' '}, {content: ' '}, {image: null}, {image: new File(['text'], 'text.txt', {type: 'text/plain'})}, {image: new File([], 'empty.png', {type: 'image/png'})}, {token: ''}]) {
    await assert.rejects(createDjangoArticle({...valid, ...invalid}));
  }
});

test('create reports backend validation, session, permission, and non-JSON errors', async () => {
  const valid = {title: 'Title', content: 'Content', image: image(), token: 'token'};
  for (const [status, body, expected] of [[400, {image: ['Invalid image.']}, /image: Invalid image/], [401, {}, /session expired/], [403, {}, /permission/]]) {
    await assert.rejects(createDjangoArticle({...valid, fetchImpl: async () => Response.json(body, {status})}), expected);
  }
  await assert.rejects(createDjangoArticle({...valid, fetchImpl: async () => new Response('Unavailable', {status: 503})}), /Unable to create article \(503\)/);
});

test('select newest by creation date then ID, without mutating input', () => {
  const articles = [{id: 9, created_at: '2026-01-01'}, {id: 2, created_at: '2026-10-01'}, {id: 3, created_at: '2026-10-01'}];
  assert.equal(selectNewestArticle(articles).id, 3);
  assert.equal(articles[0].id, 9);
  assert.equal(selectNewestArticle([]), null);
});
test('resolve relative, absolute, absent and invalid images', () => {
  assert.equal(resolveArticleImage('/media/a.jpg', 'http://localhost:8000'), 'http://localhost:8000/media/a.jpg');
  assert.equal(resolveArticleImage('https://example.com/a.jpg'), 'https://example.com/a.jpg');
  assert.equal(resolveArticleImage(null), null);
  assert.equal(resolveArticleImage('javascript:alert(1)'), null);
});
test('fetch all pages to find newest article and resolve its image', async () => {
  const urls = [];
  const article = await fetchNewestDjangoArticle({baseUrl: 'http://localhost:8000', fetchImpl: async (url) => {
    urls.push(url);
    return Response.json(urls.length === 1 ? {results: [{id: 1, created_at: '2026-01-01'}], next: '?page=2'} : {results: [{id: 2, created_at: '2026-10-01', image: '/media/new.jpg', comments: []}], next: null});
  }});
  assert.equal(urls.length, 2);
  assert.equal(article.id, 2);
  assert.equal(article.image, 'http://localhost:8000/media/new.jpg');
});
test('empty articles return null and failures remain errors', async () => {
  assert.equal(await fetchNewestDjangoArticle({fetchImpl: async () => Response.json([])}), null);
  await assert.rejects(fetchNewestDjangoArticle({fetchImpl: async () => new Response('', {status: 500})}), /500/);
  await assert.rejects(fetchNewestDjangoArticle({fetchImpl: async () => Response.json({detail: 'invalid'})}), /Invalid/);
});
test('pagination cannot loop or leave the Django origin', async () => {
  await assert.rejects(fetchNewestDjangoArticle({baseUrl: 'http://localhost:8000', fetchImpl: async () => Response.json({results: [], next: 'http://localhost:8000/articles/'})}), /Repeated/);
  await assert.rejects(fetchNewestDjangoArticle({fetchImpl: async () => Response.json({results: [], next: 'https://example.com/articles/'})}), /origin/);
});
test('abort signal reaches the request', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchNewestDjangoArticle({signal: controller.signal, fetchImpl: async (_, options) => {options.signal.throwIfAborted();}}), {name: 'AbortError'});
});
