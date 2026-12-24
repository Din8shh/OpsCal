# OpsCal: Goal Tracker

Live site: https://din8shh.github.io/OpsCal/

A tracker for the business goals of the year. Each **goal** has a target date and is planned backwards into **milestones**, and each milestone into **tasks**. An **approval** is a task whose owner is the approver, so sign-off chains show up as real steps.

- **Data** lives in a Google Sheet (tabs: Goals, Goal states, Milestones, Tasks, Updates, Teams & People, Settings, and for the operations calendar Seasons, Season states, Season steps, OSM counts, Plan changes, Calendar items).
- **Service**: a small Google Apps Script web app attached to the Sheet. It hands the records to the website and saves changes. Saving needs the edit passcode.
- **Website**: static files in `site/`, published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`. The site asks for a view code once per device.
- The website shows a change straight away, then saves it to the Sheet. Anyone can click **New** or **Add task**; the first time they save, the site asks for the edit passcode and their name, and remembers both on that device.

Until the service address is filled in, the website runs in **demo mode** with sample goals, so it can be tried safely.

## The design (v10, the step track)

Every goal is a numbered run of **steps** (the Sheet calls them milestones; their dates set their order), and every task sits under a step. The look follows six rules: position means the step a place has reached; every state of a goal is on screen once; steps always carry their number and name; problems are written as sentences; nothing speaks up when all is fine; one layout everywhere. The shapes ●▲■ mean health and nothing else.

- **Home** is one card with a band per goal, worst first: the goal's name, health and *Step n of N*; the numbered steps with a chip for each state under the step it has reached (a state that has finished every step sits under the target flag); the target date and days left; and up to two written problems ("Madhya Pradesh: Factory licence is blocked..."). Under it are *Needs action*, *Next 14 days* and *Updates*. Confidential goals stay hidden unless shown.
- A **goal page** has three tabs. **Steps** is a grid of states by steps (what each state is doing on each step, in words) with the goal's tasks grouped under their numbered steps; **Edit plan** adds, edits and removes steps and tasks there. **Timeline** puts the goal's steps on a time axis with one line per state. **Story** has the updates and the goal's details. A chip on Home opens the goal at that state.
- **Goals** lists every goal with where it stands (*Step n of N*). **Work** lists what needs action, what is due this week, all open work and what is done, with a person and state filter and search. **People** shows each team's load and the team directory, and is where people, teams and state heads are added.
- **Jump to** (**Ctrl K** or **Cmd K**, or **/**) finds any page, goal, step, task or person, or runs a command. The sidebar folds to a rail with **Ctrl \\** (**Cmd \\** on a Mac).
- **Nudge** writes a ready message for a person. Nothing is sent from the tracker: copy it, or open it in WhatsApp or email and send it yourself.
- **Calendar** is the operations calendar for the machine seasons (kharif in all four states, rabi in Punjab and Haryana): the parts estimate, approval, parts order, parts arriving and OSM for each state, worked back from the date the machines must be ready. **Month** is a real calendar with what happened, what is due and what is late on each day; **Year** shows each step across the year; **States** shows each state's steps. *Record update* (a step's dates or the machine counts), *Change plan* (always with a reason; the first plan is kept), *Add item* and *Season settings* (ready date, last day, technicians, the Rajasthan split, return dates) change it. Every form shows what the change does to the ready date before saving, and each save can be undone from the message that confirms it. Status and days late are worked out on the page and never stored.
- **Review** is a full-screen, page-by-page view for meetings: the Home bands, then each goal with its grid. Confidential goals are always left out of it.
- **New goal** opens a planner that asks one question at a time and plans steps backwards from the target date, with a live preview of the goal's Home band.

## On a phone, and installed as an app

- Below 680 pixels wide the same pages take a phone shape: the sidebar becomes a top bar (Jump to, **+**, You) and a tab bar at the bottom (Home, Goals, Work, People, Review). Home bands stack their steps under the goal; the goal page shows one block per state instead of the grid; task details come up from the bottom (pull the top bar down to close). The round button at the top right opens **You**: name, Show confidential, light or dark, Refresh now, Review and the edit passcode.
- Pace is an installable web app (`manifest.webmanifest`, `icons/`, `sw.js`). On Android a sheet offers **Install** by itself (at most once a week, and never once installed), and an **Install app** button stays in the header. iPhone gets the Safari steps (Share, Add to Home Screen, Open as Web App). The **Install Pace** page (`#install`, linked from You and the footer) always has the steps for Android, iPhone and computers.
- `sw.js` keeps Pace's own files on the device, so the app opens with no signal and shows the last copy of the data, with a line saying so. Changes are not queued while offline: they are refused with a clear message. The data itself never goes through `sw.js`.
- After each start, `sw.js` compares its files with the site. When a new version is published, the open app says **A newer Pace is ready** with a **Reload** button, and the next start uses it anyway. Change the `FILES` list in `sw.js` when a new file is added to the site.
- To stop the offline copy, publish an `sw.js` that unregisters itself. Do not just delete `sw.js`: phones that already have it keep using it.

