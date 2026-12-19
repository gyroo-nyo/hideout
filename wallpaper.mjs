// Only expose the movie selected in Wallspace, never a path supplied by a client.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { open, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { randomUUID } from 'node:crypto';

const cache = join(homedir(), 'Library/Caches/Wallspace/Wallpapers');
let current;
export async function selectedMovie(url, root = cache) {
  const file = fileURLToPath(url.trim());
  if (dirname(file) !== root || !/\.mp4$/i.test(file) || await realpath(file) !== file) return null;
  const info = await stat(file);
  if (!info.isFile() || !info.size) return null;
  return { file, size: info.size, stamp: info.ino + ':' + info.mtimeMs };
}
export async function liveWallpaper() {
  if (process.platform !== 'darwin') return { movie: null };
  try {
    const { stdout } = await promisify(execFile)('/usr/bin/defaults', ['read', 'wallspace.app', 'savedWallpaperMasterUrl'], { timeout: 2500 });
    const next = await selectedMovie(stdout);
    if (next) {
      if (current?.stamp !== next.stamp || current.file !== next.file) current = { ...next, url: '/wallspace/' + randomUUID() + '.mp4' };
      return { movie: current.url };
    }
  } catch { /* Wallspace is optional. */ }
  current = null;
  return { movie: null };
}

// WebKit probes the first two bytes before requesting the rest of an MP4.
export function bytes(header, size) {
  if (!header) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? [start, end] : null;
}
export async function streamMovie(path, req, res) {
  const movie = current;
  if (!movie || path !== movie.url) return res.writeHead(404).end();
  let handle;
  try {
    handle = await open(movie.file, constants.O_RDONLY | constants.O_NOFOLLOW);
    const { ino, mtimeMs, size } = await handle.stat();
    if (ino + ':' + mtimeMs !== movie.stamp || size !== movie.size || res.destroyed) return res.writeHead(404).end();
    const part = bytes(req.headers.range, size);
    if (!part) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
    const [start, end] = part;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', end - start + 1);
    if (req.headers.range) {
      res.statusCode = 206;
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    if (req.method === 'HEAD') return res.end();
    const stream = handle.createReadStream({ start, end });
    handle = null; // createReadStream closes the handle, including on cancellation.
    res.once('close', () => stream.destroy());
    stream.on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
  finally { await handle?.close(); }
}
