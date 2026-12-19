import { extras } from './daily.js';
// What can lie on the board, where it lies at first, and your own tiles: pictures, sticky notes and countdowns.
export const DEFAULT = [
  // First what to do, then what fills itself, and what you tap in by hand last.
  ['now', 0, 0, 12, 5], ['day', 0, 5, 6, 12], ['say', 6, 5, 3, 6], ['due', 9, 5, 3, 6], ['dsa', 6, 11, 3, 6], ['focus', 9, 11, 3, 6],
  ['mission', 0, 17, 5, 7], ['medals', 5, 17, 7, 7], ['party', 0, 24, 3, 7], ['projects', 3, 24, 3, 7], ['daily', 6, 24, 3, 7], ['note', 9, 24, 3, 7],
  ['gym', 0, 31, 3, 6], ['sleep', 3, 31, 3, 6], ['energy', 6, 31, 3, 6], ['protein', 9, 31, 3, 6], ['habits', 0, 37, 5, 7], ['water', 5, 37, 3, 7], ['weight', 8, 37, 4, 7],
].map(([id, x, y, w, h]) => ({ id, x, y, w, h }));
// Name, then the size it starts with and the smallest size that still works.
export const WIDGETS = {
  ...extras,
  now: ['Right now', 12, 5, 8, 5],
  day: ['Your day', 6, 12, 4, 9], say: ['Tell me your day', 3, 6, 3, 6], rings: ['Day rings', 3, 6, 3, 6], sleep: ['Sleep', 3, 6, 3, 6], due: ['Next deadline', 3, 6, 3, 6],
  dsa: ['DSA', 3, 6, 3, 6], focus: ['Focus', 3, 6, 3, 6], gym: ['Gym', 3, 6, 3, 6], energy: ['Energy', 3, 6, 3, 6], year: ['The year', 12, 2, 5, 2],
  habits: ['Habits', 5, 7, 4, 5], mission: ['This week', 4, 7, 3, 4], water: ['Water', 3, 7, 3, 7], protein: ['Protein', 3, 6, 3, 5], weight: ['Weight', 3, 6, 3, 6],
  college: ['College', 6, 6, 4, 5], medals: ['Medals this week', 6, 6, 5, 5], note: ['Quick note', 3, 7, 2, 5], party: ['Agents', 3, 7, 3, 4], projects: ['Projects', 3, 7, 3, 5], daily: ['Every day', 3, 7, 3, 5],
  month: ['Month', 4, 8, 3, 8], reminders: ['Reminders', 3, 7, 3, 4], napkins: ['Newest napkins', 3, 7, 3, 4],
};
export const OWN = { picture: ['Picture', 3, 6, 1, 1], sticky: ['Sticky note', 3, 5, 2, 3], countdown: ['Countdown', 3, 5, 2, 5] };
const sort = (t) => (t.kind ? OWN[t.kind] : WIDGETS[t.id]);
export const nameOf = (t) => t.title || sort(t)[0], least = (t) => sort(t).slice(3);
export const known = (t) => !!sort(t);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// A picture, sticky note or countdown as HTML. `left` counts the days to a date.
export function ownTile(t, left) {
  const at = `data-w="${t.id}"`;
  if (t.kind === 'picture') return `<figure class="card w-picture ${t.whole ? 'whole' : ''}" ${at}><img src="/pictures/${esc(t.file)}" alt="${esc(t.title || 'Your picture')}" draggable="false"></figure>`;
  if (t.kind === 'sticky') return `<section class="card w-sticky" ${at}><textarea data-tile="${t.id}" maxlength="4000" aria-label="Sticky note" placeholder="Write here">${esc(t.text)}</textarea></section>`;
  const n = t.date && left(t.date);
  return `<section class="card w-countdown" ${at}><h2><span>${esc(t.title || 'Countdown')}</span>${t.date ? `<small><button class="goal" data-do="countdown-edit" data-id="${t.id}">Change</button></small>` : ''}</h2>${t.date ? `<div class="big"><span class="num">${Math.abs(n)}</span><span>${n === 0 ? 'days. It is today' : `${Math.abs(n) === 1 ? 'day' : 'days'}${n < 0 ? ' ago' : ''}`}</span></div><p class="empty">${new Date(`${t.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>` : countdownForm(t)}</section>`;
}
export const countdownForm = (t) => `<form data-do="countdown"><input type="hidden" name="id" value="${t.id}"><input name="title" required maxlength="60" autocomplete="off" aria-label="What are you waiting for?" placeholder="What for?" value="${esc(t.title)}"><input name="date" type="date" required aria-label="The day" value="${esc(t.date)}"><button class="pill solid">Save</button></form>`;
