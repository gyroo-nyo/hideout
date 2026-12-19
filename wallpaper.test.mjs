import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, symlink, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bytes, selectedMovie } from './wallpaper.mjs';
import { background } from './public/glass.js';

test('Glass preserves an existing photo and falls back safely on unsupported devices', () => {
  assert.equal(background(undefined, 'a.jpg', true), 'photo');
  assert.equal(background('photo', '', true), 'alpine');
  assert.equal(background('alpine', 'a.jpg', true), 'alpine');
  assert.equal(background('live', 'a.jpg', false), 'alpine');
  assert.equal(background('live', '', true), 'live');
});

test('video seeking supports the WebKit probe, open-ended and suffix reads', () => {
  assert.deepEqual(bytes(undefined, 12), [0,11]);
  assert.deepEqual(bytes('bytes=0-1', 12), [0,1]);
  assert.deepEqual(bytes('bytes=7-', 12), [7,11]);
  assert.deepEqual(bytes('bytes=-3', 12), [9,11]);
  assert.deepEqual(bytes('bytes=2-1000', 12), [2,11]);
  for (const h of ['bytes=-','bytes=-0','bytes=12-','bytes=4-2','bytes=0-1,5-9','invalid']) assert.equal(bytes(h, 12), null);
});

test('the movie resolver accepts only local MP4s in the wallpaper cache', async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'hideout-wall-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const read = name => selectedMovie(pathToFileURL(join(root, name)).href, root);
  await writeFile(join(root, 'a b.mp4'), 'demo');
  await symlink('a b.mp4', join(root, 'linked.mp4'));
  assert.equal((await read('a b.mp4')).size, 4);
  assert.equal(await read('linked.mp4'), null);
  assert.equal(await read('../outside.mp4'), null);
  assert.equal(await read('test.txt'), null);
  await assert.rejects(selectedMovie('https://example.org/video.mp4', root));
});
