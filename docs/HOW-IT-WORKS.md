# How Hideout works

`server.mjs` reads your files and apps and answers on `127.0.0.1:2027`. The page in `public/` asks it for `/api/state` every 20 seconds. The Mac app (`app/`) and the Windows app (`windows/`) are windows around that page, with an icon in the menu bar or next to the clock.

| File | What it does |
|---|---|
| `system.mjs` | Where Mac and Windows differ: finding programs and opening things |
| `starter.mjs` | The notes made on the first start |
| `android.mjs` | Reads iCloudEMS on an Android phone through Google's `adb`: opens the app, reads the text on the screen, presses menu buttons, arrows and days. Runs only after a click on Sync now |
| `ics.mjs` | Reads calendar links: time zones, repeats, moved and cancelled events |
| `public/now.js` | What fits in your free time, and how many classes you can skip |
| `public/understand.js` | "Tell me your day": which sentence goes where |
| `public/zine.js`, `napkin.js` | Notes as napkins, the topics and the ask box |
| `public/figure.js`, `icons.js` | Turns an answer (JSON, checked against a schema) into drawn parts. No model writes SVG or code that runs |
| `public/diagram.js` | Real diagrams: places the parts, finds a way for every wire, and works out the value of every gate, so a wrong answer is sent back |
| `public/film.js` | Plays the steps. Every part has a name, so a part that is in two steps moves instead of being drawn again |
| `calendar/`, `reminders/`, `college/`, `apps/` | Helpers for Apple's apps and for iCloudEMS on the Mac. Mac only |
| `windows/*.ps1` | Music and Outlook on Windows |
| `draw/` | Rebuilds the drawing board |

## Rules the code keeps

- Every change needs the header `X-Dark-Hour: 1`, JSON, and this page as its origin, so another website cannot use the server.
- Paths are checked after symlinks are followed. Only Markdown notes in your notes folder and top folders in your projects folder can be opened.
- Notes are changed one line at a time, and nothing else in the file moves.
- Text from you never reaches a shell. The AI programs get it through stdin, run in an empty folder, and have their tools turned off as far as each program allows.
- Project files with names like `.env`, `secret` or `token` are never sent to an AI.

## Settings without a button

Environment variables: `PORT`, `DATA`, `VAULT`, `PROJECTS`. The models are in `data/setup.json`, for example `{ "models": { "claude": "opus" } }`.
