# Hideout

One page for your day: calendar, classes, tasks, habits, gym, projects and notes, in a hand-drawn napkin look. It runs on your own computer, on Windows and on a Mac.

![The Today page, with made-up data](docs/today.png)

## Get it on Windows 10 or 11

1. Download `Hideout-Windows.zip` from [Releases](../../releases/latest).
2. Right-click the zip, choose **Extract All**, and open the folder.
3. Double-click **Hideout.exe**.

Windows may say "Windows protected your PC", because the app has no paid signature. If you trust this page, click **More info**, then **Run anyway**. You can also read the code here and build it yourself with `windows/build.ps1`.

Closing the window leaves Hideout next to the clock. Right-click that icon to quit.

## Get it on a Mac

You need macOS 26 or newer and a Mac with Apple silicon (M1 or newer).

1. Download `Hideout-Mac.dmg` from [Releases](../../releases/latest) and open it.
2. Drag **Hideout** into **Applications**, and open it there.
3. macOS says it cannot check the app, because it has no paid Apple signature. Press **Done**. If you trust this page, open System Settings, Privacy & Security, scroll down and press **Open Anyway**. You do this once.

macOS may ask the same for the small helpers for Calendar, Reminders and iCloudEMS when you connect them.

Or build it yourself. You need [Node 24](https://nodejs.org) and Xcode's command line tools:

```
git clone https://github.com/gyroo-nyo/hideout.git
cd hideout
./build-mac.sh
open Hideout.app
```

Without the Mac app, `node server.mjs` and http://127.0.0.1:2027 in a browser work too.

## Choose a theme

Open **Appearance** from the left menu or the sparkle on Today. Choose Paper, Night, Auto, Pixel or Glass. Auto uses Night from 7 pm until 6 am.

Glass offers an AI-generated alpine photograph and a local picture picker (up to 25 MB). Removing a picture clears the wallpaper selection. An uploaded copy can remain in Hideout’s local pictures folder.

On Mac, **Wallspace** follows the last MP4 selected in Wallspace if it is available in its local wallpaper cache. Hideout checks once a minute while visible and plays the video on its own loop with no sound. It falls back to Alpine dusk if the file is unavailable. Pause playback in Appearance. Reduce Motion keeps it still.

## Daily dashboard

Press **⌘K** or **Ctrl K** to find projects, notes and agent sessions, capture an idea or add a target. Open **My board** to choose Morning, Build, College, Studio, Evening or Focus. Each layout remembers its own arrangement. Select apps in Workspace to launch them the next time you enter that layout.

Open **Widgets** to preview new widgets, choose a starting size or pin a widget across layouts. Pictures, stickies and countdowns travel with you. Use Edit board to adjust placement and size.

- **Memory** stores decisions and handoffs. **Agents** copies resume commands for indexed Claude and Codex sessions. Run them in their project folders. Enter plan reset times manually.
- **Studio** finds recent videos and GIFs in your projects. Preview with Quick Look on Mac. Ideas and releases are manual checklists.
- **Review** combines activity logs and snapshots taken while Today is open. **Money** tracks rupee expenses, a monthly budget and monthly renewals. Enter the original renewal date to handle short months.
- **Weather** sends your chosen city and its coordinates to [Open-Meteo](https://open-meteo.com/). Disconnect in Weather to stop requests.
- Layout snapshots, pinned choices, tracker entries, journal snapshots and sketches live in local browser storage. Clearing site data removes them. The current board uses the usual Hideout data folder.

Open **Work** on Today or press **8** outside a text field. Choose a project before starting a shell, Claude, Codex, Gemini or Ollama. Disabled buttons mean Hideout could not locate that command. The computer prompts before each start. Terminal tabs run with your account’s permissions. They survive page switches within Hideout. End a session with × and confirm. Sessions expire after five minutes without a connected client.

In **Work → Recent sessions**, use **Copy resume command**, then paste into Shell in the original project. This uses local Claude and Codex indexes. Open **College → Assignments & exams** to add, edit or complete a deadline. Use **Paste attendance from iCloudEMS** below the timetable to import copied attendance without connecting a phone.

## Set it up

Open **Calendar** and scroll to **Your folders** and **Connected apps**. Everything is off until you connect it.

| | Windows | Mac |
|---|---|---|
| Calendar | Private link from Google, Outlook or iCloud | Apple Calendar, or a link |
| Reminders | Kept in Hideout, shown next to the clock when due | Apple Reminders |
| Mail | Classic Outlook only. The new Outlook cannot be read | Apple Mail |
| Music | Spotify, Apple Music and most players | Apple Music, with playlists |
| College | [Android phone by cable](#college-classes-from-an-android-phone), or type it | iCloudEMS app, read twice a day, or an Android phone |
| GitHub | With the [GitHub command line app](https://cli.github.com) | The same |
| LeetCode | Your public name | The same |
| Notes | Any folder of Markdown notes, for example an Obsidian vault | The same |

## How it connects to your apps

- Every person runs their own Hideout, on their own computer. It talks only to the apps on that same computer.
- Nothing goes through another person's computer. Your friend's Hideout cannot see your data, and yours cannot see theirs.
- Everything is off until you press **Connect**. On a Mac, macOS then asks you about each app, and you can say no.

## College classes from an Android phone

Hideout can read your timetable, attendance and holidays from the iCloudEMS app on an Android phone, with a USB cable. This works on Windows, and on a Mac if you choose **Android phone** on the College page. iPhones cannot do this.

**This is new, and it is not tested on a real phone yet.** Please [tell me what happens](../../issues).

Open **College**, press **Set up**, and follow the steps there:

1. Get Google's phone tool: press **Install**. It comes from Google, under [Google's terms](https://developer.android.com/tools/releases/platform-tools). On a Mac this needs [Homebrew](https://brew.sh).
2. On the phone, open Settings, About phone, and tap "Build number" seven times. Then open Settings, System, Developer options, and turn on "USB debugging". The names differ a little by brand. On Xiaomi, Redmi and POCO, also turn on "USB debugging (Security settings)".
3. Plug in the cable. The phone asks "Allow USB debugging?". Tap **Allow**.
4. Open iCloudEMS on the phone and log in. You do this once. Keep the phone unlocked.
5. Press **Sync now**, and leave the phone alone. The first time can take half an hour.

**Stay safe.** USB debugging gives a connected computer wide control of the phone. Turn it off when you are not syncing, and tap Allow only for your own computer.

**What it does on the phone.** It opens iCloudEMS, reads the text on the screen, and presses only menu buttons, arrows and days. It never types and never logs in. It starts only when you press **Sync now**. What it reads stays on your computer.

**If Install does not work.** Download the tool from [Google's page](https://developer.android.com/tools/releases/platform-tools) and unpack it. Put the folder `platform-tools` in `%LOCALAPPDATA%\Android\Sdk` on Windows, or in `Library/Android/sdk` in your home folder on a Mac. Then press **Sync now**.

**If a sync fails.** The College page says what is missing. Hideout also writes what it saw to `phone-last.json` in its data folder. That file can contain personal details, such as your name and your attendance. Look at it before you share it with anyone.

![The College page, with made-up data](docs/college.png)

**No Android phone?** Type your timetable on the College page, and paste the attendance page from iCloudEMS there. Is a friend already reading iCloudEMS with Hideout? Their College page shows the timetable as text. Copy it into yours.

## Napkin

Ask anything, and Claude, Codex or Gemini explains it from zero, as a moving drawing. Ask for a coding problem, and an example runs through the code line by line.

![A Napkin lesson: a flip-flop drawn with real gates, its timing lines, and the explanation beside it](docs/napkin.png)

- Play it, go step by step, or open it full screen. Some steps ask you to guess first.
- A simple question gets a short answer, without a drawing.
- Every topic stays in the list on the left, and you can search it. **New** starts a clean page.
- **Draw on it** copies the picture to a drawing space, where you can move every part.
- Choose **Style** to show or hide the drawing controls. Hideout remembers your choice.
- Right-click a shape or closed freehand outline and choose **Put a picture in it**. The whole picture fits by default. Right-click again to switch between **Fill the shape with it** and **Show the whole picture**. If an older drawing only has a cropped copy, use **Change the picture** to choose the original again.
- **Clear page**, **Clear drawing** and **Delete** all have Undo.

It uses their command line apps (`claude`, `codex`, `agy`) and your own account, so install and log in to the one you want first.

## Your data

- It stays on your computer. Hideout has no account, no server of its own and no tracking.
- On Windows it is in `%LOCALAPPDATA%\Hideout`. On a Mac it is in `Library/Application Support/Hideout` in your home folder, or in the `data` folder if you built Hideout yourself. A newer download keeps it. Your notes stay in the folder you choose.
- The server answers only to your own computer.
- A calendar link works like a password. Hideout keeps it in your data folder and never shows it again.
- When you ask for an explanation, your question goes to the service you picked. So do the page or the project files, if you chose to include them. The bar shows which project files were sent.

## For developers

No packages: Node's standard library and plain HTML, CSS and JavaScript. [How it works](docs/HOW-IT-WORKS.md) has the details.

```
node --test test.mjs android.test.mjs   # all tests, with made-up data and fake programs
node demo.mjs ~/hideout-demo  # makes a demo data set and prints how to start it
```

## Licence

[MIT](LICENSE). Fonts and the drawing board are by other people: [THIRD-PARTY.md](THIRD-PARTY.md).
