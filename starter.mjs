// The notes Hideout reads and writes. Only missing ones are made, so it is safe in a folder that already has notes.
import fs from 'node:fs';
import path from 'node:path';

export const TODAY_NOTE = '🏠 TODAY.md', APPLY_NOTE = '🧭 Plan/🎯 Where to Apply.md', DSA_NOTE = '⚔️ Training/⚔️ DSA Training Log.md', DAILY_TEMPLATE = 'Templates/Daily.md';
const NOTES = {
  [TODAY_NOTE]: "# 🏠 TODAY\n\n## ⚡ THIS WEEK'S MISSION\n- [ ] Write what matters this week here\n",
  [APPLY_NOTE]: '# 🎯 Where to Apply\n\n## ⏭️ Next up\n\n## 📅 Programs with dates\n| When | What | Link |\n|---|---|---|\n',
  [DSA_NOTE]: '# ⚔️ DSA Training Log\n\nA solved LeetCode problem with the same name gets its ✅ here.\n\n| # | Problem | Difficulty | Status |\n|---|---|---|---|\n| 1 | Two Sum | Easy | ⬜ |\n| 2 | Valid Parentheses | Easy | ⬜ |\n| 3 | Number of Islands | Medium | ⬜ |\n',
  [DAILY_TEMPLATE]: "# 📅 {{date:dddd, D MMM YYYY}}\n\n## 🎯 Today's 3\n- [ ] \n- [ ] \n- [ ] \n\n## 🔁 Every day\n- [ ] 1 h focused block, phone away\n- [ ] 1 line in the log below\n\n## 📝 Log\n- **Did:** \n- **Learned:** \n- **Tomorrow:** \n",
};
export function starterNotes(vault) {
  for (const [rel, text] of Object.entries(NOTES)) {
    const file = path.join(vault, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try { fs.writeFileSync(file, text, { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
}
