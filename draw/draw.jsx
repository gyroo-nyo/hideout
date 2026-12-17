// Built into public/vendor/excalidraw/draw.js. See draw/build.sh.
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
async function cut(file, shape) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
  const w = shape.width, h = shape.height, iw = img.naturalWidth || w, ih = img.naturalHeight || h, cover = Math.max(w / iw, h / ih), k = Math.min(1400 / Math.max(w, h), Math.max(2, 1 / cover));
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }), g = c.getContext('2d');
  g.scale(c.width / w, c.height / h);
  const box = shape.type === 'rectangle'; if (!box) g.clip(outline(shape));   // a box keeps its corners round by itself
  g.drawImage(img, (w - iw * cover) / 2, (h - ih * cover) / 2, iw * cover, ih * cover);
  const type = box && file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'; return { dataURL: c.toDataURL(type, .9), mimeType: type };
}
async function fill(api, id, file) {
  const shape = api.getSceneElements().find((e) => e.id === id); if (!shape) return;
  const data = await cut(file, shape), fileId = crypto.randomUUID(), els = api.getSceneElements(), old = pictureIn(els, shape), own = old ? shape.groupIds : [crypto.randomUUID(), ...shape.groupIds], [l, u] = corner(shape);
  api.addFiles([{ id: fileId, ...data, created: Date.now() }]);
  const [picture] = convertToExcalidrawElements([{ type: 'image', fileId, x: shape.x + l, y: shape.y + u, width: shape.width, height: shape.height }], { regenerateIds: true });
  Object.assign(picture, { width: shape.width, height: shape.height, angle: shape.angle, groupIds: own, status: 'saved', customData: { inside: true }, roundness: shape.type === 'rectangle' ? shape.roundness : null });
  // The picture lies right under the outline, so the line and the words stay on top. Both move and grow as one.
  const next = els.filter((e) => e !== old).flatMap((e) => (e.id === id ? [picture, changed(e, { groupIds: own, backgroundColor: 'transparent' })] : e.containerId === id ? [changed(e, { groupIds: own })] : [e]));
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
    const has = !!pictureIn(els, shape), hr = document.createElement('hr'); hr.className = 'context-menu-item-separator';
    menu.prepend(line(has ? 'Change the picture' : 'Put a picture in it', () => {
      // It must be in the page: Safari's engine forgets a loose one while you are still choosing.
      el.querySelector('input[data-pick]')?.remove(); const pick = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true }); pick.dataset.pick = ''; el.append(pick);
      pick.onchange = () => pick.files[0] && fill(api, shape.id, pick.files[0]).then(back).catch(() => say('I cannot open that picture. Try a PNG or JPG.')); pick.click();
    }), ...(has ? [line('Take the picture out', () => { takeOut(api, shape.id); back(); })] : []), hr);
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
  const text = () => serializeAsJSON(api.getSceneElements(), api.getAppState(), api.getFiles(), 'local');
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
    close: () => { done(); root.unmount(); },
  };
}
