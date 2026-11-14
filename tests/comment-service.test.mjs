import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchDjangoComments, postDjangoComment, normalizeDjangoComment, postDjangoReply } from '../services/commentService.js';

const baseUrl = 'http://localhost:8000/';
test('replies send the documented payload with authentication and normalize the returned user', async () => {
  const saved = {id: 1, article: 17, comment: 8, reply: 'This is my reply.', user: {id: 11, first_name: 'khirish', last_name: 'shrestha', profile: null}, created_at: '2026-10-11T05:36:42.895114Z'};
  const reply = await postDjangoReply({articleId: 17, commentDjangoId: 8, replyText: ' This is my reply. ', token: 'access-token', baseUrl,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'http://localhost:8000/replies/');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.Authorization, 'Bearer access-token');
      assert.deepEqual(JSON.parse(options.body), {article: 17, comment: 8, reply: 'This is my reply.'});
      return Response.json(saved);
    }});
  assert.equal(reply.author.name, 'khirish shrestha');
  assert.equal(reply.author.id, 11);
  assert.equal(reply.author.avatarUrl, '/logo.png');
  assert.equal(reply.text, saved.reply);
  assert.equal(reply.rawCreatedAt, saved.created_at);
  assert.deepEqual(normalizeDjangoComment({id: 8, replies: [saved]}).replies, [reply]);
});

test('replies reject invalid targets, empty drafts, and missing tokens without sending', async () => {
  const valid = {articleId: 17, commentDjangoId: 8, replyText: 'hello', token: 'token', fetchImpl: () => assert.fail('Unexpected request')};
  for (const invalid of [{articleId: null}, {commentDjangoId: null}, {commentDjangoId: 'bad'}, {replyText: ' '}, {token: ''}]) {
    await assert.rejects(postDjangoReply({...valid, ...invalid}));
  }
});

test('reply failures expose validation, authentication, network and invalid response errors', async () => {
  const valid = {articleId: 17, commentDjangoId: 8, replyText: 'hello', token: 'token'};
  await assert.rejects(postDjangoReply({...valid, fetchImpl: async () => Response.json({reply: ['Too long.']}, {status: 400})}), /Too long/);
  await assert.rejects(postDjangoReply({...valid, fetchImpl: async () => new Response('', {status: 401})}), /session expired/);
  await assert.rejects(postDjangoReply({...valid, fetchImpl: async () => {throw new Error('Offline');}}), /Offline/);
  await assert.rejects(postDjangoReply({...valid, fetchImpl: async () => Response.json({})}), /invalid reply/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(postDjangoReply({...valid, signal: controller.signal, fetchImpl: async (_, options) => options.signal.throwIfAborted()}), {name: 'AbortError'});
});
test('post sends the article and content contract with the access token', async () => {
  let request;
  const saved = await postDjangoComment({articleId: 17, text: ' hello ', token: 'access-token', baseUrl,
    fetchImpl: async (url, options) => {request = {url, ...options}; return Response.json({id: 8, user: 'semikserma+8000@gmail.com', article: 17, content: 'hello', created_at: '2026-11-11T06:55:35.354676Z'});}});
  assert.equal(request.url, 'http://localhost:8000/comments/');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.Authorization, 'Bearer access-token');
  assert.deepEqual(JSON.parse(request.body), {article: '17', content: 'hello'});
  assert.equal(saved.djangoId, 8);
  assert.equal(saved.author.name, 'semikserma+8000@gmail.com');
  assert.equal(saved.text, 'hello');
});
test('invalid input or missing authentication never sends a request', async () => {
  const valid = {articleId: 17, text: 'hello', token: 'token', fetchImpl: () => assert.fail('Unexpected request')};
  for (const invalid of [{articleId: null}, {articleId: 'bad'}, {text: '  '}, {token: ''}]) {
    await assert.rejects(postDjangoComment({...valid, ...invalid}));
  }
});
test('posting preserves validation, authentication and network errors', async () => {
  const options = {articleId: 17, text: 'hello', token: 'token'};
  await assert.rejects(postDjangoComment({...options, fetchImpl: async () => Response.json({text: ['Too long.']}, {status: 400})}), /Too long/);
  await assert.rejects(postDjangoComment({...options, fetchImpl: async () => new Response('', {status: 401})}), /session expired/);
  await assert.rejects(postDjangoComment({...options, fetchImpl: async () => {throw new Error('Offline');}}), /Offline/);
  await assert.rejects(postDjangoComment({...options, fetchImpl: async () => Response.json({})}), /invalid comment/);
});
test('load comments sends authentication on every page of the creation endpoint', async () => {
  let calls = 0;
  await fetchDjangoComments(17, {baseUrl, token: 'access-token', fetchImpl: async (url, options) => {
    assert.equal(new URL(url).pathname, '/comments/');
    assert.equal(options.headers.Authorization, 'Bearer access-token');
    assert.equal(options.cache, 'no-store');
    return Response.json({results: [], next: ++calls === 1 ? '?page=2' : null});
  }});
  assert.equal(calls, 2);
  await fetchDjangoComments(17, {baseUrl, token: '', fetchImpl: async (_, options) => {
    assert.equal('Authorization' in options.headers, false);
    return Response.json([]);
  }});
});

test('load comments filters by article and follows pagination', async () => {
  const urls = [];
  const comments = await fetchDjangoComments(17, {baseUrl, fetchImpl: async url => {
    urls.push(url);
    return Response.json(urls.length === 1 ? {results: [{id: 1, article: 17, content: 'one'}, {id: 99, article: 2, content: 'unrelated'}], next: '?page=2'} : {results: [{id: 2, article: 17, content: 'two', user: {id: 3, username: 'sam'}}], next: null});
  }});
  assert.ok(urls.every(url => new URL(url).searchParams.get('article') === '17'));
  assert.deepEqual(comments.map(c => c.text), ['one', 'two']);
  assert.equal(comments[1].author.name, 'sam');
  assert.deepEqual(await fetchDjangoComments(17, {fetchImpl: async () => Response.json([])}), []);
  assert.equal(normalizeDjangoComment({id: 1, text: 'hi', author: {name: 'Jane'}}).author.name, 'Jane');
});
test('loading errors, malformed responses, unsafe pagination and cancellation remain errors', async () => {
  await assert.rejects(fetchDjangoComments(17, {fetchImpl: async () => new Response('', {status: 500})}), /500/);
  await assert.rejects(fetchDjangoComments(17, {fetchImpl: async () => Response.json({})}), /Invalid/);
  await assert.rejects(fetchDjangoComments(17, {baseUrl, fetchImpl: async () => Response.json({results: [], next: 'http://localhost:8000/comments/?article=17'})}), /Repeated/);
  await assert.rejects(fetchDjangoComments(17, {fetchImpl: async () => Response.json({results: [], next: 'https://example.com/comments/'})}), /origin/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(fetchDjangoComments(17, {signal: controller.signal, fetchImpl: async (_, options) => options.signal.throwIfAborted()}), {name: 'AbortError'});
});
