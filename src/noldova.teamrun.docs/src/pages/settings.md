# Settings

TeamRun's settings are on the **TeamRun** page of Settings.
This page lists each one by its group, with its default.

Some settings belong to this computer only: **Send a message with** and **While a reply runs, Enter**.
The others apply wherever you use TeamRun.

## Replies

**Teammate hand-offs**, 4 by default, from 0 to 100 or **Unlimited**: how many times in a row a teammate may start another reply, either the teammates its reply mentions or a chat it sends a message to.
At 0, a teammate starts no one.
With **Unlimited**, no hand-off stops for how deep it goes, so a lead and its reports can keep passing work and questions; **Teammate turns** still bounds how many turns teammates take in a row.
Your own messages are never limited.
A change applies from the next hand-off.

**Teammate turns**, 50 by default, from 1 to 500: how many replies may follow one another from your message, counting each one a teammate starts or is woken for.
Past it, no further reply starts.

**Steps per reply**, 400 by default, from 1 to 10,000 or **Unlimited**: how many steps one Claude reply may take.
A step is one answer of the model with the tools it calls, so a long task takes hundreds.
At the limit the reply stops and says so; your next message continues it.
With **Unlimited**, a reply runs until it's done.
It bounds the work inside one reply, while **Teammate turns** bounds how many replies follow one another.
It applies to Claude only: TeamRun sets no such limit for the other providers.
A change applies from the next message, with no restart.
It never interrupts a reply: one that is working ends first, with the limit it started with.
If a Claude background task still runs in the chat, the next message ends it, and the reply says so.
A reply that such a task wakes before that message keeps the earlier limit.

**Prevent sleeping**, on by default: while any teammate is replying, including while a reply waits for you to answer a permission card, the computer doesn't go to sleep on its own, and it can sleep again as soon as the last reply ends.
Closing the lid, or putting the computer to sleep yourself, still puts it to sleep, and the screen can still turn off and lock.
Turning it off lets the computer sleep at once, even mid-reply.

## Chats

**Title model** chooses the model that names a new chat from its first message.

- The default, **Same as the chat**, is the model answering that first message: the one mentioned, or the first one mentioned when there are several.
- Naming a chat makes one extra request on that model, which counts against its plan.
  When you choose a model of another provider, first messages also go to that provider.
- The title is written in a separate session, without TeamRun's tools, where every permission request is refused.
- If the model can't answer, the chat's model is asked; if that fails too, the title stays the first characters of the message.

Only providers that can name a chat are offered.

## Chat details

Each switch changes how replies show, in every chat at once, a running reply included.

