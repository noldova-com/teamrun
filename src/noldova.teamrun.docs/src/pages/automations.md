# Automations

With an automation, a teammate starts work by itself: at a time you set, or when something happens on GitHub.
You say once what it should do, such as "every weekday at 9, tell me what changed since yesterday".
Automations run while TeamRun is open.

## Open the automations

Choose **Manage automations** in the View menu, or in Settings › TeamRun under **Teammates and providers**.

The page lists your automations in groups, by what starts them, each with how its last run ended and, when there is room, its next start.
**Runs**, below them, lists the newest runs; choose one to open its chat.
Fold a group by its heading; it stays as you left it.
A dot on a folded heading says that something inside waits for you, failed or turned itself off.

![The Automations page, with two automations at a set time, one on GitHub, and their newest runs by day](/screenshots/automations.png)

## Add an automation

1. Choose **Add automation**.
2. Under **What to do**, write the task as you would write it to the teammate.
3. Give it a name, and choose the teammate and, if the work belongs to one, the project.
4. Under **Starts**, choose **At a time** or **When something happens on GitHub**.
5. Choose the chat and the permission mode, then **Save**.

The sentence at the top of the form says in words when it starts and who does the work.
You can have up to 50 automations.

![The form of a new automation, with what to do, its name, its teammate, when it starts, its chat and its permission mode](/screenshots/automations-form.png)

You can also ask a teammate for one, such as "do this every Monday at 9": see [Suggesting an automation](tools.md#suggesting-an-automation).

### At a time

An automation can start once, every day, on chosen weekdays, or every few hours, one hour apart at the least.
The form shows when it starts next.

When its time comes while TeamRun is closed or the computer sleeps, TeamRun starts it once afterwards, for the latest time it missed, and **Runs** counts the earlier ones.
As at any other time, the start can wait or be skipped: see [When it doesn't run](#when-it-doesnt-run).
A run that starts more than two minutes after that latest time says that it started late.

### When something happens on GitHub

[Sign in to GitHub](git.md#sign-in-to-github) first, and name the repository as `owner/name`.
One of these starts the automation:

- a check fails;
- all checks pass;
- a pull request opens;
- an issue opens;
- someone comments on an issue or a pull request.

With **Only on what I opened**, only your own issues and pull requests count.

Some things start nothing:

- what someone does who can't write to the repository;
- your own comments;
- the checks of a pull request from a fork;
- what happened before you added the automation or turned it on.

While TeamRun runs, it looks at GitHub for each unchanged automation about once a minute, and not while automations are on hold or 20 events wait for that automation.
Right before a start, it asks GitHub again whether the person who caused it can still write to the repository.
While GitHub gives no answer, the automation waits, for an hour at most; after that it starts nothing, and **Runs** says why.
Within any hour, GitHub starts one automation at most six times.
After TeamRun was closed for long, it may skip older events; **Runs** says so.

### Its chat

- **Its own chat:** each run starts afresh there and doesn't remember the earlier ones.
- **A chat you choose:** each run goes on with that chat and what was said in it.

## What it may do

An automation works in the permission mode you save it with, and never in one that allows more than the teammate has.
The form warns you when the teammate would change files or run commands without asking, also while you are away.
See [Permissions and plans](permissions.md) for what each mode allows.

When a run needs your permission, it waits, and a notification tells you.
Open its chat to answer.

When the mode would allow more now than when you saved the automation, the automation turns itself off and says so.
To go on, allow that in its menu or choose another mode, then turn it on.

## Run, stop or change one

The switch in its row turns an automation on or off.
Point at the row and press the button before its switch, or right-click the row, to open its menu:

- **Run now** starts it at once, unless automations are on hold, it already works, two others do, or its chat is busy; TeamRun then says which.
  **Stop** stops the run that works.
- **Edit** opens the form again.
- The chats it started open from here.
- **Delete automation** removes it.

**Stop all** stops every run and holds all automations until you choose **Resume**, also after a restart.
When TeamRun can't save that, such as on a full disk, it keeps trying, and the page says so until it is saved.
When the page says that the automations may run again at the next start, TeamRun couldn't save it anywhere, so keep TeamRun open until that sentence is gone.
When TeamRun can't read whether all are stopped, it starts none and says so, and runs that work go on; **Stop all** stops those too, and **Resume** lets automations start again.

## When it doesn't run

- **Two at once:** two automations work at the same time at most; the next one waits.
- **Still working:** when its last run still works or waits for you, a new time is skipped.
- **Its chat is busy, or the usage is used up:** it waits until the teammate can reply.
- **Three failures in a row:** it turns itself off and tells you why.
- **Another repository or account:** when another repository has the same address on GitHub, or TeamRun uses another GitHub account for it, the automation turns itself off.
  Look at it, then turn it on again.
