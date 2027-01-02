# Troubleshooting

This page says where TeamRun shows a problem, and what each provider's common errors mean and how to fix them.

## Where errors show

A problem shows where you acted, when that place is still on screen:

- in a dialog, as its own message;
- on the Teammates, Providers and MCP servers pages, as a banner with **Dismiss**;
- in the composer, for an attachment;
- in a reply, in the chat;
- in Background tasks.

Every other problem shows as a notification:

| Notification | What it means | What it offers |
|---|---|---|
| A message wasn't sent | TeamRun refused a message, and says why. | **Open chat**, and when a provider is the reason, **Enable provider** while it is disabled and **Manage providers**. |
| A reply failed | A reply failed while its chat wasn't on screen. It is titled by the teammate and shows the reply's last error. | **Open chat**. |
| Something didn't load | A part of the window failed to load, such as the providers, the list of projects, chats and teammates, or a chat. | **Try again**, and **Open chat** for a chat. |
| A provider couldn't be updated | TeamRun tried to install a provider's new version by itself, and says why it failed. The version you had stays in use, and TeamRun tries again later. | It opens the Providers tab. |
| "… waits for you" | A run of an [automation](automations.md) asks for your permission. | It opens the run's chat, where you answer. |
| "… turned itself off" | An [automation](automations.md) stopped starting by itself, and says why. | It opens the Automations page at that automation. |
| "Couldn't …" | Another action failed, such as "Couldn't rename the chat" or "Couldn't sign in to Work", with the reason. | **Open chat** when it acted on a chat. It stays until you dismiss it. |

A notification goes by itself once the problem is over: for example, once you send in that chat, open the chat, or the load works.

When a window stops responding, TeamRun offers **Wait** or **Reload**.
When its page stops, TeamRun offers **Reload** or **Quit**, and **Open log folder** or **Quit** if it stops again within 10 seconds of a reload.
**Help › Open log folder** opens the logs at any time.
Nothing is sent anywhere; see [Privacy and network](privacy.md).

## Problems with any provider

**The provider isn't signed in, or its sign-in expired.**
The message box says so, keeps your message and doesn't send it to a provider that can't answer without a sign-in.
When a sign-in turns out to be missing only after sending, the reply says it once.
Choose **Providers** in either place and sign in from the provider's row, then send the message.
See [Providers](providers.md).

**The model isn't offered.**
When GitHub Copilot, Grok, OpenCode, Cursor, Antigravity, Pi, fx, Muse Code or an added ACP agent doesn't offer the chosen model, the reply says so.
Open the teammate or the composer's model menu, choose **Refresh models**, and pick a model.
Claude Code and Codex say this in their own words.

**"Not offered right now".**
The Teammates table marks a teammate's model that the provider no longer lists.
Choose a model the provider lists.

**The context is full.**
The reply names the provider and asks you to compact and retry.
Send `/compact` alone, or with a mention such as `@Codex /compact` to compact only that teammate, then send your message again.
Cursor can't compact its context, and the reply says so.

**The usage limit is reached.**
The reply stops with "Stopped: … reached its usage limit" and when it resets, if the provider says.
To keep work going on another account or provider, see [When usage runs out](sustain.md).

