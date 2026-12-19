import test from 'node:test';
import assert from 'node:assert/strict';
import { placement } from './fit.mjs';
import { stylePanel } from './panel.mjs';

test('wide and tall pictures fit, while cover crops only on request', () => {
  const box = { type: 'rectangle', width: 200, height: 200 };
  assert.deepEqual(placement(box, 400, 100), [0, 75, 200, 50]);
  assert.deepEqual(placement(box, 100, 400), [75, 0, 50, 200]);
  assert.deepEqual(placement(box, 400, 100, true), [-300, 0, 800, 200]);
  const [x, y] = placement({ ...box, radius: 32 }, 100, 100);
  assert.ok(Math.abs(Math.hypot(32 - x, 32 - y) - 32) < .001);
});

test('all four corners fit in circles, ellipses and diamonds without distortion', () => {
  for (const type of ['ellipse', 'diamond']) for (const [iw, ih] of [[1,1],[200,10],[5,90]]) {
    const [x,y,w,h] = placement({ type, width: 300, height: 160 }, iw, ih);
    assert.ok(Math.abs(w/h - iw/ih) < 1e-9);
    for (const a of [x,x+w]) for (const b of [y,y+h]) {
      const dx = Math.abs(a/150 - 1), dy = Math.abs(b/80 - 1);
      assert.ok(Math.abs((type === 'ellipse' ? Math.hypot(dx,dy) : dx+dy) - 1) < 1e-9);
    }
  }
});

test('a closed L-shaped stroke fits an image away from its empty center', () => {
  const mask = { width: 10, height: 10, data: new Uint8Array(400) };
  for (let i=0; i<100; i++) if (i%10 < 3 || i>=80) mask.data[4*i+3]=255;
  for (const type of ['freedraw','line']) {
    const shape = { type, width: 100, height: 100 };
    assert.deepEqual(placement(shape, 1, 2, false, mask), [0,20,30,60]);
    assert.deepEqual(placement(shape, 5, 1, false, mask), [0,80,100,20]);
  }
});

test('Style button belongs to the outer space and remembers open and folded states', t => {
  const classes = new Set(), space = { append(b) { this.button=b; }, classList: {
    toggle(k,on) { if (on) classes.add(k); else classes.delete(k); },
    remove(k) { classes.delete(k); }, contains(k) { return classes.has(k); }
  }};
  const canvas = { parentElement: space };
  globalThis.localStorage = {};
  globalThis.document = { createElement: () => ({ setAttribute(k,v) { this[k]=String(v); }, remove() { delete space.button; } }) };
  t.after(() => { delete globalThis.document; delete globalThis.localStorage; });
  let close = stylePanel(canvas);
  assert.equal(space.button['aria-expanded'],'false');
  space.button.onclick();
  assert.ok(classes.has('ex-open'));
  close();
  assert.ok(!space.button && !classes.size);
  close = stylePanel(canvas);
  assert.equal(space.button['aria-expanded'],'true');
  space.button.onclick();
  assert.equal(localStorage.napkinStyle,'');
  assert.ok(!classes.size);
  close();
});
