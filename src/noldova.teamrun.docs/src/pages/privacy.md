# Privacy and network

TeamRun keeps your chats on your computer and sends nothing to Noldova but its update checks.
This page lists what it keeps, every address it connects to, and what it doesn't send.

## What TeamRun keeps

- **Your chats, teammates and settings** are in TeamRun's database on your computer, with the branches your teammates pushed, their pull requests, and the issues that messages to them named or that were given to them.
  Deleting a chat keeps all three; deleting the teammate deletes them.
  For an issue given to a teammate or taken away from one, TeamRun can keep the repository and number after that, without the teammate.
  This computer's own settings, such as **Check for updates** and the tray's, are kept in its device folder instead.
  Before an update installs and before TeamRun changes its database's layout, it keeps a backup of the database, and keeps only the last one of each.
  With [Daily backup](settings.md#data) on, it also tries to make one each day and keeps the newest that passed its check.
  When a saved message lost part of its data, the older daily backup stays until that is brought back or you let the backup go in Settings.
- **An unsent message that couldn't be saved** when you closed the window or quit is kept in `kept-texts.json` in TeamRun's device folder, with its chat's title and id, as plain text and not encrypted.
  Other people's accounts on this computer can't read it, except an administrator's.
  When TeamRun runs as administrator on Windows, the file is `elevated-kept-texts.json`.
  TeamRun removes the text once it's saved with the chat, sent or cleared, or when it finds at the next start that the chat was deleted; the file goes with its last text.
  Until then it stays there, however long that takes.
- **Provider accounts.**
  Each provider's own tool keeps its sign-in.
  If you choose a saved key for [Claude Code](providers.md#claude-code), [Codex](providers.md#codex) or [Pi](providers.md#pi), TeamRun hands it to that tool.
  For Pi, TeamRun opens the profile's sign-in file, `auth.json`, whenever it starts Pi: it adds or removes only an entry of its own, which holds no key, and keeps nothing it reads there.
  Antigravity's CLI keeps its sign-in in your computer's keychain, which TeamRun never reads; TeamRun asks the CLI whether it is signed in.
- **What a sign-in check answers:** whether a provider is signed in, and the email or user name, plan, organization and sign-in method where the provider's tool gives them.
  For OpenCode, Antigravity, Pi, fx and Muse Code it keeps only whether the provider is signed in.
- **Each reply** keeps which provider, model, effort and speed answered it, but not your email, plan, organization or sign-in method, so signing out or removing a provider leaves none of them in a chat.
- **Secrets you give TeamRun:** [API keys](settings.md#api-keys), a local ACP command's values, an MCP server's saved secrets and its sign-in tokens, and your sign-ins to GitHub and Azure DevOps, are saved encrypted in TeamRun's data folder.
  Your system's secret store protects the key that opens them.
  When you remove an API key, TeamRun's database keeps its length and two one-way fingerprints of the whole key, on this computer only and for good, so the key stays hidden where Claude Code quoted it; [API keys](settings.md#api-keys) says what that covers.
- **Your own MCP servers:** TeamRun reads your providers' MCP settings to list them, and keeps only the servers' names.
- **What sites keep in the browser:** the cookies, sign-ins and other data of the sites you and your teammates open, and a cache of their files, so pages load faster.
  **Delete what sites saved…** in Settings deletes what the sites in your own tabs keep.
- **The browser's bookmarks:** the pages you keep with the star, with their names, folders and icons, are in the browser's own database on your computer.
  A bookmark you removed can stay in that database's free space until it's written over, and in its daily backup until a newer one replaces it.
- **The browser's history:** the addresses and titles of the pages you visit in tabs of your own, when you visited them and their sites' icons are kept on your computer only, in a file of their own that is in no backup of TeamRun's.
  Shortly after it starts and then once a day, TeamRun deletes visits older than 90 days and, beyond 50,000 visits, the oldest ones.
  Pages of a chat's Browser page and pages a teammate opened aren't in it.
  The zoom you gave a site is kept there too, until you go back to the usual size, for at most 2,000 sites in your own tabs and as many in the chats of each workspace.
  In your own tabs it also goes with the site's last page in the history, or 90 days after you gave it when the history has no page of that site.
  In a workspace's chats it also goes when you choose **Cookies and sign-ins** in **Clear browsing data…** in a chat's Browser page there.
  A page you remove is overwritten in the file about a second later; if another program is using the file just then, TeamRun tries again until it's done.
  Meanwhile a copy of the pages that stay is beside the file; after a crash, that copy goes when the history is next opened.
  The names of sites you removed can stay in the file, so that the address field stops completing them.
  Turn off **Save history** in [Settings](settings.md) to add no new pages.
  [Find a page you visited](browser.md#find-a-page-you-visited) says how to remove them.
- **The browser's open tabs:** the address and icon of each open page, and the title of each tab of your own, are kept in the browser's own database, so the tabs come back after a restart.
  They go when you close the tab, but can stay in the same two places as a removed bookmark.
- **The pages behind each open tab of your own:** up to 50 for its Back and Forward, with the text you typed there, until you close the tab.
  They are encrypted with your system's secret storage; without one, they aren't kept on the disk, and those of a sleeping tab stay in memory until TeamRun ends.
  A page on which you filled in a password, a card's number or a one-time code keeps no text, as far as TeamRun can tell such a field.
  Removing a site or a page from the history removes it here too.
  **Clear history…** removes all of them, and so does **Clear browsing data…** when you choose **History**, whatever the time, or **Cookies and sign-ins** there.
  **Save history** doesn't change them.
- **What you answered to sites:** for each site, the browser keeps whether you allowed or blocked the camera, the microphone or reading what you copied, on your computer only and also after a restart.
  **Clear browsing data…** in a tab's **More** menu deletes these answers when you choose **Your answers to sites** there; [Site details](browser.md#when-a-site-asks-for-your-camera-microphone-or-what-you-copied) changes a single one.
- **The tabs you closed last:** the browser remembers the last 25 tabs of your own that you closed, with their addresses, titles and icons, in memory only, so the list is gone once TeamRun ends.
  When the browser [starts with one tab only](browser.md#choose-what-opens-at-the-start), your own tabs from last time are in that list too, so it can then hold more than 25.
- **Checks of a teammate's work:** what the checker named, the author's answers and, when a command fails or takes too long, up to the last 4,000 characters of its output, with the names of the files that changed and a one-way fingerprint of each.
  They go with the chat.
  TeamRun also keeps which build and test commands you ticked in which folder, and which folders you said are [private](settings.md#private-folders).
- **Files of a deleted chat:** its attachments, pages, scratch folder and own work folder go with it, and a file that can't be removed then is removed at a later start.
  Files the database has no record of, such as a chat's after an older copy of the database is put back, stay in TeamRun's data folder until you remove them.
  Settings lists them under [Files without a chat](settings.md#files-without-a-chat).
- **Earlier copies:** deleted data can stay in the database file's free space until it's written over, and in its backups until newer ones replace them.
  With the daily backup, that is a day or so while TeamRun runs, or longer while an older one is kept because part of a message is missing; turned off, the last daily one stays until you delete it.

### Where it's kept

TeamRun's data folder, `.noldova/teamrun` in your home folder, holds the database, attachments, the folders of chats without a project, the pages teammates show you, the providers' profile folders, and the tools TeamRun installed.
Its `backups` folder holds the database's backups: the last daily one with any older ones that are kept, the last one taken before an update and the last one taken before a change to the database's layout.
Older ones are removed once TeamRun has started successfully, and the backup a start still needs is never removed.
The secrets you give TeamRun are there too, encrypted, as above.

What belongs to this computer is in a device folder of its own, in your system's local application data: `Noldova/TeamRun` on Windows and macOS, `noldova/teamrun` on Linux.
It holds this computer's random identity and last appearance, the tray and update settings, the date of the last update check marked `daily`, each installation's record, and any unsent message that couldn't be saved.
**Show in folder**, in Settings › TeamRun › **Data folder**, shows the database.

## What TeamRun sends to Noldova

Only its update checks, to `updates.teamrun.noldova.com`:

- A check names TeamRun's version, your system and your processor, such as `teamrun/0.0.8 (win32; x64)`.
  It carries no cookie, account, install number or file path.
- The first check of each day adds `daily`, so Noldova can count how many copies are in use each day, by version, system and processor.
- Settings' **Check for updates** decides when: **Automatically**, **Only at start**, or **Only when I ask**, which sends a check only when you choose Check for updates.
- An update itself downloads from GitHub's release file hosts, `release-assets.githubusercontent.com` and `objects.githubusercontent.com`.

That check, with its once-a-day count, is all TeamRun sends Noldova: no crash reports, and nothing of your chats.
When a window stops responding, TeamRun offers to wait or reload it; when its page stops, it offers to reload it or quit, and offers its log folder if it stops again within 10 seconds of a reload.
Nothing is sent.

## What stays on your computer

- **Outside sessions** listen only on your own computer, `127.0.0.1`, and only while you turn them on.
- **Pages** teammates show you are served on `127.0.0.1` too, with a key that changes each time TeamRun starts.

### Provider processes

On every system, Grok, OpenCode, Muse Code, fx, agents from the ACP catalogue and local ACP commands start in the chat's folder for a reply.
For work without a chat folder, such as checking sign-in, they start in a separate folder in TeamRun's data folder.
On macOS this avoids prompts for access to Desktop, Documents and Downloads just from starting in your home folder.

Pi's shell, its commands and your own Pi MCP servers don't inherit the token Pi uses to call TeamRun's tools.
TeamRun also filters the environment it passes to Antigravity.
It leaves out other providers' settings and variables such as `DB_PASS`, `MYSQL_PWD`, `SESSION_COOKIE` and `API_JWT`.

## Checks TeamRun makes on its own

The same **Check for updates** setting also lets TeamRun check for newer versions of Claude Code, Codex and GitHub Copilot, whether TeamRun or npm installed them, of OpenCode and Pi installed with npm, of Antigravity, and of the ACP agents you added from the registry.
Until Noldova Desktop has read your choice as the app starts, TeamRun counts it as **Automatically**, so these checks can run at start-up; set it to **Only when I ask** and they run only when you choose **Check for updates** or refresh **Your providers** in Settings' Providers tab.
With **Automatically**, they run every 6 hours too, and TeamRun then downloads a provider's new version by itself unless Settings' [**Update providers**](settings.md#teammates-and-providers) is **Ask**.
Where it downloads from is in the next section's table.

| What TeamRun checks | TeamRun connects to |
|---|---|
| Claude Code's version | `downloads.claude.ai` |
| Codex's version | `releases.openai.com`, and `api.github.com` if that fails |
| The Codex app server, which TeamRun downloads itself | `api.github.com`, then `github.com` and GitHub's release file hosts, `release-assets.githubusercontent.com` and `objects.githubusercontent.com` |
| GitHub Copilot's version | `api.github.com` |
| The version of Claude Code, Codex, GitHub Copilot, OpenCode or Pi installed with npm | `registry.npmjs.org` |
| Antigravity's version | Google's update feed for the Antigravity CLI, `antigravity-cli-auto-updater-974169037036.us-central1.run.app` |
| The versions of the ACP agents you added from the registry | `cdn.agentclientprotocol.com` |

While **Block ads and trackers** is on, as it is by default, TeamRun's browser also downloads what it blocks by, whatever **Check for updates** is set to:

| What TeamRun downloads | When | TeamRun connects to |
|---|---|---|
| EasyList and EasyPrivacy | as TeamRun starts for the first time, even if you never open the browser, then once a day, and when you choose **Update now** | `easylist.to` |
| uBlock Origin's five filter lists | at the same moments | `ublockorigin.github.io` |
| AdGuard's list of disguised trackers | at the same moments | `raw.githubusercontent.com` |
| One fixed release of uBlock Origin, for its scriptlets | once, with the first lists while **Run scriptlets on pages** is on, and again only when TeamRun moves to another release of it | `addons.mozilla.org`, or `github.com` and GitHub's release file hosts if that fails |

When a list or the scriptlets can't be downloaded, TeamRun tries again within an hour.
These requests don't name the pages you open: TeamRun checks each page's requests against the lists on your computer.
With **Block ads and trackers** off, TeamRun downloads them only when you choose **Update now** on Settings' **Filter lists** page.

While you are signed in to GitHub, TeamRun also reads, from `api.github.com`, the issues, pull requests, branches, Actions runs and commits a chat links to, the pull request of a chat folder's branch, the open pull requests of the GitHub repositories your teammates pushed to, and the issues your teammates work on, to show them.
When you come back to the window, it reads the linked issues, pull requests, branches and unfinished runs in view again, each at most once a minute.
While you see the Git view and TeamRun's window is in front, it checks the branch for a pull request about every 3 minutes, unless GitHub sends that pull request's events.
While a check waits or runs, it reads the pull request about every 20 seconds instead, or about every minute when another window is in front.
For the open pull requests it shows on GitHub.com, it also asks `api.github.com` to send their events, where your account has access to that; each such subscription ends by itself after 24 hours.
While an [automation](automations.md) that starts from GitHub is turned on, TeamRun reads what happened in its repository from `api.github.com` about once a minute, and asks there right before a start whether the person who caused it can write to the repository.
When you choose a check in the Git view, it reads that check's run from `api.github.com`, and again about every 20 seconds while the run goes and you see it, or about every minute when another window is in front.
When you choose **Re-run** or **Cancel run** there and confirm it, TeamRun sends that request to `api.github.com`.
When you approve a pull request, request changes, merge it or close it, and confirm it, TeamRun sends that there too, with the text you wrote when you request changes.
For a repository on a GitHub Enterprise server, TeamRun reads pull requests and runs from that server, and sends your actions and your text there, not to `api.github.com`.
For the log of a step you open, GitHub names an address, and TeamRun downloads the log from there without your sign-in: `results-receiver.actions.githubusercontent.com`, or a storage server under `blob.core.windows.net`.

## Addresses TeamRun connects to when you ask

| When you… | TeamRun connects to |
|---|---|
| list the agents of the ACP Registry, or add one | `cdn.agentclientprotocol.com`, for the list, and each agent's icon at the address the registry lists for it |
| install an ACP agent that is a program | the address the registry lists for its download |
| install an ACP agent that runs through `npx` | the npm registry, through your own `npm` |
| install or update Claude Code | `downloads.claude.ai` |
| install or update Codex | `releases.openai.com`, or `api.github.com` if that fails, and the address its release gives for the download |
| install or update GitHub Copilot | `api.github.com`, then `github.com` and GitHub's release file hosts for the download |
| update Claude Code, Codex, GitHub Copilot, OpenCode or Pi installed with npm | `registry.npmjs.org`, and the npm registry your own `npm` uses |
| install Grok | `x.ai` |
| install Cursor | `downloads.cursor.com` |
| install or update Antigravity | Google's update feed for the Antigravity CLI, `antigravity-cli-auto-updater-974169037036.us-central1.run.app`, for its version and checksum, and `storage.googleapis.com` for the download |
| sign in to GitHub for a chat's folder | `github.com` and `api.github.com` |
| add GitHub's MCP server | `api.githubcopilot.com` |
| add another MCP server | that server, and its sign-in page if it has one |
| open a page a teammate shows that loads scripts, styles or fonts | the sources pages may load them from: `cdnjs.cloudflare.com`, `cdn.jsdelivr.net`, `unpkg.com`, `fonts.googleapis.com` and `fonts.gstatic.com` |
| push, pull or fetch in a chat's folder | that folder's Git remotes |
| look at commits in the Git view while **Show Gravatar pictures** is on, as it is by default | `www.gravatar.com`, with a hash of the email of each author who has no picture on the repository's host |
| look at people's GitHub pictures there | `avatars.githubusercontent.com` |
| sign in to a GitHub Enterprise server, and use its repositories | that server, and `avatars.` before its name for pictures |
| sign in to Azure DevOps, and use its repositories and work items | `dev.azure.com` and `vssps.dev.azure.com`, and `login.microsoftonline.com` when you sign in with Microsoft |
| write to a teammate on a [local model](providers.md#local-models), or list its models | the model server at the address you gave |
| open a page in the browser | that page |
| search from the browser's address field, or for text you selected on a page | the search engine chosen in Settings: `duckduckgo.com` unless you change it, or `www.bing.com`, `www.google.com` or `search.brave.com` |
| type in that field while **Suggestions from the search engine** is on; it's off until you turn it on | the same engine, for its suggestions: `duckduckgo.com`, `api.bing.com`, `suggestqueries.google.com` or `search.brave.com` |

A request for suggestions holds what you typed so far, with no cookies and no name of TeamRun or you; the engine sees your computer's network address.
TeamRun never sends text you paste, text with a dot, a colon, a slash or an `@` in it, a number alone, or a word of 8 or more characters that mixes letters and digits.
While the setting is on, the beginning of an address, and a password that none of these rules catches, can still be sent.
While it's off, nothing you type there is sent before you press Enter.

Providers TeamRun doesn't install itself, such as OpenCode, fx, Pi and Muse Code, have their own install command, which TeamRun opens in a terminal; it connects where its maker says.

## Each provider's own service

TeamRun runs each provider's own command-line tool, and that tool talks to its provider's service as it does outside TeamRun: your messages, your files' contents that a teammate reads, and its replies go between the tool and its provider, under that provider's terms.
TeamRun doesn't choose where a provider's tool connects, and what a provider's tool sends about its own use is up to that provider and your settings with it.

### When another teammate checks work

When you choose a teammate under [Have it checked](approving.md#have-it-checked), these go to that teammate's provider:

- what you had asked for and what the author said about the work;
- the changed lines of the files with a few unchanged lines around them;
- the names of up to 200 changed files in the chat's folder whose text is left out, such as large ones, and only the number of those outside it;
- the author's answers to what the checker named.

A checker on Claude Code can also read other files in the chat's folder, but not files that usually hold secrets, such as `.env` files and keys.
A secret written into another file can still be read.
A checker on Codex or a local model gets only the text above, a local model at the address you gave.
Nothing goes out before you choose the teammate, and TeamRun starts no check in a private folder.
What you and the author wrote goes out as it is, so it can name a file outside the chat's folder or tell what it holds.
