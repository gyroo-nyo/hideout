import { stylePanel } from './panel.mjs';
// Built into public/vendor/excalidraw/draw.js. See draw/build.sh.
import { placement } from './fit.mjs';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Excalidraw, MainMenu, convertToExcalidrawElements, serializeAsJSON, exportToBlob, viewportCoordsToSceneCoords, CaptureUpdateAction } from '@excalidraw/excalidraw';

// ---- a picture inside a shape: right-click it, choose a file, and the picture is cut to the outline ----
const round = (side, r) => (!r ? 0 : r.type === 3 && side > 128 ? r.value ?? 32 : side / 4);   // the corners Excalidraw draws
const corner = (e) => (e.type === 'line' || e.type === 'freedraw' ? [Math.min(...e.points.map((p) => p[0])), Math.min(...e.points.map((p) => p[1]))] : [0, 0]);
const closed = (e) => { const a = e.points[0], b = e.points.at(-1); return e.points.length > 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= Math.max(12, Math.min(e.width, e.height) * .2); };
const fits = (e) => !e.isDeleted && !e.locked && e.width > 8 && e.height > 8 && (['rectangle', 'ellipse', 'diamond'].includes(e.type) || (['line', 'freedraw'].includes(e.type) && closed(e)));
function outline(e) {
  const p = new Path2D(), w = e.width, h = e.height;
  if (e.type === 'rectangle') p.roundRect(0, 0, w, h, round(Math.min(w, h), e.roundness));
  else if (e.type === 'ellipse') p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7);
  else if (e.type === 'diamond') {
    const x = w / 2, y = h / 2, a = round(x, e.roundness), b = round(y, e.roundness);
    p.moveTo(x + a, b); p.lineTo(w - a, y - b); p.bezierCurveTo(w, y, w, y, w - a, y + b); p.lineTo(x + a, h - b); p.bezierCurveTo(x, h, x, h, x - a, h - b); p.lineTo(a, y + b); p.bezierCurveTo(0, y, 0, y, a, y - b); p.lineTo(x - a, b); p.bezierCurveTo(x, 0, x, 0, x + a, b);
  } else {
    const [l, u] = corner(e), q = e.points.map((v) => [v[0] - l, v[1] - u]), at = (i) => q[Math.max(0, Math.min(q.length - 1, i))], bent = e.type === 'line' && e.roundness;
    p.moveTo(...q[0]);
    for (let i = 0; i < q.length - 1; i++) if (bent) { const [o, a, b, c] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; p.bezierCurveTo(a[0] + (b[0] - o[0]) / 6, a[1] + (b[1] - o[1]) / 6, b[0] - (c[0] - a[0]) / 6, b[1] - (c[1] - a[1]) / 6, ...b); } else p.lineTo(...q[i + 1]);
  }
  p.closePath(); return p;
}
const pen = document.createElement('canvas').getContext('2d');
// The smallest shape around a point, so a box inside a box is the one that gets the picture.
function shapeAt(els, { x, y }) {
  return els.filter((e) => {
    if (!fits(e)) return false;
    const [l, u] = corner(e), cx = e.x + l + e.width / 2, cy = e.y + u + e.height / 2, c = Math.cos(-e.angle), s = Math.sin(-e.angle), dx = x - cx, dy = y - cy;
    return pen.isPointInPath(outline(e), dx * c - dy * s + e.width / 2, dx * s + dy * c + e.height / 2);
  }).sort((a, b) => a.width * a.height - b.width * b.height)[0];
}
const pictureIn = (els, shape) => els.find((e) => e.type === 'image' && !e.isDeleted && e.customData?.inside && e.groupIds[0] === shape.groupIds[0]);
const changed = (e, more) => ({ ...e, ...more, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() });
async function load(url) { const img = new Image(); img.src = url; await img.decode(); return img; }
const sheet = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); return [c, c.getContext('2d')]; };
// The color along the edge of a picture, or nothing when it is see-through there.
function edge(img) {
  const [, g] = sheet(24, 24); g.drawImage(img, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data, sum = [0, 0, 0, 0]; let n = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (!x || !y || x === 23 || y === 23) { n++; for (let k = 0; k < 4; k++) sum[k] += d[(y * 24 + x) * 4 + k]; }
  return sum[3] / n > 250 && `rgb(${sum.slice(0, 3).map((v) => Math.round(v / n))})`;
}
const data = (c, solid) => { const type = solid ? 'image/jpeg' : 'image/png'; return { dataURL: c.toDataURL(type, .9), mimeType: type }; };
// The picture is kept once as it came, so it can be fitted in another way later.
async function keep(file) {
  const url = URL.createObjectURL(file); let img; try { img = await load(url); } finally { URL.revokeObjectURL(url); }
  const w = img.naturalWidth || 800, h = img.naturalHeight || 800, k = Math.min(1, 1600 / Math.max(w, h)), [c, g] = sheet(w * k, h * k); g.drawImage(img, 0, 0, c.width, c.height);
  return data(c, file.type === 'image/jpeg');
}
// Either all of the picture is in the shape, on the color of its own edge, or it covers the shape and what is too much is cut off.
function cut(img, shape, cover) {
  const w = shape.width, h = shape.height, iw = img.naturalWidth, ih = img.naturalHeight, box = shape.type === 'rectangle', path = outline(shape), wall = edge(img);
  let mask;
  if (!cover && (shape.type === 'line' || shape.type === 'freedraw')) {
    const [, grid] = sheet(256, 256);
    grid.scale(256 / w, 256 / h); grid.fill(path);
    mask = grid.getImageData(0, 0, 256, 256);
  }
  const dest = placement({ type: shape.type, width: w, height: h, radius: round(Math.min(w, h), shape.roundness) }, iw, ih, cover, mask), s = dest[2] / iw;
  const k = Math.min(1400 / Math.max(w, h), Math.max(2, 1 / s)), [c, g] = sheet(w * k, h * k); g.scale(c.width / w, c.height / h);
  if (!box) g.clip(path);   // a box keeps its corners round by itself
  if (wall) { g.fillStyle = wall; g.fillRect(0, 0, w, h); }
  g.drawImage(img, ...dest);
  return data(c, box && wall);
}
// With a file: a new picture. Without one: the same picture, fitted in another way.
async function fill(api, id, file, cover) {
  const els = api.getSceneElements(), shape = els.find((e) => e.id === id); if (!shape) return;
  const old = pictureIn(els, shape), how = cover ?? false, original = file ? crypto.randomUUID() : old.customData.original, source = file ? await keep(file) : api.getFiles()[original];
  const picked = cut(await load(source.dataURL), shape, how), fileId = crypto.randomUUID(), now = Date.now(), own = old ? shape.groupIds : [crypto.randomUUID(), ...shape.groupIds], [l, u] = corner(shape);
  api.addFiles([{ id: fileId, ...picked, created: now }, ...(file ? [{ id: original, ...source, created: now }] : [])]);
  const [picture] = convertToExcalidrawElements([{ type: 'image', fileId, x: shape.x + l, y: shape.y + u, width: shape.width, height: shape.height }], { regenerateIds: true });
  Object.assign(picture, { width: shape.width, height: shape.height, angle: shape.angle, groupIds: own, status: 'saved', customData: { inside: true, original, cover: how }, roundness: shape.type === 'rectangle' ? shape.roundness : null });
  // The picture lies right under the outline, so the line and the words stay on top. Both move and grow as one.
  const next = api.getSceneElements().filter((e) => e.id !== old?.id).flatMap((e) => (e.id === id ? [picture, changed(e, { groupIds: own, backgroundColor: 'transparent' })] : e.containerId === id ? [changed(e, { groupIds: own })] : [e]));
  api.updateScene({ elements: next, appState: { selectedElementIds: {}, selectedGroupIds: {} }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
function takeOut(api, id) {
  const els = api.getSceneElements(), shape = els.find((e) => e.id === id), old = shape && pictureIn(els, shape); if (!old) return;
  const own = shape.groupIds.slice(1);
  api.updateScene({ elements: els.filter((e) => e !== old).map((e) => (e.id === id || e.containerId === id ? changed(e, { groupIds: own }) : e)), appState: { selectedElementIds: {}, selectedGroupIds: {} }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}
// In a dark look the whole board is turned to its opposite, and Excalidraw turns pictures back with a canvas filter. Safari's engine has no such filter, so there it is worked out pixel by pixel.
if (!('filter' in CanvasRenderingContext2D.prototype)) {
  const plain = CanvasRenderingContext2D.prototype.drawImage, turned = new WeakMap(), range = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const turn = (img) => {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true });
    plain.call(g, img, 0, 0, w, h); const px = g.getImageData(0, 0, w, h), d = px.data;
    // invert(100%), hue-rotate(180deg), saturate(1.25), as the CSS filter standard defines them
    for (let i = 0; i < d.length; i += 4) {
      const r = 255 - d[i], k = 255 - d[i + 1], b = 255 - d[i + 2];
      const R = range(-.574 * r + 1.43 * k + .144 * b), G = range(.426 * r + .43 * k + .144 * b), B = range(.426 * r + 1.43 * k - .856 * b), grey = -.25 * (.213 * R + .715 * G + .072 * B);
      d[i] = 1.25 * R + grey; d[i + 1] = 1.25 * G + grey; d[i + 2] = 1.25 * B + grey;
    }
    g.putImageData(px, 0, 0); return c;
  };
  CanvasRenderingContext2D.prototype.drawImage = function (img, ...at) {
    if (this.filter?.startsWith('invert(100%)') && (img.naturalWidth || img.width)) { if (!turned.has(img)) turned.set(img, turn(img)); img = turned.get(img); }
    return plain.call(this, img, ...at);
  };
}
// Excalidraw has no way to add a line to its right-click menu, so ours goes on top of it when it opens.
function pictureMenu(el, getApi, say) {
  let at = null;
  const back = () => setTimeout(() => el.querySelector('.excalidraw-container')?.focus({ preventScroll: true }));   // so Cmd+Z works at once
  const note = (e) => { at = { clientX: e.clientX, clientY: e.clientY }; };
  const line = (label, run) => { const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('div'); b.type = 'button'; b.className = 'context-menu-item'; d.className = 'context-menu-item__label'; d.textContent = label; b.append(d); li.append(b); b.onclick = (e) => { e.stopPropagation(); getApi().updateScene({ appState: { contextMenu: null } }); run(); }; return li; };
  const look = new MutationObserver(() => {
    const menu = el.querySelector('.context-menu:not([data-own])'), api = getApi(); if (!menu || !at || !api) return;
    menu.dataset.own = ''; const els = api.getSceneElements(), shape = shapeAt(els, viewportCoordsToSceneCoords(at, api.getAppState())); if (!shape) return;
    const has = pictureIn(els, shape), { original, cover } = has?.customData ?? {}, hr = document.createElement('hr'); hr.className = 'context-menu-item-separator';
    menu.prepend(line(has ? 'Change the picture' : 'Put a picture in it', () => {
      // It must be in the page: Safari's engine forgets a loose one while you are still choosing.
      el.querySelector('input[data-pick]')?.remove(); const pick = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); pick.dataset.pick = ''; el.append(pick);
      pick.onchange = () => pick.files[0] && fill(api, shape.id, pick.files[0]).then(back).catch(() => say('I cannot open that picture. Try a PNG or JPG.')); pick.click();
    }), ...(api.getFiles()[original] ? [line(cover ? 'Show the whole picture' : 'Fill the shape with it', () => fill(api, shape.id, null, !cover).then(back).catch(() => say('Could not refit this picture. Try choosing it again.')))] : []), ...(has ? [line('Take the picture out', () => { takeOut(api, shape.id); back(); })] : []), hr);
  });
  el.addEventListener('contextmenu', note, true); look.observe(el, { childList: true, subtree: true });
  return () => { look.disconnect(); el.removeEventListener('contextmenu', note, true); };
}

// "youtube.com" is an address too. A link to another object moves the view there.
function openLink(api, link) {
  const u = URL.parse(/^[a-z][a-z0-9+.-]*:/i.test(link) ? link : link.startsWith('/') ? location.origin + link : `https://${link}`); if (!u) return;
  const id = u.searchParams.get('element'), there = id && u.origin === location.origin && api.getSceneElements().filter((e) => e.id === id || e.groupIds.includes(id));
  if (there?.length) api.scrollToContent(there, { fitToViewport: true, viewportZoomFactor: .6, maxZoom: 1, animate: true }); else if (/^(https?|mailto):$/.test(u.protocol)) window.open(u.href, '_blank', 'noopener');
}
// Draws the space into `el`. `scene` is saved Excalidraw JSON or null. onChange gets the new JSON text, only after something changed.
export function mount(el, { scene, dark, onChange, say = () => {} }) {
  let api, version = '', ready;
  const opened = new Promise((ok) => { ready = ok; }), root = createRoot(el);
  const mark = (els) => els.reduce((n, e) => n + e.version, 0) + '/' + els.length;
  // Excalidraw saves only the files it draws, so the pictures as they came are added.
  const text = () => {
    const els = api.getSceneElements(), all = api.getFiles(), more = els.map((e) => e.customData?.original).filter((id) => all[id]), json = serializeAsJSON(els, api.getAppState(), all, 'local');
    if (!more.length) return json; const o = JSON.parse(json); for (const id of more) o.files[id] = all[id]; return JSON.stringify(o);
  };
  const start = scene?.elements ?? []; version = mark(start);
  // An empty page starts with the pen in your hand.
  const show = (theme) => root.render(
    <Excalidraw theme={theme} name="Napkin" detectScroll handleKeyboardGlobally={false} aiEnabled={false} autoFocus={false}
      excalidrawAPI={(a) => { api = a; ready(); }}
      initialData={{ elements: start, files: scene?.files, scrollToContent: true, appState: { viewBackgroundColor: 'transparent', currentItemStrokeColor: '#141414', currentItemStrokeWidth: 2, currentItemRoughness: 1, currentItemFontFamily: 5, currentItemBackgroundColor: 'transparent', ...(!start.some((e) => !e.isDeleted) && { activeTool: { type: 'freedraw', customType: null, locked: false, lastActiveTool: null } }), ...(scene?.appState?.gridModeEnabled && { gridModeEnabled: true }) } }}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, changeViewBackgroundColor: false, export: false }, tools: { image: true } }}
      onLinkOpen={(e, ev) => { ev.preventDefault(); openLink(api, e.link); }}
      onChange={(els) => { const now = mark(els); if (api && now !== version) { version = now; onChange(text()); } }}>
      <MainMenu><MainMenu.DefaultItems.SearchMenu /><MainMenu.DefaultItems.Help /><MainMenu.Separator /><MainMenu.DefaultItems.ClearCanvas /></MainMenu>
    </Excalidraw>);
  show(dark ? 'dark' : 'light');
  const done = pictureMenu(el, () => api, say);
  const removePanel = stylePanel(el);
  return {
    theme: (d) => show(d ? 'dark' : 'light'),
    // Puts shapes below everything that is there, selects them and moves the view to them.
    async add(make) {
      await opened;
      const old = api.getSceneElements(), low = old.length ? Math.max(...old.map((e) => e.y + e.height)) + 90 : 0, left = old.length ? Math.min(...old.map((e) => e.x)) : 0;
      const shapes = make({ x: left, y: low }), said = shapes.map((s) => s.text ?? s.label?.text ?? '').join('');
      // Words are measured only once, so their font must be there. Excalidraw adds its fonts a moment after it opens.
      for (let i = 0; i < 30 && !(await document.fonts.load('16px Excalifont', said + 'a').catch(() => [])).length; i++) await new Promise((ok) => setTimeout(ok, 100));
      await document.fonts.load('16px "Lilita One"', said + 'a').catch(() => {});
      const fresh = convertToExcalidrawElements(shapes, { regenerateIds: true });
      api.updateScene({ elements: [...old, ...fresh], appState: { selectedElementIds: {} }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      api.scrollToContent(fresh, { fitToViewport: true, viewportZoomFactor: .78, maxZoom: 1, animate: true });
    },
    count: () => api?.getSceneElements().length ?? 0,
    png: () => exportToBlob({ elements: api.getSceneElements(), files: api.getFiles(), appState: { exportBackground: true, viewBackgroundColor: '#fdfcf8' }, mimeType: 'image/png' }),
    close: () => { done(); removePanel(); root.unmount(); },
  };
}
