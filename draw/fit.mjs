// Return the destination rectangle in shape coordinates. Convex shapes have a
// centered solution. A freehand outline can have its center outside the ink.
export function placement(shape, iw, ih, cover, mask) {
  const { width: w, height: h, type } = shape;
  const centered = (s) => [(w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s];
  if (cover) return centered(Math.max(w / iw, h / ih));
  if (type === 'ellipse') return centered(1 / Math.hypot(iw / w, ih / h));
  if (type === 'diamond') return centered(1 / (iw / w + ih / h));
  if (type === 'rectangle') {
    let hi = Math.min(w / iw, h / ih), lo = 0;
    const radius = shape.radius || 0;
    if (!radius) return centered(hi);
    // Excalidraw clips the image at the same rounded corners as the outline.
    for (let i = 0; i < 24; i++) {
      const s = (lo + hi) / 2, [x, y] = centered(s);
      if (Math.hypot(Math.max(0, radius - x), Math.max(0, radius - y)) <= radius) lo = s;
      else hi = s;
    }
    return centered(lo);
  }

  // Largest fixed-aspect rectangle inside a rasterized path. Each histogram
  // bar is the number of consecutive opaque pixels above the current row.
  const { width: cols, height: rows, data } = mask;
  const heights = new Uint16Array(cols + 1);
  let best = 0, distance = Infinity, result;
  for (let y = 0; y < rows; y++) {
    const stack = [];
    for (let x = 0; x <= cols; x++) {
      heights[x] = x < cols && data[(y * cols + x) * 4 + 3] === 255 ? heights[x] + 1 : 0;
      while (stack.length && heights[stack.at(-1)] > heights[x]) {
        const high = heights[stack.pop()], left = (stack.at(-1) ?? -1) + 1;
        const s = Math.min((x - left) * w / cols / iw, high * h / rows / ih);
        const cx = (left + x) * w / (2 * cols), cy = (y + 1 - high / 2) * h / rows;
        const delta = (cx - w / 2) ** 2 + (cy - h / 2) ** 2;
        if (s > best || (s === best && delta < distance)) {
          best = s; distance = delta;
          result = [cx - iw * s / 2, cy - ih * s / 2, iw * s, ih * s];
        }
      }
      stack.push(x);
    }
  }
  if (!result) throw new Error('No interior in this shape');
  return result;
}
