# Following and approving the work

While a teammate works, its reply shows what it does, step by step.
When it needs your permission or an answer, the reply asks you, and the teammate waits.
This page covers what a reply shows and how you answer it.

![A teammate's reply with its two commands, the npm test one opened to its input and output, and its answer below them](/screenshots/approving-reply.png)

## What a reply shows

The header names the teammate who answered.
Hover over its name or avatar to see the provider, model and effort, and the [context window](messages.md#context-window) when you chose one.

### Its name row

The reply's name row says where the reply is, with a timer.
It follows the teammate's name and the reply's time, with **Stop** at its end while the reply works, so it stays in its place as new texts and steps come in below:

- **Thinking…** and **Working for** *1m 3s* while it works;
- **Saving a checkpoint…** while TeamRun saves the folder before the reply changes anything;
- **Compacting context…** while the teammate's provider compacts its context, automatically or after `/compact`, if the provider reports it;
- **Retrying (2 of 10)…** and why, while the provider tries again after an error;
- **Waiting**, in place of the time, behind another reply in the chat;
- **Stopping…** from the moment you choose Stop until it has stopped;
- **Worked for** *2m 10s* once it's done, also while a background task it started still runs, or **Did not start** for one that ended before it began, such as one stopped while it waited.
  A reply that ran no steps has no **Worked for**; its stats still show its time.

After that comes a status such as **Interrupted**.
A count of the work that still runs, such as `2 tasks running`, stands at the row's end, also beside a status.
The row leaves out **Waiting for permission**, **Waiting for your answer** and **Failed** when the card or the red error under it already says so.

### Steps

Each step a teammate takes, such as reading a file, running a command or editing a file, shows between the reply's texts.

A single step between two texts, or before the first or after the last, has a row with its own title, such as `Run the tests`.
Open the row to see the exact command and its output.
A green dot before the step means it still runs, and a step that failed says so after its title.
While a step shows that dot, the reply's name row doesn't repeat it.
While the steps are folded, or no step runs, such as while the reply thinks, the dot is on the name row.
A row without an arrow has nothing more to show.
A title too long for its row ends with "…"; hover over it to read it whole.

![A reply with a step called Read the trails, closed, between its first two texts, and a step called Run the tests, opened to its input and output, above its last text](/screenshots/approving-single-step.png)

Several steps in a row fold into a line that names what they did, such as `Ran 2 commands, edited 1 file, searched 3 times`.
Open the line to see its steps: each is titled in plain words, such as a search or a read of a file, and opening one shows the exact command and its output.
A single step you opened stays open when a second one joins it.

While the reply works, the step running now shows under its newest text or step, unless you turn off **Live step** under Settings › TeamRun › Chat details.
The steps it has finished stand in their line right above it.

A step you denied shows **Denied**, not Failed.

By default, only a reply's last text shows, as **Show only a reply's last text** under Settings › TeamRun › Chat details is on.
Everything else folds under **Working for** on the name row while the reply works, and under **Worked for** once it ends; click it to open the rest.
Several replies under one name then read as one answer, as [Only the last text](messages.md#only-the-last-text) tells.
Turn it off to keep every text in its place, in the order the teammate wrote it, with each run of steps between them folded on its own, as above.
When the reply sent messages to other chats, the row counts them too, such as **Worked for 9s · 1 message to Bob**, where there's room.

A command step shows the command as its input and the result as its output.
When a command such as `cat` or `Get-Content` prints a single file, the output uses the colours of that file's language.
A provider's file read uses the same colours.

### Long replies and outputs

TeamRun loads a very large reply in parts, starting with the latest steps so you can read the answer straight away.
**Reading this reply's earlier steps…** appears above the answer while the rest loads.
If those steps fail to load, choose **Retry**.

Open a step to load any list entries or fields left out of its preview.
For a long tool output, the card shows up to 4,194,304 characters (4 MiB of plain ASCII text).
A line below the output tells you how much of the total you can see.
If the output has a `clips` entry in the [command line's JSON listing](command-line.md#long-outputs), you can read the stored text in parts.

### What TeamRun can't show whole

A tool can be called with lists inside lists, many levels deep.
TeamRun keeps the first 48 levels of such a step and says under its **Input** or **Output** that the rest was left out.
The tool itself gets everything, and the reply goes on.

A saved step that TeamRun can't read, for example after a disk error, shows a line that says TeamRun can't read it and kept its saved data.
A whole message it can't read shows a line of its own in the message's place.
The rest of the chat stays as it was, and TeamRun keeps the saved data of both.
When part of a step's saved data is gone, the line is "Some of this step's saved data is missing."

![A reply with a step whose input was cut where it nests too deeply, and a line for a step TeamRun can't read, above the reply's text](/screenshots/approving-deep-steps.png)

### What changed

Before each reply, TeamRun takes a checkpoint of the chat's folder, and after it compares the folder with it.
The reply then lists the files its own tools changed, in a card titled like `Added 1 file, edited 2 files, moved 1 file` with the lines added and removed, and the **Edited files** panel lists them for the whole chat.
Each row ends with the lines added and removed, then `Added`, `Edited`, `Deleted` or `Moved`, each in a column of its own; a long path is cut before them.
A file has one row however often it was edited and moved: at its last path, with all its lines, and `Moved` when it ended at another path than it started at.
One that was added and then moved says `Added`.
A picture, or another file without counted lines, shows no line numbers.
Each file with a diff opens to it; **Enable word wrap**, at the end of an open file's path, wraps long lines.
Files that changed while the reply ran but not by its tools, such as by a pull or another program, get their own note: "changed while this reply ran, but not by its tools".
The note leaves out the files that Finder and File Explorer write by themselves: `.DS_Store`, `Thumbs.db` and `desktop.ini`.
More on checkpoints is on [Projects and folders](projects.md#checkpoints).

### Have it checked

Under a finished reply that changed files, **Have it checked** lets another teammate look at the work before you accept it.
Nothing is checked until you choose who does it.

![The list under Have it checked: two teammates with their providers, the build and test commands to tick, and what goes to the checker](/screenshots/approving-check-list.png)

The list names the teammates who can check it, those with another provider first.
TeamRun offers only teammates whose provider it can keep to reading: now Claude Code 2.1.358 or newer and Codex CLI 0.180 or newer, both on macOS, and [local models](providers.md#local-models).
**Build and test** shows the exact commands that run after the check, and they run only when you tick it.
Once you did, the tick is there again for the same commands in the same folder; when a command changes, you're asked anew.

The checker reads the change and names what it thinks is wrong.
The teammate who wrote the work then fixes or answers each point, once, in the chat, and the checker looks again.
After that the ticked commands run, for at most 30 minutes together.

![The card of a finished check: one open point with the author's answer, the build and tests that passed, that nothing changed since, and the buttons Accept as it is, Send back and Show the change](/screenshots/approving-check-card.png)

The card says what changed and why, which points are still open and what the commands said.
It also says what the checker didn't see, and which files changed since the check.

- **Accept** closes the check, and one line stays under the reply; with points still open, the button says **Accept as it is**.
  TeamRun compares the checked files first: when one changed that the card didn't name yet, nothing is accepted, and the card names it so you can decide again.
  A link to a folder, or a file that couldn't be read, can't be compared: the card names it and says so, and a later change there may go undetected.
- **Send back** sends the open points and your own words to the teammate who wrote the work.
  When a newer check takes this one's place while you write, your words stay, and you read the new one before you send them.
- **Check again** starts a new check, for a check that didn't finish or when files changed since.
- **Stop the check** ends a check that runs.

A check is another pair of eyes, not a proof: it can miss a fault or name one that isn't there.
Work in a [private folder](settings.md#private-folders) is never offered for a check.
What goes to the checker's provider is on [Privacy and network](privacy.md#when-another-teammate-checks-work).

### Links to files

A link a teammate writes to a file in the chat's folders shows as a chip with the file's folder and name.
Choose it to open the file.
Right-click it for **Open** and the system's folder item: **Show in Finder** on macOS, **Show in File Explorer** on Windows, and **Open containing folder** on Linux.
Rest the pointer on a chip for the file's card, with when the file last changed and its first lines; TeamRun reads at most the first 4 KB, and never follows a symbolic link.
A reply that is only such a link shows the card under it.
On the card, the file's name opens the file, and the folder's name shows it in the file manager; right-click either for the same menu.
The menu works wherever such a chip shows: in a reply's text and steps, in the **Activity** panel, and in the row that says what came back when work wakes the chat.
A link in a reply that came back from another chat names the file in that chat's folder.

![A file's chip in a reply's thought in the Activity panel, its menu open with Open and the folder item](/screenshots/file-chip-menu.png)

### When a reply ends

A finished reply's name row shows its time and, when it ran steps, how long it worked, and **Copy message** and **Show stats** beside them when you point at or focus the reply.
**Reply stats** shows what the provider reported: **Tokens in**, **From cache**, **Written to cache**, **Tokens out**, **Reasoning**, **Cost**, **Context**, **Time worked** and **Time in background**, and the model and effort, with the context window when you chose one.
A figure the provider doesn't report is left out; some providers report none, as [What each provider can do](provider-features.md) shows.
After TeamRun restarts, a Claude teammate's first reply in a chat can show no tokens or cost; its next one shows its own again.

A screen reader hears "*teammate* replied" when a reply ends, and "*teammate* asks: …" when a card appears.

## The Activity and Edited files panels

The **Activity** panel, in the bottom dock, lists the chat's replies, the newest last, each with who wrote it and when.
A finished reply also shows its tokens in and out, how long it worked and its cost, where its provider reports them.
Under each reply, a line sums up its steps, such as `Ran 2 commands, edited 1 file`, and every step is listed below it; open one to see the exact command and its output.
Choosing a reply shows it in the chat.
A chat with no replies yet shows "No activity in this chat."

The **Edited files** panel, beside it, lists the files each reply's tools changed, reply by reply, with their diffs, and each reply's notes about files that something else changed.

![The Edited files panel with two replies from Builder, the first one's edited file open with its changes above a moved one, and the second one's closed: an edited file, a new picture without line numbers and a deleted file](/screenshots/approving-edited-files.png)

## Plans and Plan first

### The plan

A teammate keeps work of several steps in its own plan.
TeamRun shows it in the reply as one block, with the plan's title and its progress, such as "1 of 3".
Opening the block shows the plan and its checklist, and the **Plans** panel lists the chat's plans.
A plan that waits for you to approve it opens by itself; you can fold it and open it again without approving it.

In the Plans panel, each plan folds to its header, which shows who wrote it, when, how many steps are done, and **Copy**.
Choose the header, or press Enter or Space on it, to open or fold the plan.
A finished plan starts folded, and a running plan folds when it finishes, unless you opened it.
While you read further up, a plan that finishes stays open until you're back at the end, so nothing moves under you.
A plan you open or fold stays that way while the chat is open.

**Clear finished plans**, at the top of the panel, clears the approved plans and those whose reply has ended from the panel; they stay in the chat, a plan waiting for your approval stays in the panel, and a reply that plans again shows again.
When a teammate's reply stops with its plan unfinished and a newer reply of that teammate plans again, the panel shows only the newer plan; the stopped one stays in the chat.

Once a reply ends, a step it left in progress shows as not done.

### Plan first

With **Plan first** on for a chat (see [Permissions and plans](permissions.md#plan-first)), each teammate first plans in its provider's plan mode, which changes nothing, and waits for your approval:

- **Claude**, **Cursor**, **Grok** and **Local models** hand over their plan and ask about it on an **Approve the plan** card, which shows the whole plan, formatted, with **Approve plan** and **Keep planning**.
  Under the plan, the card lists what else the provider sent with it, such as Cursor's steps.
  When formatting would hide part of the plan, such as a link's title, the card shows the plan as written and says so.
- **Codex** ends its planning turn with its plan, and **OpenCode** and **GitHub Copilot** with an answer, which becomes the plan.
  The plan card then shows **Approve plan**.
  Approving sends "Go ahead with the plan." for you, and the teammate goes on in its usual mode.

![An Approve the plan card with the start of a plan, formatted, a Show all button under it, and Approve plan and Keep planning](/screenshots/approving-plan-card.png)

Writing to the teammate instead of approving starts another planning turn.
Choosing another model, effort or speed for the teammate leaves the plan waiting, so you can still approve it.
A refused plan shows **Not approved**, and an approved one **Approved**.

Plan first holds for each teammate on its own: once a teammate's plan is approved, its later replies run as usual, while the others still plan first.
Turning Plan first on again makes every teammate plan first again.
A reply that's still running when you turn Plan first on switches to planning too, where its provider can do that.
When the provider refuses the switch, doesn't answer in time, or can't switch a running reply, TeamRun stops that reply and says why in its steps.
The same goes for a reply that was just starting when you turned Plan first on.
The teammate's next reply then starts in a new session.

![A cancelled Codex reply whose only step says Codex didn't confirm it switched the reply to planning, so TeamRun stopped it](/screenshots/approving-plan-first-stop.png)

The other providers' plan modes show only their checklist.

## Sub-agents

A teammate can start sub-agents: helpers that work on part of the task.
Each shows as one row in the reply's Activity, with its type, description, status and time.
Opening it shows its plan, its model and usage, its summary or result, and its own steps.

The **Sub-agents** panel lists the chat's sub-agents as cards, under **Finished** and **Running**.
Its tab counts the sub-agents running now.
A running card has **Stop sub-agent**, and **Open transcript** shows its row in the chat.

A provider's own sub-agents that run in the background:

- **Claude**, **Grok** and **Codex**: keep running after the reply, and wake the chat with their results.
- **GitHub Copilot**: holds the reply open until they end, so no one can send it a message until then.
- **OpenCode**, **Cursor** and **Antigravity**: end with the reply.

A reply such a wake starts runs in the mode the teammate has in this chat at that moment, and plans first when Plan first is on.
If **Grok** was started to approve its own tools and the teammate's mode or Plan first now asks for less, or Grok can't switch to the teammate's mode, TeamRun stops that reply before it runs a tool and says so on it.
TeamRun also stops it in two more cases, and the note on the reply gives the reason:

- **A mode that only reads without Grok's tool hook:** the teammate's mode only reads, such as **Ask**, and that Grok session offers TeamRun no hook to check each tool, so nothing could keep its tools to reading.
- **Plan first can't be read:** once Grok has switched the reply to the teammate's mode, TeamRun checks Plan first again, and that check fails.

Your next message starts Grok again in the mode the teammate has then.

### A teammate as a sub-agent

A teammate can also hand part of its work to another teammate of the chat, which runs on its own provider, model and role and answers as a helper.
It never runs in a mode above the one of the reply that started it: when its own mode is higher, TeamRun runs it in a lower one, and its row and its approvals say "Capped at" that mode.
In a read-only mode, such as Plan, it gets none of the [MCP servers you share](mcp-servers.md), and TeamRun turns off its provider's own servers where the provider allows that.
A plain helper is capped the same way, on the provider the reply really runs on, even after [Sustain](sustain.md) moved the reply to another one.
Below unrestricted, its approvals offer only one-time answers.

![Sol, a sub-agent working on Clean the build, asks to run a command, capped at Default below its own mode, Full Access, with Allow and Deny](/screenshots/sub-agent-capped-card.png)

### When Plan first is turned on

Turning [Plan first](permissions.md#plan-first) on while a reply works stops a sub-agent of that reply that could change files, teammate or helper, when one of these has a plan mode, that is, offers Plan first:

- the provider the reply runs on;
- for a teammate, its own provider.

When neither does, as for a helper on a provider without a plan mode under a reply on the same provider, the sub-agent carries on.
An explorer, which only reads, always carries on.

Stopping a sub-agent also stops the background tasks it started, even one its provider reports only after the sub-agent ended.
An approval it had open is withdrawn, and an answer that arrives after that counts as a denial.

Under a sub-agent that was still running, the reply notes: "Plan first was turned on for this reply, so TeamRun stopped the sub-agent working on …, which could change files."
A sub-agent that had already ended gets no such note; only its commands that were still running are stopped.

While a reply plans, the sub-agents it starts run read-only.
Once you approve its plan and its provider confirms that the reply left its plan mode, the sub-agents it starts after that run in the mode the reply works in again.
If the provider refuses that switch or doesn't confirm it in time, the reply notes that it stayed in plan mode, and its sub-agents keep running read-only until the reply ends.
Sub-agents that Plan first stopped stay stopped.

![Sol's row, stopped, with the note that Plan first was turned on for this reply and TeamRun stopped the sub-agent](/screenshots/sub-agent-plan-first-stopped.png)

When a background task won't stop, the reply warns which one still runs and may still change files.
TeamRun keeps it as the sub-agent's until it ends: stop it in the chat's **Background tasks**, or turn Plan first off and on again to try once more.

## Background tasks

A teammate can leave a command running in the background, such as a build or a server.
Before each one starts, a high-risk card asks you and names the command, the folder it runs in and what it's for.
In an unrestricted mode, the command starts without a card.
When you change that mode to one that asks before the command has started, the command doesn't start.
A read-only mode, and Plan first before you approve the plan, start none.

When you switch a Codex chat into or out of read-only mode, the next reply stops the chat's running background commands and sub-agents and tells you which ones stopped.

The **Background tasks** panel lists the chat's tasks under **Running**, with **Finished** below it.
Finished starts folded and shows how many tasks ended; open it for the newest ten, and choose **Show more** at its end for ten more.
Choose a heading to fold or open its group; the heading always shows the count.
TeamRun remembers when you fold Running or [Reminders](#reminders-that-wait), in every chat and after a restart.
A task is named by what it's for, as the teammate described it or as its step in the reply is titled.
When a row is too narrow for the whole name, point at it or move the focus to it to read the name in full.
A task with no description is named by its command.
Choose a task to open its command and its output, each with a copy button and its own scrolling when it's long.
An open output starts at its end and follows new lines until you scroll up.

Each running task has a **Stop** at its end.
Once it ends, a sign takes Stop's place: a green check for Worked, a red exclamation mark for Failed or a gray dash for Stopped.

**Delete finished tasks**, the trash can beside Finished, asks first, then permanently deletes the chat's finished tasks and their output.
When they can't be deleted, for example because the disk is full, they stay in the list and the reason shows under **Finished**.
Running tasks, a task that ends while it asks, and the chat's messages stay.
To hide finished tasks and keep them, turn off **Show finished tasks** in Settings › TeamRun › Chat details.

![The Background tasks panel: under Running a task named Run the browser tests by what it's for, then npm run dev, named by its command, and below them npm run build under Finished, with a green check](/screenshots/approving-background-tasks.png)

### Reminders that wait

A Claude teammate can set itself a [reminder](messages.md#reminders).
Until it's due, it shows under **Reminders** in the same panel, with the teammate, the time and whether it repeats, the next one first.
Choose a reminder to read all of it and how often it repeats.

**Cancel**, the cross at its end, removes a reminder at once, without a question, and it never starts a reply, also after a restart.
The teammate isn't told, so tell it when it should know.

![The Background tasks panel: under Reminders three that wait, the first one open with its whole text and Repeats every 30 minutes, each with the teammate, the time and a cross](/screenshots/approving-reminders.png)

### The count in a reply's header

A reply's header counts its tasks still running, such as `2 tasks running`, and its background agents, such as `1 task, 2 agents running`.
TeamRun's own sub-agents still running after the reply count there too.
The count stands at the end of the row while the reply works and stays there once the reply ends, until the last of that work ends.

![A question, then a finished reply with only text whose name row says 1 task running at its end](/screenshots/approving-task-running.png)

Choose the count to go to that work: the tasks part opens **Background tasks**, also when the panel is closed, and the agents part opens **Sub-agents**.
Background tasks opens **Running** when it's folded, scrolls to the reply's newest running task and marks all of the reply's running tasks for a moment.
When the last one ended just before you chose the count, the panel shows it under **Finished**, unless **Show finished tasks** is off.

![A question, then a finished reply whose name row shows its time, how long it has been working, Copy, Show stats and Stop, and says 1 agent running](/screenshots/approving-background-running.png)

A Claude or Codex task can outlive its reply: Claude Code ends its reply as soon as it sends an agent to the background, so the reply shows Completed while the agent's steps keep arriving under its card.
Once that work ends, the reply's **Show stats** lists under **Time in background** how long it went on after the reply, such as 8m 25s.

![A finished reply's stats, with Time in background 8m 25s](/screenshots/approving-background-ended.png)

When a task ends, the provider may start a new reply on its own, which shows as a new reply from the same teammate.
That reply runs in the mode the teammate has in this chat when it starts, not in the mode the task started in.
When Claude Code won't switch out of a mode that allows more, TeamRun stops that reply, ends that Claude Code and says why in the reply's steps; your next message restarts it in the teammate's mode and goes on with the same conversation.

![A stopped reply with its step open, saying TeamRun stopped it because Claude Code couldn't switch to its Accept edits mode](/screenshots/approving-wake-mode-stopped.png)

When a message of yours finds Claude Code in a mode it won't switch out of, TeamRun ends that Claude Code and restarts it in the teammate's mode for your message, going on with the same conversation.
Background tasks it still ran, such as a dev server, end with it, and the reply's steps say so; ask the teammate to start them again if you still need them.

![A reply whose step says Claude Code couldn't switch to its Accept edits mode, so TeamRun ended it, and its background tasks with it, then restarted it](/screenshots/approving-mode-restart-tasks-ended.png)

Some changes need a new Claude Code, such as another model, a changed shared MCP server or a new saved value for one.
Your next message then starts Claude Code again and goes on with the same conversation, and the background tasks it still ran end with it.
The reply that started such a task says that it ended and why, its row in **Background tasks** says why too, and so does the new reply.
Signing the provider out ends the background tasks of its idle chats too, and they say so in the same places.
[An update of Claude Code](providers.md#automatic-updates) lets them go on, except on Windows when npm installed it.
A task you stopped yourself shows no such reason.

Nothing reruns after a restart: a task still running when TeamRun closes is saved as stopped.

### Programs a command leaves running

A command can end and leave a program running, such as `npm run dev &`.
That program then shows in a row of its own under **Running**, with the command's name and the time since the command started, and its output goes on there.
The row holds nothing up: the reply ends and doesn't count the program among its running tasks, the teammate isn't woken when the program ends, and you can go on writing.
Choose **Stop** to end everything the command left.
When something of it still runs after that, the row stays and names the processes that do.
When TeamRun can no longer follow the program, the row ends and says that something may still run.
The program ends when you stop it, delete its chat or quit TeamRun.
A program that still writes to its command's output also ends when the teammate's session does; a browser or an editor the teammate opened for you stays open.
A command that failed leaves nothing: TeamRun ends what it started.

![The Background tasks panel: under Running the server that npm run dev left, with its output and Stop, and under Finished the command itself, with a green check](/screenshots/approving-left-program.png)

This covers the commands TeamRun runs itself: those of Local models, those an ACP agent asks TeamRun to run, and those a teammate starts with TeamRun's own tool.
Claude Code and Codex run their commands themselves and don't tell TeamRun what one leaves.

### Move a command to the background

On Claude Code, Codex, Grok and Local models, a command that holds up a reply shows **Move to background** at the end of its step's line while it runs and can be moved.

![A running npm run dev step with Move to background at its end](/screenshots/approving-move.png)

It moves the command to the background, as Ctrl+B does in Claude Code and Grok: the reply carries on, the command shows last under **Running** in **Background tasks**, which scrolls to it, and the teammate is woken when it ends.
The reply notes "You moved the command to the background."
Codex waits on a command without saying so, so once it has checked on a running command, the button shows after the reply has been quiet for 5 seconds.
While another of Codex's tools runs beside the command, the reply carries on once that tool ends.
When Codex waits on several commands at once, they all move together.
A teammate's manager can do the same for its direct report, without asking you; the note then names the manager, and the manager learns which commands moved, which had already ended and which were already in the background.
If the reply is removed before TeamRun can save the note, the command still moves and the manager learns that the move went unrecorded.

## Permission requests

When a teammate wants to do something its mode doesn't allow by itself, the reply shows a permission card, and the teammate waits.

![An Open a terminal card, with its risk, its details, Allow once and Deny](/screenshots/approving-card.png)

A provider's own card is headed by the kind of step it is: **Run a command**, **Change files** or **Use a tool**, and **Approve the plan** when it asks you to [approve its plan](#plan-first).
A request from one of TeamRun's modules is headed by what it asks for.
It shows:

- what the teammate asks to do and its details, and, for a module's request, its risk;
- who asks, such as `Codex · command`, `Claude Code · file change` or `GitHub Copilot · tool`, or, for a call to one of TeamRun's modules, the module, the tool, the teammate and its chat, such as `Git · git_commit · Codex in "Fix the login"`;
- for a module's request, when it expires: five minutes after it was asked.

Its buttons, such as **Allow once** and **Deny**, start at the card's left edge, under its details.

When a request nests too deeply to show whole, the card says so above the request's text, before you open its other lines.
If you allow it, the tool gets all of it, so deny it when you want to know first what the hidden part says.

![A Use a tool card that says part of the request is nested too deeply to show, above the request's first lines and Show all lines](/screenshots/approving-deep-request.png)

A card shows up to 12 lines of details, and **Show all N lines** for a longer one, or **Show all** when the text is formatted or long lines wrap.
It opens the details to at most 24 lines, or two fifths of the window's height when that is less, but never to fewer than the 12 it folds at, and they scroll beyond that, with the card's buttons in view.
Except for a plan, a provider's card shows every input the tool gets, each with its name, such as the text to type into a terminal or the contents of a file to write.
It also shows the folder a command runs in, Claude's description of its command, the provider's reason, and the files Codex or an ACP agent is about to change with their diffs, whenever the provider gives them.
An ACP agent's diff is left out only when one edit in its inputs already shows the same file, old text and new text.
Inputs TeamRun knows have plain names, such as **Time limit** for Claude Code's `timeout`, **Old text** and **New text**; any other input keeps the name the tool gives it.
When Claude Code asks to use one of TeamRun's tools, the card says what the tool does, such as **Send keys to a terminal**, and its **Kind** line gives the tool's name.
A value of several lines has its name on a line of its own, and each of its lines starts with a bar, `│`.
In a file's text and its diffs a tab shows as a tab, and other hidden characters show escaped.
When a part can't be shown, such as a value over 4,194,304 characters (4 MiB of plain ASCII text) or one TeamRun couldn't read, the card says so above the request's text.
It also says when Codex asks to change files without naming them: if you allow that, it can change any of them.
When an ACP agent sends a step's input or changes before it asks about that step, and the request leaves them out, the card shows them from the step; what the request says itself comes first.
The card's title is the request's own when it has one, and a TeamRun tool you approved runs without asking only when the request itself names it, never when only its step does.
A request from a sub-agent takes only that sub-agent's step, even before TeamRun knows the sub-agent, and never a step of the main chat with the same id.
The files an ACP agent's request names as its locations show on the card unless a path in its inputs or diffs is each of them, whole and the same.
When neither the request nor its step says what the agent will do, the card says so, so you don't allow something you can't see.
Anywhere else, a tab, a character that turns text around such as U+202E, or any other hidden character in a detail shows by its code, as `\u{0009}` or `\u{202E}`, so a command or a commit message reads as it will run.
When the text holds such a code itself, the card doubles its backslash, as in `\\u{0009}`, so the two never look the same; every other backslash stays as it is.
An empty value shows as `""`, and one that holds quotes at both ends itself stands on a line of its own, after a bar.
A detail with no label of its own shows as its value alone, with an empty line between details, and each line of a message a teammate wrote, such as a commit message, starts with a bar, `│`.
On a Stage or Unstage card, each file gets the same bar when a name after the first starts with a space, which could look like the rest of the name above it; one file alone never gets it.
A secret keeps its label and shows as hidden.

![A Grok card to write release-notes.md that says Grok didn't say what it will do, as the request has no input and no changes, above Allow and Deny](/screenshots/approving-unsaid-request.png)

A step's one-line summary can cut a command short, ending in `…`, or name only a few of a tool's inputs; the card shows them all.
When Claude Code says why it asks, the card shows a **Why you're asked** line: the ask rule in your Claude Code settings that matches, or Claude Code's own reason.
A secret a tool call carries, such as text typed into a page's password field, is stored masked as `••••••••`, and so are the keys a teammate types into a terminal that waits for a password.
When the teammate runs on Pi, a model server or an ACP agent, all keys it types into a terminal are stored masked, even a plain `y`, since its steps don't say whether the terminal waits for a password.
Text a teammate types on the computer is stored masked too, on its own or among several steps at once, except in the ACP agents' calls described next.
An ACP agent may not name the tool it calls, so TeamRun recognizes its own typing calls by what they send, and hides any call that has the fields one of its typing tools needs until it knows whose call it is.
When another server's call with those fields fails, it stays hidden too.
A call without a name that misses one of those fields shows what was typed: TeamRun hides it once it receives that same call while the step is still open, and otherwise the text stays readable.
After a very long reply with many such calls, a late update of an old step shows only as **An earlier step**.
A request about such a step hides its input too, since TeamRun no longer knows whether it types.
TeamRun can't recognize a call when the agent changes what it shows of the input, puts it more than one level inside other data, or writes the text only into the step's title or a message.
When the teammate's own summary of such a call repeats the text, the step doesn't keep the summary either.
When TeamRun can't read such a call, it stores nothing of what was typed, and a failed call says only that it failed, with the reason when the terminal or the computer gave one TeamRun knows.
A card that asks to send keys to a terminal or to type into an app shows that text in full while it waits for you; once the request has ended, whichever way, TeamRun keeps it masked, and for a call it can't read it keeps only a note that the input is hidden.
On a card for an ACP agent's call that types, the choices are named **Allow once** and **Deny** in TeamRun's words, since the agent's names for them could repeat the text; when the agent offers two of a kind, its own words follow only while the card waits.
A card for an ACP agent's call that TeamRun can't recognize, as described above, keeps its text after it has ended too.
Requests that ended before you updated stay as they were stored.

Most cards offer **Allow once** and **Deny**, and some offer more:

- Computer use's requests for the screen or for an app offer **Allow in this chat** in place of Allow once.
  The teammate then keeps that access in this chat.
  You can revoke it on the **Computer use** page; see [Computer use](computer-use.md).
- The Browser's requests can offer **Allow for this chat** or **Allow this site for the workspace**, and **I'll type it myself**, which puts you in the field to type it yourself.

A teammate's message to another chat asks on a **Send a message to the chat** card, which names the chat, who the message starts, the provider and mode each of them runs on, with **Plan first** when they plan first, the folder and the message.
The provider reads as on the **Providers** page, such as **Personal · Claude Code**; for a teammate with Sustain on whose own account is out, it is the fallback the reply would start on.
The folder is where its links lead.
If any of that changes before the message is sent, such as the chat's folder or a teammate's provider, nothing is sent and a new card asks you again with what changed.

![A Send a message to the chat card naming the chat, who it starts, the provider and mode Bob runs on, the folder and the message, with Allow once and Deny](/screenshots/approving-send-card.png)

### A start in a mode that allows more

A hand-off, or a message a teammate sends to another chat, can start a teammate in a mode that allows more than the sender's own.
TeamRun then asks you first, on a High risk card such as "Start Bob in Allow all, a mode that allows more than the hand-off's sender", whose **From** and **To** name each teammate and its mode.
Only **Allow once** lets the reply start.
If you deny, the reply says the teammate didn't start, and why.
A `teamrun send` with no teammate's sender token counts as read-only here: see [Messages with no sender token](command-line.md#messages-with-no-sender-token).

While a request waits, its chat in the Explorer says **Waiting for permission**; the reply shows the card.
You can also answer it on the page [Today](today.md), which lists the requests of all chats.

If you lower a mode while a request waits, each waiting request the new mode refuses closes at once, so a late **Allow once** can't grant it.
It closes as denied, or as cancelled when the new mode stops the reply first.
That happens when you turn a teammate's mode down, in its dialog or in this chat, or turn **Plan first** on.
It holds for the provider's own requests and for those of TeamRun's tools, such as adding a folder to another chat, a click in the Browser or typing in a terminal.
The card that asks before a teammate's message starts a reply in a mode that allows more closes too, and that reply doesn't start.
When the new mode stops the reply as well, its note says why.

A provider can still ask for something in a mode that only reads, such as Codex in Read Only.
TeamRun then refuses it, also when you choose **Allow once**, and says that the permission mode doesn't allow it.

A teammate in an unrestricted mode mostly doesn't ask, also not to start a background task or to use a terminal it opened itself.
Some requests still wait for you, such as one whose answer would stay for the whole chat, and computer use's access to the screen or an app: [Unrestricted modes](permissions.md#unrestricted-modes) lists them.

Only you answer a request, in the window.
No command answers one.

### A request you can't see

A request can wait far up in a chat, above later replies.
While its card is out of sight, a row right above the message box shows it: who asks, what for, and **Allow** and **Deny**.
Point at the name to see since when it waits.
**Review** stands in place of **Allow** when the row can't show the whole request, so you never allow what you can't read.
It opens the whole request right above the message box, as pressing the request's text does; a question has **Answer** there.
The row goes away while the card itself is in view, and once the request is answered anywhere.
With several such requests the row shows the oldest and how many more wait, such as **4 more wait**, which opens the others above it.
In an Organization chat the row also shows the [requests of everyone below](organization-messages.md#requests-of-everyone-below).
**Allow** and **Deny** take no press in the first half second, so a row that has just come takes no press meant for something else.

![A chat at its latest message, with a row above the message box that shows Lead, the command npm test, and Allow and Deny](/screenshots/approving-request-above.png)

### An added ACP agent's command

An added ACP agent that runs a command in TeamRun's terminal asks on its own **Run a command** card, with **Run once** and **Don't run**.
The card shows the command, the folder it runs in and every environment variable the agent sets for it, such as `Variable: FORK_PIDS=/tmp/fork.pid`.

![A Run a command card for an added ACP agent's command, with its folder, the variable it sets, Run once and Don't run](/screenshots/approving-terminal-card.png)

A permission card you approved for that same command in that same folder covers one run without asking again.
A command that sets variables of its own always asks, even then.
An argument that holds a space or a quote shows in quotes on the card, such as `echo "a b"`, and a command with such an argument always asks too.

### What a Browser step says

A Browser step says how it was decided, such as `you allowed it`, `allowed earlier`, `low risk, allowed`, `allowed by this chat's mode` or `you typed it yourself`.
Opening a page on a site the project already allows is low risk and goes ahead without asking.
Before the first card, one line lists the Browser steps that went ahead without asking.

When you deny a Browser step and the teammate makes the same call again, the two steps stay apart.
The step you denied says `you denied it` and shows no page, button name or screenshot, since nothing ran.
The page, the button's name and the screenshot show on the step that ran.

![Two Browser steps of one reply: the click that was denied, and the same click tried again, allowed, with its button's name and its page](/screenshots/approving-browser-denied.png)

## Questions

A teammate can stop to ask you questions.
The reply shows a card under the teammate's name with each question, its options, **Pick any** when it takes several choices, and an **Other…** field when you may type your own answer.
The name above says who asks, so the card doesn't say it again; a sub-agent's card still names the sub-agent.
**Answer** and **Skip** start at the card's left edge.
**Answer** waits until every question has an answer; **Skip** answers none.
While only questions wait, the reply's open step says **Waiting for your answer**.

Other teammates in the same chat can start their queued replies while you decide.
If they do, the waiting reply says “Later replies went ahead while this one waited for your answer.”
The teammate that asked still waits before starting its own next reply.
For a question in an Organization chat, TeamRun also tells the teammate's manager which chat is waiting.
This notice goes to the manager's Organization chat only if it already exists and the question is in a different chat.
You can also answer the question from that notice; see [When a teammate waits for you](organization-messages.md#when-a-teammate-waits-for-you).

Once answered, the card folds to each question with its answer.
An answer goes only to the teammate that asked, also when it names another one.
If an answer to a question that didn't hold up the reply can't be sent, such as while its provider is turned off, it waits [above the message box](messages.md#waiting-messages) with the reason, until you send or remove it.
A secret answer shows as hidden and is never stored.

Which providers ask this way:

- **Claude Code**, **Codex**, **Grok**, **Antigravity**, **Local models** and added ACP agents ask with a card, and so do **Pi**'s extensions; Pi itself asks in its reply's text.
  Antigravity asks each question as one choice, with an optional answer in your own words beside it.
- **GitHub Copilot**, **OpenCode** and **fx** ask in plain text in their reply, and you answer with a message.
- **Cursor**: when it sends a question that TeamRun can read, its choices show on a card.

A sub-agent's question or request names it on its card.

## From the tray

The tray's menu, in the Windows notification area, the macOS menu bar or the Linux tray, shows what waits for you even while TeamRun's window is minimized or closed.
Turn the icon on or off in **Settings › Notifications**, with **Show TeamRun in the notification area** on Windows, **Show TeamRun in the menu bar** on macOS or **Show TeamRun in the tray** on Linux.

- Each reply that waits for your answer, such as a permission request or a question, comes first, the oldest at the top, as *Builder* **waits for you in** *Trail notes*.
  Choose it to open that chat, in front, ready for your answer.
  At most five show; **and** *3* **more waiting** below them opens TeamRun.
- One greyed row counts the work that runs, such as **24 tasks, 2 replies and 1 sub-agent running**.
  A reply that waits for you isn't counted, and when nothing runs the row isn't there.

On Windows 11 a new tray icon starts behind the **^** button on the taskbar; drag it onto the taskbar to keep it in sight.

## When work comes back

Some work goes on after a reply ends, and wakes the chat when it's done.
The new reply then starts with a row that says what came back; open it to see more:

- *The teammates who replied* **from** *a chat* **›**: replies from a chat your teammate sent work to, with the same line a message from another chat has.
  Choose **from** *the chat* to go there.
- **No reply from** *a chat* **›**: that work never came back, with why, such as TeamRun restarting first.
  When a restart cuts work sent to several chats, one row, **No reply from** *the number of* **chats ›**, lists them all.
  Click a chat there to go to it; a double-click, or Ctrl+Enter (Cmd+Enter on macOS), also keeps its tab open.
- **Sub-agent "Search" ›**, or the same for a background task: open it for the sub-agent's summary or the command's last lines, which look the same as a step's.
  A sub-agent or task that didn't succeed says how it ended after its name, such as **Background task "Build" · Failed (exit code 1) ›** or **· Stopped**.

A teammate woken this way carries on where its reply left off, so before it does anything, TeamRun checks that it may still reach what that reply could.
When the teammate's mode turned read-only since then, the chat moved it to another account, API key, profile or server address, or a shared server it used was taken away, signed out, lost a value it needs or was edited, such as a new address under the same name, the new reply stops at once with a note that says so, and runs no tool.
If TeamRun can't read what the teammate may still reach, the new reply stops the same way, with a note that says it couldn't check.
The teammate's session ends with it, and your next message starts the teammate again with only what it may use now.

## When a reply fails

A failed reply shows its reason in the chat, in the provider's own words, with the error's code when the provider gave one, such as `Internal error (code -32603)`.
The red error says it once: the reply's header doesn't add **Failed**.

- When the provider doesn't offer the chosen model, the error says so; choose another model in the message box or in the teammate's dialog.
- When the provider's plan is used up, a line above the error says so, such as `Codex · Work: used up, back at` *a time*.
  To keep working, see [When usage runs out](sustain.md).
  Grok's answer that its usage balance is exhausted counts as a used-up plan too.
  A reply stopped at a usage limit keeps what the provider said after the stopped line.
- When the provider can't open the teammate's session, for example because it starts slowly or there's no network, TeamRun tries once more with most providers.
  If it still can't, the reply ends with the reason, and your next message tries the same session again.
  When the provider says that the session is gone, the teammate starts a new one, and the chat says so.
- When a reply fails again in the session the teammate's last reply failed in, the error says so, with Grok's or the agent's own words.
  **Start a new session** starts that teammate's next reply in a new session, as **Reset session** in the chat's teammates does.
  The button resets only the session that failed: it goes away once a later reply or a reset follows, so an old error can't end a newer session.

![A failed reply whose error says it failed again in the session its last reply failed in, with Start a new session under it](/screenshots/approving-failed-again.png)

- When the chat wasn't on screen, a notification tells you, with **Open chat**.

More fixes are on [Troubleshooting](troubleshooting.md).

## Stop

A working reply has **Stop** at the end of its name row.
Stop ends the reply and its running sub-agents, and closes its open cards.
On a line that several replies share, it ends each of them that runs.
When another reply joins that line after you chose Stop, choose Stop again to end that one too.
More on Stop is in [Messages](messages.md#stop).
A stopped reply hands off to no one.

A reply whose turn has ended keeps its Stop while one of its sub-agents still runs.
