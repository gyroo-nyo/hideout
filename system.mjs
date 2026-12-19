// What differs between macOS and Windows: where a command is, and how something is opened.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const WIN = process.platform === 'win32';
const HOME = os.homedir(), NODE_BIN = path.dirname(process.execPath), E = process.env;
// An app started by a click does not get the terminal's PATH, so the usual places are looked at too.
const PLACES = [path.join(HOME, '.local', 'bin'), NODE_BIN, ...(WIN
  ? [E.APPDATA && path.join(E.APPDATA, 'npm'), E.ProgramFiles && path.join(E.ProgramFiles, 'GitHub CLI'), E.LOCALAPPDATA && path.join(E.LOCALAPPDATA, 'Programs', 'Ollama'), E.LOCALAPPDATA && path.join(E.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')]
  : ['/opt/homebrew/bin', '/usr/local/bin']), ...(E.PATH ?? E.Path ?? '').split(path.delimiter)].filter((p) => p && path.isAbsolute(p));
const PACKAGE = { claude: '@anthropic-ai/claude-code', codex: '@openai/codex', gemini: '@google/gemini-cli' };
// winget puts Google's phone tool in a folder of its own, and Android Studio in another.
const PHONE_TOOL = () => { const winget = E.LOCALAPPDATA && path.join(E.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages'); let packs = []; try { packs = fs.readdirSync(winget).filter((d) => d.startsWith('Google.PlatformTools')).map((d) => path.join(winget, d, 'platform-tools')); } catch { /* no winget */ }
  return [...packs, WIN ? E.LOCALAPPDATA && path.join(E.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools') : path.join(HOME, 'Library', 'Android', 'sdk', 'platform-tools')].filter(Boolean); };
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };

/** The program and its first arguments, or null. */
export function find(name) {
  for (const dir of name === 'adb' ? [...PLACES, ...PHONE_TOOL()] : PLACES) {
    const file = path.join(dir, WIN ? `${name}.exe` : name);
    if (fs.existsSync(file)) return [file];
    // npm leaves a .cmd on Windows, which only runs in a shell, and your text must never reach a shell. Its package says what it starts.
    if (WIN && PACKAGE[name] && fs.existsSync(path.join(dir, `${name}.cmd`))) {
      const root = path.join(dir, 'node_modules', PACKAGE[name]), bin = JSON.parse(read(path.join(root, 'package.json')) || '{}').bin, start = typeof bin === 'string' ? bin : bin?.[name];
      if (start) { const full = path.join(root, start); return /\.exe$/i.test(full) ? [full] : [process.execPath, full]; }
    }
  }
  return null;
}
/** The PATH a started program gets. */
export const TOOL_PATH = WIN ? PLACES.join(path.delimiter) : `${NODE_BIN}:/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin`;
/** Opens a folder or an address the way a double click does. */
export const opener = (target) => (WIN ? [path.join(E.SystemRoot ?? 'C:\\Windows', 'explorer.exe'), [target]] : ['/usr/bin/open', [target]]);
export const POWERSHELL = path.join(E.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
