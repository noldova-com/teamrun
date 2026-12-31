# Permissions and plans

A permission mode says how much a teammate may do without asking you first: read only, change files, run commands, or everything.
Each provider has its own modes, under its own names, and TeamRun offers exactly those.
**Plan first** goes one step further: the teammate writes a plan, and changes nothing until you approve it.

## Choose a mode

There are two places:

- **For this chat:** the permission button beside the picker opens **Permissions in this chat**.
  It lists the provider's modes with what each allows, marks the default, and offers **Plan first**.
  Its last row, such as **Change Reviewer's default…**, opens the teammate to change its default.
- **As the teammate's default, everywhere:** **Permission mode** in the teammate's dialog; see [Teammates](teammates.md#add-a-teammate).
  A chat with its own mode for the teammate keeps it, and the dialog [names that chat](teammates.md#change-or-delete-a-teammate).

![Permissions in this chat open, with Codex's modes, the default marked, and Plan first](/screenshots/permissions-menu.png)

The button shows a shield; a checklist while Plan first is on; and a warning sign while the teammate runs in an unrestricted mode.
TeamRun's own tools follow this mode too.

## Each provider's modes

| Provider | Modes (the default in bold) |
|---|---|
| Claude Code | Auto, Manual, **Accept edits**, Plan (read-only), Bypass permissions (unrestricted) |
| Codex | Read Only (read-only), **Default**, Plan (read-only), Full Access (unrestricted) |
| GitHub Copilot | **Agent**, Plan (read-only), Autopilot (unrestricted), Allow All (unrestricted) |
| Grok | **Default**, Plan (read-only), Ask (read-only), Always-approve (unrestricted) |
| OpenCode | **Build**, Plan (read-only), Allow All (unrestricted) |
| Cursor | **Agent**, Ask (read-only), Plan (read-only), Allow all (unrestricted) |
| fx | **Auto**, Ask, Full access (unrestricted) |
| Pi | **Ask first**, Read only (read-only), Allow all (unrestricted) |
| Antigravity | **Default**, Accept edits, Auto, Plan, YOLO (unrestricted) |
| Local models | **Ask**, Read only (read-only), Plan (read-only), Allow all (unrestricted) |
| Muse Code and ACP agents | The modes the agent itself lists. |

Some of these are TeamRun's own:

- Cursor has no mode that asks nothing, so its **Allow all** is TeamRun's: Cursor runs in Agent, and TeamRun allows each of its requests.
- Pi has no permission system of its own, so all three of its modes are TeamRun's.
- A local model has none either: TeamRun runs its tools itself, so all four modes are TeamRun's.

Antigravity's **YOLO** starts the Antigravity CLI with its own `--dangerously-skip-permissions`, and its session stays in Default.

In Read Only, Default and Plan, Codex's requests come to you, also when your own Codex settings name Codex's own reviewer for the whole chat.
Codex settings that your organization manages can still choose another reviewer.

## Unrestricted modes

Choosing a mode that lifts the provider's restrictions asks you first, such as **Use Bypass permissions?**: the provider won't ask you before it acts, so choose it only for work you'd let it do unattended.

In such a mode, a teammate runs commands and sends keys without asking in a terminal it opened itself, inside its chat's folder, as it runs its provider's own shell.
It also starts a [background task](approving.md#background-tasks) without asking; the command shows in **Background tasks**, where you can stop it.
Even then, some requests still wait for you, each with a **Why you're asked** line that says what the mode doesn't cover:

- any other request TeamRun rates as high risk, such as one that acts outside the teammate's own terminals;
- one whose answer would stay for the whole chat, or outlast this one call;
- a high-risk one that lets you take over from the teammate; a lower-risk one is allowed once and not shown;
- access to the screen or to an app, for computer use.

Once you type, paste or change the folder in a terminal the teammate opened, its commands and keys there wait for you too, with the same **Why you're asked** line, for as long as that terminal stays open.

Only you can choose an unrestricted mode.
When a teammate's message would start another teammate in one, and the sender's own mode allows less, TeamRun [asks you first](approving.md#a-start-in-a-mode-that-allows-more).

## Change the mode while a reply runs

What happens to the running reply depends on its provider:

| Provider | A mode chosen while its reply runs |
|---|---|
| Claude Code | The running reply takes it at once, looser or stricter. A change to Auto, or in a reply that started in Auto, works as with every other provider. |
| Every other provider | A stricter mode stops the running reply. Any other one counts from the next reply. |

- **When the running reply takes it,** the new mode decides each request that isn't answered yet, and each later one.
  In Bypass permissions, TeamRun allows an open request that the mode wouldn't ask about.
- **When it counts from the next reply,** the permission button says so, such as **Bypass permissions, next reply**, with a clock in place of its sign.
  Its tooltip names the mode this reply goes on in.
  Without room for the words, the button shows only the clock.
  To change sooner, choose **Stop this reply and go on in Bypass permissions** in the button's menu.
  When several teammates reply at once, it stops only that teammate's reply, and the next one starts once the others have ended.
- **A stricter mode that the running reply can't take** stops the reply at once, and a line in it says why.
  The button then shows the new mode as usual.
- **When Claude Code doesn't say in time whether it took the mode,** the reply stops too, since it could go on in either; the next one starts in the new mode.

A reply that is planning keeps its mode until its next reply, and TeamRun allows no request by itself while it plans.
When a message names several teammates, each one's row says whether its mode counts from its next reply.

Claude Code still asks you in Bypass permissions about a few things, and so does a reply that changed to it while it ran:

- a command or tool that one of your own Claude Code ask rules names;
- what Claude Code's own safety check stops, such as removing a whole folder;
- what a hook of yours asks about;
- a question to you, and a plan to approve;
- any kind of request TeamRun doesn't know.

Only your own choice in this chat's permission menu changes a running reply.
The chat keeps the mode you choose there, also when it is the teammate's default and that default changes later.
Another default for the teammate, another chat, an agent's tool, an automation or a restart never allows an open request.

## Read-only modes

In a read-only mode, the teammate can look but not change anything.
The table above marks these modes: **Ask** on fx and Local models, and **Plan** on Antigravity, aren't among them, since they ask you first instead.
TeamRun's own tools that would change something are refused there, not asked about.
A provider can still ask for something in such a mode; TeamRun refuses it, also when you choose **Allow once**.

## Projects you trusted in Claude Code

In a project you trusted in Claude Code, a Claude teammate works with that project's setup, as Claude Code does in your terminal: its instructions, skills, commands, sub-agents, hooks and permission rules.
So its hooks run on your computer, and a command that its allow rules cover runs without asking you.

- **To trust a project,** start `claude` in its folder and accept the question there.
  For a provider in a folder of its own, start it with `CLAUDE_CONFIG_DIR` set to that folder.
  TeamRun never trusts one for you; until you do, the teammate uses only your own Claude Code settings.
  The project's setup counts from the teammate's next reply.
  While its background tasks or sub-agents still run, it counts from the first reply after they have ended, or earlier when TeamRun has to start Claude Code again for another reason, such as another model.
  When the project has instructions, skills or settings of its own, a line in the chat says that they aren't loaded; open it to copy the command that starts `claude` there.
- **What it covers:** a trusted folder counts for everything below it, except a Git repository inside it, which needs its own trust.
  A Git worktree has the trust of its main checkout.
  An allow rule in a project's `.claude/settings.json` counts only when you trusted that project itself, not just a folder above it.
- **To take it back,** open Claude Code's `.claude.json`, find the project's folder under `projects`, and set `hasTrustDialogAccepted` to `false`.
  Do the same for each trusted folder above the project, up to its Git repository, and for a worktree's main checkout, since their trust covers the project too.
  The file is in your home folder, or in the provider's folder when that isn't `~/.claude`.
  If Claude Code's folder still holds a `.config.json` from an older version that isn't empty, Claude Code uses that one instead.
  It counts from the teammate's next reply.

## Plan first

When the provider has a plan mode and the chosen mode isn't read-only, **Permissions in this chat** offers **Plan first**: "Plans for your approval before it changes anything".

With it on:

1. Each teammate first works in its provider's plan mode, which changes nothing, and ends with a plan.
2. You read the plan in the reply, and approve it, or write back to have it plan again.
3. Once approved, that teammate goes on in its usual mode.

Plan first holds for each teammate on its own: once one teammate's plan is approved, its later replies run as usual, while the others in the chat still plan first.
Turning Plan first on again makes every teammate plan first again.

When Codex starts planning or you approve a plan, the reply can start alongside earlier work on the same server.
If it needs another server, the chat names the work it must wait for and you can stop that work in [Background tasks](approving.md#background-tasks).

Turning Plan first on while a reply works stops that reply's sub-agents that could change files, and the background tasks they started, when the reply's provider or the sub-agent's own provider has a plan mode; [When Plan first is turned on](approving.md#when-plan-first-is-turned-on) says which ones and when the reply notes it.

How each provider shows its plan and asks for approval is on [Following and approving the work](approving.md#plans-and-plan-first).

## Who can change these

Only you, in TeamRun's window.
A teammate's mode, Plan first, a plan's approval and who answers in a chat change only from the window: a message from a teammate, another chat or an outside agent can't change them.
