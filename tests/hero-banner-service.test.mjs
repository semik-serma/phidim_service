import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeroBanner, fetchHeroBanners, heroBannersToSlides } from '../services/heroBannerService.js';

const image = () => new File(['image'], 'banner.png', { type: 'image/png' });

for (const count of [1, 2, 3]) {
  test(`creates a banner with ${count} image(s) using the API multipart fields`, async () => {
    const result = await createHeroBanner({
      title: ' Offer ', description: ' Details ', images: Array.from({ length: count }, image), token: 'admin-token',
      fetchImpl: async (url, options) => {
        assert.equal(url, 'http://localhost:8000/hero-banners/');
        assert.equal(options.method, 'POST');
        assert.equal(options.headers.Authorization, 'Bearer admin-token');
        assert.equal(options.headers['Content-Type'], undefined);
        assert.deepEqual([...options.body.keys()], ['title', 'discription', ...['first_image', 'second_image', 'third_image'].slice(0, count)]);
        assert.equal(options.body.get('title'), 'Offer');
        assert.equal(options.body.get('discription'), 'Details');
        return Response.json({ id: 42 });
      },
    });
    assert.equal(result.id, 42);
  });

  test(`maps ${count} image(s) to distinct slides and skips null images`, () => {
    const banner = { id: 7, title: 'Offer', discription: 'Details', first_image: '/media/1.png', second_image: count > 1 ? '/media/2.png' : null, third_image: count > 2 ? '/media/3.png' : null };
    const slides = heroBannersToSlides([banner]);
    assert.equal(slides.length, count);
    assert.equal(new Set(slides.map(slide => slide.id)).size, count);
    assert.ok(slides.every(slide => slide.title === 'Offer' && slide.description === 'Details'));
    assert.equal(slides[0].image, 'http://localhost:8000/media/1.png');
  });
}

test('rejects invalid submissions before making a request', async () => {
  const valid = { title: 'Title', description: 'Details', images: [image()], token: 'token', fetchImpl: () => { throw new Error('Unexpected request'); } };
  for (const override of [{ title: ' ' }, { description: ' ' }, { images: [] }, { images: Array.from({ length: 4 }, image) }, { images: [new File(['x'], 'x.txt', { type: 'text/plain' })] }, { token: '' }]) {
    await assert.rejects(createHeroBanner({ ...valid, ...override }), error => error.message !== 'Unexpected request');
  }
});

test('reports expired sessions, admin permission errors and field errors', async () => {
  for (const [status, body, message] of [[401, {}, /session expired/], [403, {}, /Only admins/], [400, { first_image: ['Invalid image.'] }, /first_image: Invalid image/]]) {
    await assert.rejects(createHeroBanner({ title: 'T', description: 'D', images: [image()], token: 'token', fetchImpl: async () => Response.json(body, { status }) }), message);
  }
});

test('loads a public list and paginated banners', async () => {
  assert.deepEqual(await fetchHeroBanners({ fetchImpl: async () => Response.json([{ id: 1 }]) }), [{ id: 1 }]);
  let calls = 0;
  const banners = await fetchHeroBanners({ fetchImpl: async () => Response.json(++calls === 1 ? { results: [{ id: 1 }], next: '?page=2' } : { results: [{ id: 2 }], next: null }) });
  assert.deepEqual(banners, [{ id: 1 }, { id: 2 }]);
});

test('rejects failures, malformed responses and unsafe pagination', async () => {
  for (const response of [Response.json({}, { status: 503 }), Response.json({}), Response.json({ results: [], next: 'http://other.test/banners/' }), Response.json({ results: [], next: '/hero-banners/' })]) {
    await assert.rejects(fetchHeroBanners({ fetchImpl: async () => response.clone() }));
  }
  assert.deepEqual(heroBannersToSlides([{ id: 1, first_image: 'javascript:alert(1)' }]), []);
});
