// Unread mail, newest first. Never opens Mail by itself. Run by server.mjs with osascript.
function run() {
  const Mail = Application('Mail');
  if (!Mail.running()) return JSON.stringify({ open: false });
  const box = Mail.inbox, list = [], count = Math.min(box.messages.length, 15);
  for (let i = 0; i < count && list.length < 3; i++) {
    const m = box.messages[i];
    if (!m.readStatus()) list.push({ from: m.sender().replace(/\s*<[^>]*>\s*$/, '').replace(/^"|"$/g, ''), subject: m.subject() || '(no subject)' });
  }
  return JSON.stringify({ open: true, unread: box.unreadCount(), list });
}