**Claude Code stopped after a number of steps.**
The reply reached **Steps per reply** in [Settings](settings.md#replies), 400 by default.
Send a message, such as "Go on", to continue it, or raise the setting, or choose **Unlimited**.

**A teammate stopped messaging other chats.**
A chain of teammates messaging each other stops at **Teammate hand-offs** or **Teammate turns** in [Settings](settings.md#replies); the notice says which.

## TeamRun's database

**It says "Waiting for the disk".**
TeamRun can't save right now, for example because the disk its data is on is full or was disconnected.
It tries again by itself, and the notice goes away once a save works.
Until then a message you send isn't sent yet: wait, or choose **Stop** to take it back into the box.
If you quit TeamRun meanwhile, such a message is not sent, and the next start doesn't send it by itself.

**The database file is large.**
Before 0.0.24, TeamRun kept a copy of a whole message each time it changed, so a busy install's database could grow by gigabytes a day.
From 0.0.24 it keeps only the latest copy, and the first start after the update deletes the older ones.
The file then shrinks in the background, once the window has opened, and the space goes back to the disk.
**Show in folder**, in Settings › TeamRun › **Data folder**, shows the file; see [Settings](settings.md#data).

From 0.0.35 it also keeps long file changes, command output and tool results compressed, and the same text only once.
Older chats are stored that way in the background, a little at a time, while you work, and every message reads as before.
With less than 100 MB free on the disk, this waits, and the next start with more room carries on.
On Windows and Linux, deleting chats gives their space back meanwhile.
On a Mac, the smaller database and deleted chats free little space while Noldova Desktop keeps its copy from before the update.
That space comes back once a later version changes the database again: Noldova Desktop then makes a new copy, checks it and removes the old one.
To make room before that, delete or move other files.

**The database is damaged.**
When TeamRun can't read its database, the message in its place offers **Restore the backup**, if there is a backup that passed its check.
The question says when that backup was made: everything after it is gone from TeamRun, and the damaged database is kept in a folder beside it.
After the restore, nothing starts by itself.
Replies that were running show as stopped, waiting messages show as not sent and wait for you to send them, and reminders whose time passed show as not started; later reminders stay on.
The files of chats that the backup doesn't know stay on your disk; Settings lists them under [Files without a chat](settings.md#files-without-a-chat).
[Daily backup](settings.md#data) makes these backups, and the line under it says when the last one was made.

![The message in TeamRun's place after its database was damaged, with Restore the backup and when that backup was made](/screenshots/troubleshooting-restore-backup.png)

When only a part of the database is damaged, TeamRun opens and shows what it can still read.
**Activity**, **Changes**, **Plan** and **Sub-agents** then list those replies and say "TeamRun can't read some messages of this chat."
The replies they leave out come back only with a backup from before the damage.
When there is one that passed its check, Noldova Desktop's notice about the damage offers **Restore the backup**, and so does a reply that failed because of the damage.

![A reply that failed because TeamRun's database is damaged, with Restore the backup under its error](/screenshots/troubleshooting-restore-reply.png)

**TeamRun didn't start: there wasn't enough disk space.**
Before an update changes the database, Noldova Desktop makes a copy of it, which needs about 1.1 times the database's size in free space.
On a Mac the copy usually takes almost no space at first, and grows to about the database's size while TeamRun stores older chats compactly.
Without that space nothing is changed, and the message in TeamRun's place says how much space the disk needs and how much it has.
Free that much, then quit Noldova Desktop and open it again.

**TeamRun pauses for a few seconds after the update.**
When more than half of the file is space the update freed, and what's left is at most 250 MB, TeamRun rewrites the file once; chats, replies and the rest of Noldova Desktop wait until it's done.
How long it takes depends on your disk.
It does so only when the disk has room for the rewritten copy, its log and a new search index, a little over three times what's left.
Otherwise, when the disk's free space can't be read, or if the rewrite fails, the log says why, and TeamRun gives the space back in small steps instead, a few minutes for several gigabytes, without pausing.

**Search says messages can't be searched right now.**
That rewrite can leave TeamRun to make its search index again, which it does in the background, in small steps that don't pause chats or replies.
Try the search again in a few minutes; chats are still found by their title meanwhile.
If the disk is full, free some space and search again, and TeamRun carries on where it stopped.

![The search for Trail notes: the chat is found, and a Messages row says messages can't be searched right now and why](/screenshots/troubleshooting-search-not-ready.png)

**The file is still large after a restart.**
When you quit TeamRun before the file shrank, or while a tool was reading the database, the next start carries on.
**Help › Open log folder** shows what each start did.

## Tools and servers

**An MCP server's dot is amber.**
Something it needs is missing, such as a variable that isn't set, or a sign-in.
Open it on the **MCP servers** page: its details say what.
A reply that left it out also opens with a note saying why.
See [MCP servers](mcp-servers.md).

**A reply's Run is refused.**
No shell of the code block's kind is installed, and the message names the kinds.
Install one, or copy the command into a terminal.
See [Terminals](terminals.md#run-a-replys-commands).

**TeamRun says it waits for the Keychain or the keyring.**
A reply that needs a saved key, or your sign-in to a server, waits until your system gives it.
Look for the window that asks for your password, and answer it: the reply then goes on by itself.
**Stop** ends the wait.

**A reply says the Git that comes with TeamRun didn't start.**
TeamRun takes its checkpoints with a Git of its own.
While that Git doesn't start, replies run as usual, but a rewind to them can't restore files.
On Linux it needs glibc 2.34 or newer, which Debian 12 and Ubuntu 22.04 have; `ldd --version` shows yours.
If yours is older, update the system.
See [Checkpoints](projects.md#checkpoints).

**An outside agent can't connect.**
Check that **Outside sessions** is on, and that the agent has the current token: after **Reset token**, the old one stops working.
On a Linux desktop without a keyring, outside sessions stay off.
See [Outside agents](outside-sessions.md).

**The browser says that sites can't open safely in this copy.**
Your Linux system doesn't let the AppImage use Chromium's sandbox, which keeps harmful pages away from your files.
Without it, sites don't open, and neither do the pages and canvases your teammates show you.
The Debian package opens them all.
On Ubuntu and Debian, install the `.deb` instead: choose **Get the Debian package** in the notice.
On other systems, allow unprivileged user namespaces in the system's settings, then start TeamRun again.

**A page stopped responding.**
TeamRun covers it until it answers again.
To start it again at once, choose **Reload**.
The rest of TeamRun is fine.

## Claude Code and Codex

**The reply says "Retrying".**
Claude Code is trying the request again.
The line says which retry this is.
What the line means, and when a refused key or sign-in stops the reply, is under [Claude Code](providers.md#claude-code).

**Codex on Windows: "setup refresh had errors".**
Codex CLI before 0.163.0 can fail every command while the Codex app is open.
TeamRun stops the turn and says what to do: close the Codex app, and update Codex CLI if it is older than 0.163.0.

**Codex: "the CLI package version does not match its executable".**
An update made while Codex was in use left Codex CLI half installed on Windows.
Quit TeamRun and every other app using Codex, reinstall Codex CLI, then try again.

**Codex was updated.**
TeamRun notices the update by itself before the next turn and starts the new version.
If you run Codex through a launcher such as Volta, pnpm or bun, TeamRun may not notice; restart TeamRun.

## GitHub Copilot

You need a GitHub Copilot subscription.

**"isn't signed in".**
Sign in from the provider's row: it opens a terminal that runs `copilot login`.
Then refresh the provider.

**Only Auto is offered.**
When Copilot lists no models and reports the Free plan, the model menu shows Auto with a note about the plan.
When Copilot doesn't list the model you chose, the reply's header says so, such as "Auto, kimi-k3 not available", or the reply fails.
Choose **Refresh models**, then a model from the list.

**The model list is empty, or a new plan doesn't show.**
Choose **Refresh models** to ask Copilot for a new list.
If it still shows the old plan's models, run `copilot login` again in a terminal, then choose **Refresh models** once more.

**The models couldn't be refreshed.**
Copilot didn't list its models.
Choose **Refresh models** to try again.

**A different model than Auto answers.**
**Auto** leaves the choice of the model to Copilot.

**A chat starts a new session.**
When Copilot no longer has a chat's session, TeamRun starts a new one with the chat's history.
When Copilot only fails to open it, the reply fails with the reason, and your next message tries the same session again.

## Grok

**The model list is empty, or only shows `grok-4.6` and `grok-4.5`.**
Grok hadn't loaded its catalog yet.
Try again; a turn on another model fails saying the same.

## Antigravity

**Antigravity's models aren't listed.**
Antigravity names its models only when it is signed in, so sign in first.
Then choose **Refresh models**, which lists them or says why it can't.

**A reply says to sign in to Google for Antigravity.**
The Antigravity CLI isn't signed in, or its sign-in has expired.
Choose **Sign in** in the provider's menu, which opens Google's sign-in in your default browser, or run `agy acp --login` in a terminal.

**Antigravity is refused as too old.**
TeamRun works with the Antigravity CLI 1.5.28 or newer.
Update your own `agy`, or install TeamRun's copy from the Providers tab.

## Cursor

**A second Cursor provider is refused on macOS.**
On a Mac every Cursor sign-in is shared, your own Cursor CLI's too, so TeamRun takes one Cursor provider per Mac.
Signing it out also signs out your own Cursor CLI.

**Every message is answered with a request to upgrade.**
Check which models your Cursor plan includes, or choose another model.

**Your git or gh settings are missing in a Cursor turn.**
On Linux and Windows, each Cursor provider keeps its own settings folder, so commands Cursor runs don't find your own settings that live in that folder, such as gh's sign-in on Linux, or gh's and npm's folders on Windows.

**A chat starts a new session.**
When Cursor no longer has a chat's session, the reply starts a new one and says so.

Cursor can't keep its session through a rewind, compact its context or report plan usage in TeamRun, and TeamRun doesn't show its sub-agents yet.
A rewind still works: the next reply starts a fresh session that is told what was said before.

## fx

**fx isn't found on Windows.**
fx has no Windows release yet.

**A second fx provider is refused.**
TeamRun takes one fx provider per computer, since it uses your own fx and its sign-in.

**fx shows signed out.**
Signed out, fx refuses to start a session.
Choose **Sign in** on its row, which runs `fx login`.

fx can't keep its session through a rewind, report plan usage, show sub-agents or stop a background task in TeamRun.
A rewind still works: the next reply starts a fresh session that is told what was said before.

## Pi

**A sign-in check or a turn fails naming two versions.**
TeamRun needs Pi 1.1.0 or later.
Update Pi.

**Pi shows signed out, saying to choose a model in Pi.**
Pi has no default provider or model set.
Choose one in Pi itself, then refresh the provider.

**Signing in.**
**Sign in** opens Pi in a terminal: type `/login`, then `/quit`.
TeamRun checks the sign-in when Pi quits.

Pi can't report plan usage, show sub-agents or run background tasks in TeamRun.
Servers you share with Pi take their values only from Pi's environment, so a saved secret or a sign-in doesn't reach it.

## Still stuck?

Ask for help, share an idea or report a bug in [TeamRun's GitHub issues](https://github.com/noldova-com/teamrun/issues).
When reporting a problem, include your TeamRun version, operating system and the steps that show it.
**Help › Copy details** copies the version, your system and the state of TeamRun's parts; it also names your data folder, so check what you paste.
Remove personal information and credentials from screenshots or logs.
