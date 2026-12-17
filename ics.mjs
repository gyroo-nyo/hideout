// Reads a calendar link (iCalendar, RFC 5545) and lists the events between two moments, each repeat on its own.
// Wall-clock times are kept as "floating" UTC numbers and only become real moments in their own time zone at the end, so 9:00 stays 9:00 when the clocks change.
const DAY = 864e5, WEEK = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
// Outlook uses the names of Windows for time zones.
const WINDOWS_ZONES = {
  'India Standard Time': 'Asia/Kolkata', 'Sri Lanka Standard Time': 'Asia/Colombo', 'Nepal Standard Time': 'Asia/Kathmandu', 'Bangladesh Standard Time': 'Asia/Dhaka', 'Pakistan Standard Time': 'Asia/Karachi',
  'Arabian Standard Time': 'Asia/Dubai', 'Arab Standard Time': 'Asia/Riyadh', 'Singapore Standard Time': 'Asia/Singapore', 'SE Asia Standard Time': 'Asia/Bangkok', 'China Standard Time': 'Asia/Shanghai', 'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'AUS Eastern Standard Time': 'Australia/Sydney', 'New Zealand Standard Time': 'Pacific/Auckland',
  UTC: 'UTC', 'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'W. Europe Standard Time': 'Europe/Berlin', 'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw', 'Romance Standard Time': 'Europe/Paris', 'E. Europe Standard Time': 'Europe/Chisinau', 'FLE Standard Time': 'Europe/Kiev', 'GTB Standard Time': 'Europe/Bucharest', 'Turkey Standard Time': 'Europe/Istanbul', 'Russian Standard Time': 'Europe/Moscow', 'Israel Standard Time': 'Asia/Jerusalem', 'Egypt Standard Time': 'Africa/Cairo', 'South Africa Standard Time': 'Africa/Johannesburg',
  'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago', 'Mountain Standard Time': 'America/Denver', 'US Mountain Standard Time': 'America/Phoenix', 'Pacific Standard Time': 'America/Los_Angeles', 'Alaskan Standard Time': 'America/Anchorage', 'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax', 'E. South America Standard Time': 'America/Sao_Paulo', 'Argentina Standard Time': 'America/Buenos_Aires', 'SA Pacific Standard Time': 'America/Bogota',
};
const clocks = new Map();
function clock(zone) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  return clocks.get(zone);
}
const known = (zone) => { try { clock(zone); return true; } catch { return false; } };
/** What the clock on the wall shows in that zone, as floating time. */
function wall(moment, zone) {
  const p = Object.fromEntries(clock(zone).formatToParts(moment).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
/** The moment at which that zone's clock shows this floating time. */
function moment(floating, zone) {
  if (typeof zone === 'number') return floating - zone;
  let t = floating; for (let i = 0; i < 2; i++) t += floating - wall(t, zone);
  return t;
}

const text = (s = '') => s.replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c)).trim();
function parse(source) {
  const root = { kids: [], p: {} }, stack = [root];
  for (const line of source.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([\w-]+)((?:;[\w-]+=(?:"[^"]*"|[^:;]*))*):(.*)$/.exec(line); if (!m) continue;
    const name = m[1].toUpperCase();
    if (name === 'BEGIN') { const c = { type: m[3].trim().toUpperCase(), kids: [], p: {} }; stack.at(-1).kids.push(c); stack.push(c); } else if (name === 'END') { if (stack.length > 1) stack.pop(); } else {
      const params = Object.fromEntries([...m[2].matchAll(/;([\w-]+)=("[^"]*"|[^:;]*)/g)].map(([, k, v]) => [k.toUpperCase(), v.replace(/^"|"$/g, '')]));
      (stack.at(-1).p[name] ??= []).push({ v: m[3], params });
    }
  }
  return root;
}
// 20270105T090000Z, with its zone. `zone` is a name, or a fixed number of milliseconds.
function time({ v, params }, zoneOf) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?/.exec(v.trim()); if (!m) return null;
  return { at: Date.UTC(m[1], m[2] - 1, m[3], m[4] ?? 0, m[5] ?? 0, m[6] ?? 0), day: !m[4], zone: m[7] ? 'UTC' : zoneOf(params.TZID) };
}
const length = (s) => { const m = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s.trim()); return m ? ((m[2] ?? 0) * 7 * DAY + (m[3] ?? 0) * DAY + (m[4] ?? 0) * 36e5 + (m[5] ?? 0) * 6e4 + (m[6] ?? 0) * 1000) * (m[1] ? -1 : 1) : 0; };

/** Every start of a repeating event, as floating times, up to `until`. */
export function repeats(start, rule, last) {
  const r = Object.fromEntries(rule.split(';').map((x) => x.split('='))), every = Math.max(1, Number(r.INTERVAL) || 1), count = Number(r.COUNT) || Infinity;
  const list = (k) => (r[k] ? r[k].split(',') : null), numbers = (k) => list(k)?.map(Number), by = list('BYDAY')?.map((x) => { const m = /^([+-]?\d+)?(\w\w)$/.exec(x); return m && [Number(m[1] ?? 0), WEEK.indexOf(m[2])]; }).filter(Boolean);
  const d = new Date(start), hour = start - Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), months = numbers('BYMONTH'), dates = numbers('BYMONTHDAY'), pos = numbers('BYSETPOS');
  const inMonth = (y, m) => {
    const size = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), all = Array.from({ length: size }, (_, i) => i + 1), week = (n) => new Date(Date.UTC(y, m, n)).getUTCDay();
    let out = dates ? all.filter((n) => dates.includes(n) || dates.includes(n - size - 1)) : null;
    if (by) out = (out ?? all).filter((n) => by.some(([nth, w]) => week(n) === w && (!nth || (nth > 0 ? Math.ceil(n / 7) === nth : Math.ceil((size - n + 1) / 7) === -nth))));
    return (out ?? (d.getUTCDate() <= size ? [d.getUTCDate()] : [])).map((n) => Date.UTC(y, m, n));
  };
  const turn = (k) => {
    if (r.FREQ === 'DAILY') { const t = start - hour + k * every * DAY, x = new Date(t); return (!by || by.some(([, w]) => w === x.getUTCDay())) && (!months || months.includes(x.getUTCMonth() + 1)) && (!dates || dates.includes(x.getUTCDate())) ? [t] : []; }
    if (r.FREQ === 'WEEKLY') {
      const first = Math.max(0, WEEK.indexOf(r.WKST ?? 'MO')), monday = start - hour - ((d.getUTCDay() - first + 7) % 7) * DAY + k * every * 7 * DAY;
      return (by?.map(([, w]) => w) ?? [d.getUTCDay()]).map((w) => monday + ((w - first + 7) % 7) * DAY).filter((t) => !months || months.includes(new Date(t).getUTCMonth() + 1));
    }
    if (r.FREQ === 'MONTHLY') { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k * every, 1)); return !months || months.includes(x.getUTCMonth() + 1) ? inMonth(x.getUTCFullYear(), x.getUTCMonth()) : []; }
    if (r.FREQ === 'YEARLY') return (months ?? [d.getUTCMonth() + 1]).flatMap((m) => inMonth(d.getUTCFullYear() + k * every, m - 1));
    return k ? [] : [start - hour];   // hourly rules and unknown ones: only the first time
  };
  const out = []; let n = 0;
  for (let k = 0; k < 20_000 && n < count; k++) {
    let set = turn(k).sort((a, b) => a - b);
    if (pos) set = set.filter((_, i) => pos.includes(i + 1) || pos.includes(i - set.length));
    for (const t of set.map((x) => x + hour)) { if (t < start) continue; if (t > last || n >= count) return out; n++; out.push(t); }
    if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.FREQ) || start + k * every * DAY > last) break;
  }
  return out;
}

