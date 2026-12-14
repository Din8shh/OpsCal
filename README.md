# OpsCal: Goal Tracker

Live site: https://din8shh.github.io/OpsCal/

A tracker for the business goals of the year. Every goal is a route from its first task to its target date. The site answers three questions for each goal: will we make it, where are we, and what is the critical blocker.

- **Data** lives in a Google Sheet (tabs: Goals, Tasks, Teams & People, Settings).
- **Service**: a small Google Apps Script web app attached to the Sheet. It reads the Sheet for the website and writes changes made in Edit mode. Writes need the edit passcode.
- **Website**: static files in `site/`, published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`. The site asks for a view code once per device.

Until the service address is filled in, the website runs in **demo mode** with sample goals, so it can be tried safely.

## One-time setup (about 10 minutes)

1. **Open the Sheet** and choose **Extensions > Apps Script**.
2. Delete what is in `Code.gs` there, and paste the whole of [`apps-script/Code.gs`](apps-script/Code.gs) from this repository.
3. At the top of the pasted code, change the two codes:
   - `VIEW_CODE`: everyone types this once per device to open the website.
   - `EDIT_PASSCODE`: only the strategy team uses this, to unlock Edit mode.
4. Click **Save**, choose the function **setup** in the toolbar and click **Run**. Google asks for permission the first time: allow it.
   Setup creates the tabs and headers, stores the two codes in Script Properties (never in the Sheet), and adds a daily refresh at 6 AM.
5. After setup has run, you can put the two codes back to `change-me-...` in the editor and save. The real codes stay stored in Script Properties.
6. Choose **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).
7. Put that URL in [`site/config.js`](site/config.js) as `API_URL` (or send it to Claude to commit).
8. Share the website address and the view code with the teams.

To change a code later: open Apps Script, put the new code in the constant, run **setup** again.

After editing `Code.gs` in a later version, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## How the rules work

- **Health** of a goal
  - *Late*: the planned finish (the latest open-task deadline) is after the target date, or the target date has passed.
  - *At risk*: any open task is overdue, delayed or blocked.
  - *On track*: otherwise.
- **Critical path**: from the task that finishes last, walk back through the dependency that finishes latest. These are the steps that move the goal date.
- **Critical blocker**: the open task holding the goal back the most. Blocked tasks first, then the most days overdue or delayed. It shows how many tasks wait on it.
- **Days to spare** = target date minus planned finish. Negative means late.
- The original **due date is never overwritten**. A move goes into *Revised due date*, and *Delayed by* counts from the original due date.
- **Pending** = not done and overdue, or due within 7 days (change the window on the Settings tab).
- *Delayed* needs a revised date and a reason. *Blocked* needs a reason. *Done* records the date.
- Only *Not started* tasks can be removed.
- A new person typed into a form is added to Teams & People with their team.

## Repository

| Path | What it is |
| --- | --- |
| `site/` | The website (no build step). `logic.js` holds the shared rules. |
| `apps-script/server.js` | The service source. |
| `apps-script/Code.gs` | Generated: service plus shared rules, ready to paste. |
| `tools/build-gs.js` | Rebuilds `Code.gs`: `node tools/build-gs.js` |
| `test/` | `node test/logic.test.js` and `node test/server.test.js` |

Run the site locally with `cd site && python3 -m http.server 8000`.