## Speed

- The website keeps the last copy of the data on the device and draws it at once on the next visit, then asks the service only "anything new?". The answer is a few bytes when nothing changed.
- The data request starts in `index.html`, before the scripts have loaded. The website is one script and one stylesheet.
- The service keeps a ready copy of the data in Apps Script's cache, so most visits do not read the Sheet at all. Any save, a hand edit in the Sheet (an *onEdit* trigger) or the daily recalculation marks the copy as old.
- A save writes only the rows that changed and sends the fresh copy back in the same reply.
- The open website checks for changes every 3 minutes while it is on screen, and when someone comes back to the tab. **Refresh now** at the bottom reads the Sheet directly.

## One-time setup (about 10 minutes)

1. **Open the Sheet** and choose **Extensions > Apps Script**.
2. Delete what is in `Code.gs` there, and paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs) from this repository.
3. At the top of the pasted code, change the two codes:
   - `VIEW_CODE`: everyone types this once per device to open the website.
   - `EDIT_PASSCODE`: only the strategy team has this. The site asks for it the first time someone saves a change.
4. Click **Save**, choose the function **setup** in the toolbar and click **Run**. Google asks for permission the first time: allow it.
   Setup creates the tabs and headers, stores the two codes in Script Properties (never in the Sheet), and adds a daily refresh at 6 AM.
5. After setup has run, you can put the two codes back to `change-me-...` in the editor and save. The real codes stay stored in Script Properties.
6. Choose **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
7. Put that URL in [`site/config.js`](site/config.js) as `API_URL` (or send it to Claude to commit).
8. Share the website address and the view code with the teams.

To change a code later: open Apps Script, put the new code in the constant, run **setup** again.

Upgrading from an earlier version: paste the new `Code.gs`, run **setup** again (it adds the new tab, columns and settings and keeps your rows), then deploy a new version.

The operations calendar's starting seasons (dates, machine counts, lead times) are never in this repository. `START_SEASONS` in `Code.gs` is `null` here; the copy pasted into Apps Script has the real template filled in, and setup writes it once, only while the Seasons tab is empty. Until setup has run, the calendar tabs are missing and the rest of the site works as before; the Calendar page says it is not switched on yet. The Pace version adds *Start date*, *Time used* and *Work done* to the Goals tab; existing goals start counting time from their earliest task.

After editing `Code.gs` in a later version, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## How the rules work

- **Goal health**
  - *Off track*: the forecast finish (the latest open task or milestone date) is after the target date, or the target date has passed with work still open.
  - *At risk*: any open task is overdue, blocked or sent back, an approval has been waiting longer than the Settings value (3 days), or a milestone is late. A task moved to a new date (*Delayed*) is not at risk while it is within that new date; it shows "Re-planned +N days".
  - *On track*: otherwise. Achieved, On hold and Dropped goals show their state instead.