const JOIN = /https:\/\/(?:[\w-]+\.)*(?:teams\.microsoft\.com|teams\.live\.com|zoom\.us|meet\.google\.com|webex\.com)\/[^\s<>"')\]]+/i;
export function events(source, from, to, calendar, here = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const cal = parse(source).kids.find((k) => k.type === 'VCALENDAR'); if (!cal) throw new Error('not a calendar');
  // A zone with a name nobody knows still says its distance to UTC.
  const own = Object.fromEntries(cal.kids.filter((k) => k.type === 'VTIMEZONE').map((z) => { const m = /^([+-])(\d\d)(\d\d)/.exec(z.kids.find((k) => k.type === 'STANDARD')?.p.TZOFFSETTO?.[0].v ?? ''); return [z.p.TZID?.[0].v, m && (m[1] === '-' ? -1 : 1) * (m[2] * 60 + Number(m[3])) * 6e4]; }));
  const zoneOf = (id) => { if (!id) return here; const name = WINDOWS_ZONES[id] ?? id.replace(/^\/[^/]+\//, ''); return known(name) ? name : own[id] ?? here; };
  const items = cal.kids.filter((k) => k.type === 'VEVENT' && k.p.DTSTART).map((k) => ({ p: k.p, uid: k.p.UID?.[0].v ?? '', start: time(k.p.DTSTART[0], zoneOf), gone: /^cancelled/i.test(k.p.STATUS?.[0].v ?? '') })).filter((e) => e.start);
  const real = (t, s) => moment(t, s.day ? here : s.zone), moved = new Set(items.filter((e) => e.p['RECURRENCE-ID']).map((e) => { const t = time(e.p['RECURRENCE-ID'][0], zoneOf); return t && `${e.uid}@${real(t.at, t)}`; }));
  const out = [];
  for (const e of items.filter((x) => !x.gone)) {
    const end = e.p.DTEND && time(e.p.DTEND[0], zoneOf), long = end ? (e.start.day ? end.at - e.start.at : real(end.at, end) - real(e.start.at, e.start)) : e.p.DURATION ? length(e.p.DURATION[0].v) : e.start.day ? DAY : 0;
    const one = !!e.p['RECURRENCE-ID'], rule = !one && e.p.RRULE?.[0].v, skip = new Set((e.p.EXDATE ?? []).flatMap((x) => x.v.split(',').map((v) => time({ v, params: x.params }, zoneOf))).filter(Boolean).map((t) => real(t.at, t)));
    const u = rule && /UNTIL=([^;]+)/.exec(rule)?.[1], stop = u && time({ v: u, params: {} }, () => e.start.zone), limit = stop ? (stop.day ? real(stop.at + DAY - 1, e.start) : real(stop.at, stop.zone === 'UTC' && !e.start.day ? stop : e.start)) : Infinity;
    for (const t of rule ? repeats(e.start.at, rule, to + 2 * DAY) : [e.start.at]) {
      const begin = real(t, e.start), finish = e.start.day ? real(t + long, e.start) - 1000 : begin + long;
      if (begin > limit || begin >= to || (finish < from) || (!one && (skip.has(begin) || moved.has(`${e.uid}@${begin}`)))) continue;
      const where = text(e.p.LOCATION?.[0].v), join = [e.p.URL?.[0].v, e.p['X-GOOGLE-CONFERENCE']?.[0].v, e.p['X-MICROSOFT-SKYPETEAMSMEETINGURL']?.[0].v, where, text(e.p.DESCRIPTION?.[0].v)].map((s) => JOIN.exec(s ?? '')?.[0]).find(Boolean);
      out.push({ id: `${calendar}:${e.uid}@${begin / 1000}`, title: text(e.p.SUMMARY?.[0].v) || '(no title)', start: new Date(begin).toISOString(), end: new Date(finish).toISOString(), allDay: e.start.day, calendar, location: where, url: join?.replace(/&amp;/g, '&').replace(/[.,;:!?]+$/, '') ?? '' });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