- **Show only a reply's last text**, on by default, shows one answer under each name: the last text of each finished reply, with their steps and earlier texts folded under the name row.
  The answer to a message you sent into a running reply also stays, under that message.
  The row says what it holds, such as **Worked for 21s · 8 tasks finished**, and opens it in its place, as [Only the last text](messages.md#only-the-last-text) tells.
  The answer to your own message and whatever needs you, such as a question or an error, always stay in view.
  A reply that ended on a thought, without a text, shows only that row, which counts the messages it sent where there's room, and the rest once you open it.
  Off, its texts and steps stay in their place, and nothing opens from **Worked for**.
- **Live step**, on by default, shows under a running reply's newest text or step what the teammate does now, such as the command it runs.
  Its steps still show when you open them.
- **Token counts**, off by default, shows the tokens in and out beside a reply's time, on its name row or on the line it stands right under.
  Off, the row keeps the stats button as an icon, and its panel still lists the tokens.
- **Open failed steps**, off by default, opens a reply's failed step, and a failed task in **Background tasks**, by itself, with its input and output.
  Off, a failed step or task stays folded like any other, with its **Failed** status on its line, until you open it.
  A step or task you opened or folded yourself keeps that state when you change the switch.
- **Show finished tasks**, on by default, shows the tasks that ended under **Finished** in **Background tasks**.
  Off, every chat lists only its running tasks; the finished ones and their output are kept, and show again when you turn it on.
- **Messages from other chats** sets how the **Reply to** lines in [Messages to other chats](messages.md#messages-to-other-chats) appear, **Folded** by default or **Open**.
  It sets the same for the lines that messages and answers from another chat fold into: **Open** shows each line's rows, while a long message in it still opens on its own.
  One you opened or folded yourself keeps that state while its chat is open.
  Messages from other chats in a row always fold into [one line](messages.md#several-messages-from-other-chats) that opens to all of them, with the replies to them that have nothing for you to read, and the line says what such a reply does while it works.
- **Treat as an empty reply**, empty by default, lists texts that say nothing worth reading, such as `.`.
  A finished reply to a message from another chat or to a background task shows without a last text that is one of them, and the text before it is its result.
  With **Show only a reply's last text** on, every finished reply shows only its last text that isn't one of them, and no text when all of its texts are, whichever message it answers.
  When it ran steps but wrote nothing else, only its steps and its name row show.
  With that setting off, a reply to your own message always keeps its text.
  When nothing but thinking came before it, a reply to a message from another chat stays in [that message's line](messages.md#several-messages-from-other-chats) without a row, as a reply with no text always does.
  On a line of several messages, or of a finished sub-agent or background task, every finished reply with no last text, or with one of these, counts as empty, whether or not it ran steps or thought.
  The opened line has no row for them.
- **Group messages within**, 10 minutes by default, from 0 to 60, lets a sender's messages that come within that many minutes of their previous one share one avatar and name.
  At 0, every message shows its own.
- **Questions from other chats**, 3 by default, from 1 to 100, sets how many [flags](messages.md#flags-for-you) that a chat's teammates raised in other chats show above its message box before **Show more**.
- **Show a message's footer**, **On hover** by default or **Always**, shows what stands beside or under each message only while you point at or focus it, or always: **Copy message** and the stats button on a reply's name row or on the line it stands right under, and the time, **Copy message** and **Rewind to here** under your own message.
  A reply's time, how long it worked when it ran steps, and a working reply's **Stop** show either way.

A note that a teammate's earlier session couldn't be resumed, and a note that a reply moved to another account at a usage limit, always show.

![A request, then Builder's reply that ended on a thought, folded to its name row: Worked for 9s and 1 message to Bob](/screenshots/settings-last-text-only.png)

![Background tasks with npm run dev under Running and, under Finished, npm test failed and folded, with a red exclamation mark at its end, above npm run build with a green check](/screenshots/settings-failed-task.png)

## Composer

**Send a message with**, **Enter** by default, or **Ctrl+Enter (Cmd+Enter on macOS)**.
With Enter, Shift+Enter starts a new line; with Ctrl+Enter, Enter starts a new line.

**While a reply runs, Enter** chooses what Enter does with a message you type while a teammate's reply runs:

- **Steer**, the default, puts it into the running reply, or queues it where the reply's provider can't take one.
- **Queue** sends it once the running reply ends.
- **Stop and send** stops the replies and sends it.

The other two keep their own keys: Alt+Enter queues, and Ctrl+Enter, or Cmd+Enter on macOS, stops and sends.

## Images

**Open images** in a **Popup**, the default, or in a **Tab** beside your chats.

## Organization

**Show messages moving in the organization**, on by default, shows each message moving along the lines of the Organization view's Tree, from the one who writes it to the one it goes to.
Off, or when your system asks for reduced motion, the Tree stays still.
More on [Organization](organization.md).

## Terminals

**New terminals** chooses whether a terminal opened from the terminal panel's **+**, Toggle Terminal's first open or the shell menu is **General**, the default, or belongs to **This chat** and shows only with that chat.
New terminal and New chat terminal open their own kind either way.

**Run opens in** chooses where a reply's **Run** shows the terminal its code runs in: **Chat**, the default, under the code in the chat, or the chat's terminal in the **Terminals panel**.
A change applies from the next Run.

## Teammates and providers

- **Manage teammates** opens the teammates you bring into chats, each with its provider, model, effort and role.
  Each teammate's own settings, such as what happens [when usage runs out](sustain.md), are in its dialog.
- **Manage automations** opens the work your teammates start by themselves.
  See [Automations](automations.md).
- **Manage providers** opens the providers TeamRun uses on this computer.
  See [Providers](providers.md).
- **Update providers** says what TeamRun does with a provider's new version once it has been the newest one for a day.
  **Automatically**, the default, installs it and shows a notification; **Ask** shows a notification with **Update** and installs nothing on its own.
  See [Automatic updates](providers.md#automatic-updates).
- **Manage MCP servers** opens the shared MCP servers you add, and the ones each provider's own configuration names, which stay off until you switch them on for that provider.
  See [MCP servers](mcp-servers.md).
- **Manage computer use** lists the apps, and the screen, you allowed a chat to control.
  Revoke an app, and the chat's next input to it is refused; revoke the screen, and the chat's next session asks for it again.
  See [Computer use](computer-use.md).

**Compact idle Claude chats**, on by default: a Claude chat with a large context, 150,000 tokens or more, is compacted 54 minutes after its last turn, while Claude's one-hour prompt cache still holds it.
Your next message then starts from a summary instead of paying to write the whole chat to the cache again.
It never happens while a turn, background task or sub-agent runs, and the chat shows a row when it does.
Off, no chat is compacted while idle.

**Claude memory**, Follow the teammate by default: where Claude Code keeps what a teammate saves to its memory.
On its own, Claude Code keeps memory in each Claude provider's folder, so a teammate that moves to another provider, as at a usage limit, wouldn't find what it saved.
- **Follow the teammate** keeps each teammate's memory in its own folder in TeamRun's data folder, `memory/<teammate>/projects/<project>/memory`, whichever provider runs it.
- **The usual folder** keeps it in `~/.claude/projects/<project>/memory`, or under the folder your own `CLAUDE_CONFIG_DIR` names, shared by every Claude provider and by your own Claude Code sessions.

The first time a teammate's memory for a project goes to a place, the memory the Claude providers' folders and the other place hold for that project is copied in: a file the place lacks gets the newest copy, a file the place has is never replaced, and a newer copy with other text is kept beside it as `<name>.copy-<hash>.md`.
`MEMORY.md` keeps the lines of every copy and isn't shortened: past the first 200 lines or 25 KB, which Claude Code loads at a session's start, the rest isn't loaded until Claude shortens it, as Claude Code asks it to on its next save.
Nothing is moved or deleted, so the old memory stays where it was.
With Follow the teammate, teammates that work in the same folder no longer share its memory: each starts with a copy of what they shared, then keeps its own.
For a project whose path is longer than 200 characters, Claude Code ends the folder's name with a hash TeamRun doesn't match, so The usual folder may not be the one your own Claude Code uses for it, and memory saved under Claude Code's name isn't copied in.

## API keys

Open **Settings › API keys** to manage keys by vendor, Anthropic or OpenAI.
Under **Add an API key**, choose the **Vendor**, give the key a **Name** you'll recognise, enter the **Key** and choose **Add key**.
For [Claude Code](providers.md#claude-code), choose Anthropic; for [Codex](providers.md#codex), OpenAI; [Pi](providers.md#pi) takes either.

Above the form, the page lists each key by name with its value hidden and shows which providers use it.
TeamRun saves the value encrypted, protected by your system's secret store.
You can rename a key or remove it.
A key saved under a vendor TeamRun no longer offers, such as Google, stays in the list as "Not used: TeamRun no longer offers this vendor", with only **Remove**, and no provider can use it.

![Settings › API keys: an Anthropic key used by a provider, and a Google key marked as not used with only Remove](/screenshots/settings-api-keys-dropped.png)

TeamRun asks before it removes a key, and names the providers that use it: they go back to their own sign-in.
If your system's secret store is locked, removal is refused; unlock it and remove the key again.

TeamRun keeps hiding a removed Anthropic key where Claude Code quoted it, such as in a session's summary.
For that, its database keeps the key's length and two one-way fingerprints of the whole key, never the key or any part of it, on this computer only and for good; they aren't shared with your other devices.
A piece of a removed key cut off at the edge of a text isn't hidden, and a key shorter than 20 characters keeps no fingerprint, so it isn't hidden once removed.

## Outside sessions

**Outside sessions**, off by default, lets a coding agent running outside TeamRun on this computer list your recent chats, post into them or into a teammate's own chat for outside messages, and read the replies to its own messages.
Its messages show as coming from outside TeamRun, and teammates treat them as from an unknown sender.
Turning it off stops every outside session at once.

**Outside port**, 47391 by default, from 1024 to 65535: the port where outside sessions reach TeamRun.
Choose another when this one is in use.

**Connect outside agents** shows the address and token to copy into the outside agent's MCP settings, and **Reset token**, which stops every outside session until it has the new token.
See [Outside agents](outside-sessions.md).

## Data

**Data folder** is where TeamRun keeps its database.
**Show in folder** shows the database file in your system's file manager.
The [command line](command-line.md) uses the same folder.
What TeamRun keeps there is on [Privacy and network](privacy.md).

**Daily backup** is on unless you turn it off.
Once a day, while TeamRun runs, it copies its database, checks the copy and then removes the older daily backup, so one good backup is always there.
The line under it says when the last backup was made and how large it is, or why the last try made none.
When the database lost part of a message since the older backup, TeamRun brings it back from there, and the older backup stays until a new one has everything it has.
The line then says how many older backups are kept and how large they are together.
**Let them go**, or **Let it go** for a single one, deletes them after a question that names their dates.
With three kept backups and one more needed, no new backup is made until you let them go, and a notification says so.
A backup is about as large as the database; when the disk has no room for it, the older one stays.
**Backups folder** shows the newest daily backup in your system's file manager.
If the database is ever damaged, [TeamRun offers to restore a backup](troubleshooting.md#teamruns-database).

![Settings › TeamRun › Daily backup: turned on, with when the last backup was made and how large it is](/screenshots/settings-daily-backup.png)

## Instructions

Settings has a page **Instructions**: the texts TeamRun adds to what each teammate receives.
They include its notes after a teammate's role, the lines around a message, the wakes when work a teammate started ends, the handover and compaction texts, the messages TeamRun sends as you, and the prompts of its own summary and title turns.
The texts a provider's own code sends, such as the role wrapper of providers that take the role inside the message, or Codex's and Claude's wake prompts, are there too.
A teammate's role isn't here, since you edit it in **Teammates**, and neither are the descriptions of TeamRun's own tools.

![Settings › Instructions: the table of texts with when each is sent and its status, and an edited text opened beside the new default](/screenshots/settings-instructions.png)

Each row shows the text's name, when TeamRun sends it, and its status: **Default**, **Edited** with a dot before its name, or **Locked**.
Click a name, or press Enter on it, to open its text under the row, in Markdown, with a button that shows the rendered preview.
**Edit** opens the text in an editor; **Save** (Ctrl+Enter, or Cmd+Enter on macOS) changes it for every teammate from their next turn, and **Cancel** (Escape) asks before it drops your changes.
A text that names a variable, such as `{scratch folder}`, must keep it, since TeamRun fills it in, and can't name one TeamRun doesn't know.
**Reset** brings back one text's default, and **Reset all edits** brings back every default.

Locked texts tell a teammate who really sent a message, or what it may not do, so they always follow TeamRun's default.
Some texts lock only their first words, such as the Organization view's sender sentence, the opening of a wake that a restart lost, or the marker before a local model's summary: an edit keeps those words and can change the rest.

When a new version of TeamRun changes the default of a text you edited, its row says **default changed**.
Click it to see your text beside the new default, with the changes marked, then **Keep mine**, **Use the new default**, or **Edit**.

The search field finds a text by its name, when it's sent, or its words; a row that matches only in its text says so.

## Scratch folders

Settings has a page **Scratch folders**: every chat whose [scratch folder](projects.md#scratch-folders) holds something, biggest first, with its project or organization, its size and when the chat was last used.
The last use is the chat's last message, reply, command or sub-agent; renaming or moving the chat doesn't change it.
**Show contents…** opens a chat's folder, where you can move what you no longer need to the system's trash.
The page counts one folder at a time, and shows a total under the table.

![Settings › Scratch folders: five chats with their project, size and last use, the total under them and the cleanup rules](/screenshots/settings-scratch-folders.png)

### Files without a chat

Under the chats, the page lists what is in TeamRun's folder but belongs to no chat: message files, work folders, scratch folders, pages and checkpoints.
They may be all that is left of a chat, for example after TeamRun's database was replaced, so look before you remove them.
**Show contents…** opens them, where you can move them to the system's trash; TeamRun asks first, and says how many files go and how much room they take.
Checkpoints show only their size and the folder they were made of, and can't be moved from here.
**Delete…** beside them deletes them for good, and TeamRun asks first.
You can't go back to earlier versions of that project's files after that; the files as they are now don't change.
When TeamRun stopped while putting files back in a folder, the row says so, and **Finish…** stands there instead: some of those files may be only in these checkpoints.
It puts back the rest or, when that can't be done, undoes what it had started, and never changes a file you changed since then.
No teammate works in that folder meanwhile.
After that you can delete the checkpoints as usual.
When TeamRun can't finish, it says what is in the way, such as a program that uses one of the files or a drive that isn't connected; then you can try again, or choose **Delete anyway…** to delete the checkpoints without finishing.
A file TeamRun can't put in its place, because you or a program changed what is there, goes into a new folder in that folder, **Files not put back**, and the page names it.
A file another program saved meanwhile, where there was none before, stays where it is, and the page names it too.
The page can also name an incomplete copy that TeamRun made itself and couldn't remove.
Checkpoints that a chat can still go back to, or that Git's Undo still needs, aren't listed.
TeamRun never removes any of these by itself, and the cleanup rules never touch them.
Files written since TeamRun started aren't listed until its next start.
When nothing is left over, this part of the page isn't there.

![Settings › Scratch folders › Files without a chat: message files, work folders, scratch folders, pages and a project's checkpoints with their sizes and last changes](/screenshots/settings-unused-files.png)

### Cleanup rules

**Cleanup rules** under the tables move whole scratch folders' contents to the system's trash, and are off until you choose them:

- **Unused chats** cleans the folder of a chat nobody has used for the days you set.
- **Total size** keeps all scratch folders together under the size you set, cleaning the chats used longest ago first.
- **Clean automatically** follows the chosen rules once a day while TeamRun is open.
  Off, they are followed only when you choose **Clean now…**, which first says how much would move from how many chats.

A chat whose reply, helper or background task may still use its folder is never cleaned, and neither is one used between the question and its turn.
After a backup was restored, the rules clean nothing until the days you set for **Unused chats** have passed, since the backup doesn't know which chats you used after it was made.

## Private folders

Settings has a page **Private folders** for folders whose work TeamRun never offers for [a check by another teammate](approving.md#have-it-checked).
A folder on the list covers everything in it.
**Add a folder…** puts one on the list, and **Remove** takes it off.

![Settings › Private folders: three folders with their paths, each with Remove, and Add a folder under them](/screenshots/settings-private-folders.png)

This is no lock: your teammates can still open these folders.
When a folder's path leads to another place, its row says where.

The list is the file `.noldova/private-folders.json` in your home folder, which other apps can share.
Programs you run, and teammates with full access, can change it.
When a folder leaves the list without your click, it stays private in TeamRun, and the page asks you: **Keep private** or **No longer private**.
While TeamRun can't read the list, every folder counts as private.

![Settings › Private folders asking about a folder that left the list, with Keep private and No longer private](/screenshots/settings-private-folders-question.png)

## What each provider can do

Settings also has a page **What each provider can do**: pick a provider, and it shows each ability TeamRun knows, whether it works, or why it doesn't yet.
See [What each provider can do](provider-features.md).

## Settings of the app around TeamRun

- **Follow .gitignore files**, on the Checkpoints page and on by default, keeps the files a folder's `.gitignore` files leave out, such as build output, out of checkpoints.
  See [Checkpoints](projects.md#checkpoints).
- **Check for updates** chooses when TeamRun looks for a newer version.
  Its choices are on [Install](install.md#updates).
- Times follow the General page's **Time format** and **Date and time format**, in its Date and time group: a reply's time, a plan's reset today, and the date and time of a later reset, a computer use grant and a chat's tooltip in the Explorer.
  The times in a usage limit's note, in its notification and in the chat's own lines, such as a reset context, follow them too.
  A change shows at once.
  By default they are `h:mm a`, such as 6:00 PM, and `MMM d, yyyy, h:mm a`.
- **Computer use (preview)**, off by default, lets teammates see your screen and use your apps, on Windows and macOS; **Show a border while an agent uses the computer**, on by default, draws a border around every display while a teammate controls it.
  See [Computer use](computer-use.md).
- **Open a link you click**, **In the app's browser** by default, or **In your browser**: where links in the app open.
  Ctrl+click (Cmd+click on macOS) opens them in the other place.
  **Middle-click a link** sets whether a middle click works **Like Ctrl+click** or **Like a click**.
  Inside a [Browser page](browser.md#follow-a-link-yourself), those shortcuts open links in a background tab.
  **Always open in your browser** lists sites whose links always open there.
  A provider's sign-in page always opens in your own browser.
- **Sites on this computer or network** names the addresses, such as `http://localhost:3000`, that the app's browser may open there; **Allow pop-ups** names the sites that may open pop-ups; and **Let agents use the browser**, on by default, lets your teammates use it.
  See [What teammates may do](browser.md#what-teammates-may-do) and [Pop-ups and sound](browser.md#pop-ups-and-sound).
- **Search engine** is where the browser's address field searches: DuckDuckGo by default, Bing, Google or Brave Search.
  **Suggestions from the search engine**, off by default, sends what you type there to that engine while you type.
  See [Search from the address field](browser.md#search-from-the-address-field).
- **Ask where to save each file**, off by default, asks for a place each time you download a file in the browser, instead of using your system's downloads folder.
  See [Download a file](browser.md#download-a-file).
- **Save history**, on by default, keeps the pages you visit in the browser's tabs of your own, for 90 days and on this computer only; turning it off keeps what is already saved, and each open tab still keeps its last 50 pages and what you typed there until you close it.
  See [Find a page you visited](browser.md#find-a-page-you-visited).
- **Delete what sites saved…** signs you out of the sites in your own tabs and deletes the data they keep on this computer; your history, bookmarks and open tabs stay.
  See [Clear browsing data](browser.md#clear-browsing-data).
- **Show favorites on a new tab**, on by default, shows your favorites and the tabs you closed last on a new tab of your own.
  See [Start from a new tab](browser.md#start-from-a-new-tab).
- **When the app starts**, **My tabs from last time** by default, sets which tabs of your own the browser opens; **Page to start with** is the address for **A page I choose**.
  **When the last tab closes**, **Show no tab** by default, can open a new tab instead.
  See [Choose what opens at the start](browser.md#choose-what-opens-at-the-start).
- **Let unused tabs sleep**, on by default, gives back the memory of your tabs you haven't looked at for a while; **Sleep after**, 1 hour by default, sets how long, and **Sites that stay awake** lists the sites whose tabs never sleep.
  See [Let unused tabs sleep](browser.md#let-unused-tabs-sleep).
- **Zoom**, 100% by default, is the size the browser's pages open at, except those of a site you zoomed yourself.
  See [Zoom](browser.md#zoom).
- **Block ads and trackers**, on by default, blocks them on the sites you and your teammates open in the app's browser.
  **Run scriptlets on pages** and **Don't block on these sites** go with it, and the **Filter lists** page shows and updates the lists it uses.
  See [Ads and trackers](browser.md#ads-and-trackers).
- **Stop cross-site tracking**, on by default, makes it harder for sites to follow you from one site to the next; **Don't stop tracking on these sites** lists the sites it's off on.
  See [Cross-site tracking](browser.md#cross-site-tracking).
- **Keep terminals on quit**, on the **Notifications** page and off by default, keeps terminals running after you quit TeamRun; an update always ends them.
- **Keyboard shortcuts** is where you change the keys.
  The keys as they come are on [Keyboard shortcuts](shortcuts.md).
- **Accounts and hosts** is where you sign in to GitHub and Azure DevOps.
  See [Git and GitHub](git.md).
- **Mode**, on the **Appearance** page, chooses light or dark, or follows your system, as it does by default.
- **Message text size**, on the **Appearance** page, sets the size of a whole chat: its messages, steps, cards, icons, buttons and the gaps between them, and the message box.
  Code inside a sentence starts from **Code text size** and grows with the message; code blocks, diffs and a command's output follow **Code text size** alone; the row above the messages, menus, tooltips and the rest of the window follow **Interface text size**.
- **Window opacity**, on the **Appearance** page and 100 by default, sets how opaque the background of every TeamRun window is, in percent; below 100, what is behind the window shows through it.
  Text, messages, cards, menus and the message box keep their full color.
  It belongs to this computer only, and is offered where the system can draw a see-through window: macOS, Windows 11 version 22H2 (build 22621) or later, and Linux in a Wayland session.
  While forced colors are on, such as a Windows contrast theme, the window stays opaque whatever the slider says.
- **Blur**, beside it and on by default, shows below 100 on macOS and Windows, and blurs what is behind the window; off, what is behind shows clear.