- **Holding things up**: the open task in the worst trouble. Blocked and sent-back work first, then the most days late. It shows how many tasks wait on it.
- **Days to spare** = target date minus forecast finish. Negative means late.
- **Needs attention**: blocked or sent back, overdue, delayed, an approval waiting longer than 3 days, or due within 7 days. Both windows are on the Settings tab.
- The original **due date is never overwritten**. A move goes into *Revised due date*, and *Delayed by* counts from the original date.
- *Delayed* needs a reason and a new date that is after the planned date and not in the past. *Blocked* and *Sent back* need a reason. *Done* and *Approved* record the date, which can't be in the future. Marking something done while it still waits on another task is allowed, with a note.
- *Cancelled* closes a task or approval without doing it; it stays on record but no longer counts towards progress or health.
- Only *Not started* tasks (and approvals still waiting) can be deleted; anything else can be set to Cancelled. A goal with started work cannot be deleted: mark it Dropped instead. Deleting a goal removes its updates and any links from other goals' tasks, and the deletion is logged.
- IDs are never reused. The highest number given out is kept on the Settings tab (*Last IDs*); don't edit it.
- If two people edit the same task, goal or milestone at once, only the fields each person changed are saved. If both changed the same field, the second person is told who changed it and asked to refresh.
- Text is stored as plain text in the Sheet, so a title starting with "=" is never run as a formula and "1/4" never turns into a date.
- *Your name* (asked when editing is unlocked) is typed by each person and not checked: the edit passcode is shared, so the name is only as reliable as the team.
- The open website checks for changes every 3 minutes while it is on screen, and shows when it last did.
- **File links**: a goal, a milestone and a task can each have one *File link* (a Google Sheet, an Excel file on OneDrive or SharePoint, or any web address). It shows as an *Open file* link on the goal page, a file icon next to milestones and tasks, and under *Files* in a task's panel, which also lists its milestone's and goal's files. The link has to be shared in Google or Microsoft for people to open it; the tracker only stores the address.
- Every change is written to the **Updates** tab with who made it and when. People can also post notes.
- A new person typed as an owner is added to Teams & People with their team.
- **States**: a goal covers one or more states (list on the Settings tab), each with its own target date on the *Goal states* tab. The goal's target is the latest of them, and the goal is only as healthy as its worst state. A milestone or task with no states listed applies to all of the goal's states. Adding a state to a goal does not spread existing work to it. Removing a state deletes tasks only for that state that have not started and marks started ones Cancelled. A task "repeated in each state" becomes linked copies (same *Repeat group*), one per state, each with its own owner, date and status. Each state's head is suggested as that copy's owner, and anyone from the team directory can be picked instead. The team directory (Teams > People, saved on the Teams & People tab with Role, Works in states and State head of) feeds every owner and approver dropdown.
- **Confidential goals**: people who open the site with the view code never receive them, or their milestones, tasks and updates. A task they can see that waits on a confidential task shows "a confidential task" instead of its name. The edit passcode is never put in a web address. After 30 wrong edit passcodes (or 100 wrong view codes) in a clock hour, that code is refused for the rest of the hour. The count is shared by everyone. Even with the edit passcode they stay hidden until someone turns on *Show confidential goals*, which lasts until the tab closes.
- **Approval chains**: Head office, then Business Head, then Finance by default (Settings: *Approval chain*); any step can be left out. Each step waits for the one before it, and the first can wait for a request task. When a step is *Sent back*, the request reopens with the reason; when the request is marked done again, the chain starts over from the first step, so everyone checks the changed request. Steps can only be approved in order.
- **Blockers** record the kind (internal team, external party, decision needed, money or budget), who has to clear it and when. A blocker is escalated to the goal owner after 1 day and to the Business Head after 3 days (Settings: *Escalate blockers after (days)*), and flagged once it is past its expected clear date.

## Repository

| Path | What it is |
| --- | --- |
| `site/` | The website as published. `logic.js` holds the rules, `season.js` the operations calendar's rules and its Sheet converters, and `actions.js` the changes; all three are shared with the service. `app.js` is generated. |
| `src/app/` | The website's screens, in parts. Rebuild `site/app.js` after a change: `node tools/build-app.js` |
| `apps-script/server.js` | The service source. |
| `apps-script/Code.gs` | Generated: service plus the shared rules and changes, ready to paste. |
| `tools/build-gs.js` | Rebuilds `Code.gs`: `node tools/build-gs.js` |
| `site/sw.js`, `site/manifest.webmanifest`, `site/icons/` | What makes Pace installable and open offline. |
| `test/` | `node test/logic.test.js`, `node test/actions.test.js`, `node test/server.test.js`, `node test/season.test.js` and `node test/calendar.test.js`. `test/fake-gas.js` runs `Code.gs` against a pretend Sheet. The calendar's rule cases (`season-cases.js`) run on made-up data; their answers (`season.expect.json`) come from the frozen design's own engine. |

Run the site locally with `cd site && python3 -m http.server 8000`.

## Housekeeping

- **Each April**, copy the Updates tab to a new spreadsheet named for the year just ended, then delete its rows (keep the header). The website only loads the latest 1,500 updates, and a smaller tab keeps saving fast.
