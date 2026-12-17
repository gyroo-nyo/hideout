// "dentist tue 4pm" becomes an event, "70.4 kg" a weight, and anything without a time a target for today.
// `today` is YYYY-MM-DD, `val(key)` the number already saved for that day.
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAY = 1440, HALF = 720;

// Minutes after midnight, or null when there is no such time (25:00, 13pm).
function clock(h, min, ap) {
  h = +h; min = +(min || 0);
  if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  return (ap ? h % 12 + (/p/i.test(ap) ? 12 : 0) : h) * 60 + min;
}
// "11-1pm" starts in the morning, "10am-2" ends in the afternoon, and "11pm-2am" ends the next day.
export function range(h, n, a, h2, n2, a2) {
  let from = clock(h, n, a || a2), to = clock(h2, n2, a2 || a);
  if (from === null || to === null) return null;
  if (to <= from && !a && a2 && from >= HALF) from -= HALF;
  if (to <= from && !a2 && from < HALF && to + HALF > from && to < HALF) to += HALF;
  if (to <= from && a && !a2) to -= to >= HALF ? HALF : 0;
  return [from, to <= from ? to + DAY : to];
}

export function understand(text, today, val) {
  const say = text.trim(), low = say.toLowerCase(), [y, mo, da] = today.split('-').map(Number), on = n => new Date(y, mo - 1, da + n);
  let t = ` ${say} `, m;
  if (m = /^(?:slept|sleep)\s+(\d+(?:\.\d+)?)\s*h?(?:ours?)?$/.exec(low)) return { log: ['sleep', +m[1]] };
  if (m = /^(?:weight\s+)?(\d{2,3}(?:\.\d+)?)\s*kg$/.exec(low)) return { log: ['weight', +m[1]] };
  if (m = /^(\d+)\s*g(?:rams?)?(?:\s+(?:of\s+)?protein)?$/.exec(low)) return { log: ['protein', val('protein') + +m[1]] };
  if (m = /^(?:(\d+)\s+(?:glass(?:es)?(?:\s+of)?\s+)?water|water(?:\s+(\d+))?)$/.exec(low)) return { log: ['water', val('water') + +(m[1] || m[2] || 1)] };
  if (m = /^solved\s+(\d+)(?:\s+(?:dsa\s+)?(?:problems?|questions?))?$/.exec(low)) return { log: ['dsa', val('dsa') + +m[1]] };
  if (m = /^solved\s+(.+)$/is.exec(say)) return { problem: m[1] };
  if (m = /^(push|pull|legs|cardio|rest)(?:\s+day)?$/.exec(low)) return { gym: m[1] };
  if (m = /^note:?\s+(.+)$/is.exec(say)) return { note: m[1] };
  // "remind me to call Robin 6pm" goes to Apple Reminders, so the phone rings.
  if (m = /^remind(?:er)?(?:\s+me)?(?:\s+to)?:?\s+(.+)$/is.exec(say)) {
    const w = understand(m[1], today, val); if (w.error) return w;
    return { remind: w.event ? { title: w.event.title, due: w.event.start } : { title: w.task ?? m[1], due: /\stoday\b/i.test(` ${m[1]}`) ? today : '' } };
  }

  let date = null, wrong = null, time = null;
  t = t.replace(/\s(?:on\s+)?(today|tomorrow|tmrw|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?=\s)/i, (_, w) => {
    w = w.toLowerCase();
    const i = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(w.slice(0, 3));
    date = w === 'today' ? 0 : i < 0 ? 1 : (i - on(0).getDay() + 7) % 7;
    return '';
  });
  t = t.replace(/\s(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?=\s)/i, (all, ...p) => {
    if (!p[1] && !p[2] && !p[4] && !p[5]) return all;         // "chapters 3-5" is not a time
    time = range(...p); if (!time) wrong = all.trim(); return '';
  });
  if (!time && !wrong) t = t.replace(/\s(?:at\s+)?(?:(\d{1,2}):(\d\d)\s*(am|pm)?|(\d{1,2})\s*(am|pm))(?=\s)/i, (all, h, n, a, h2, a2) => {
    const from = clock(h ?? h2, n, a || a2); if (from === null) wrong = all.trim(); else time = [from, from + 60]; return '';
  });
  if (wrong) return { error: `“${wrong.replace(/^at\s+/i, '')}” is not a time.` };
  if (time) t = t.replace(/\s(?:for\s+)?(\d+)\s*(min|mins|minutes|h|hr|hours?)(?=\s)/i, (_, n, u) => { time[1] = time[0] + n * (/^h/i.test(u) ? 60 : 1); return ''; });

  const title = t.replace(/\s+/g, ' ').trim(), when = ymd(on(date ?? 0));
  if (!title || (!time && date === null)) return { task: say };
  if (!time) return date === 0 ? { task: title } : { event: { title, start: when, end: when }, date: when };
  const at = n => new Date(y, mo - 1, da + (date ?? 0), 0, n).toISOString();   // by calendar parts, so a clock change cannot shift it
  return { event: { title, start: at(time[0]), end: at(time[1]) }, date: when };
}
