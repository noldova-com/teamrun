# Tools teammates use

Each teammate brings its provider's own tools, such as its shell and file editing.
TeamRun gives every teammate, on every provider, more of its own:

| Tools | What teammates do with them | More |
|---|---|---|
| Terminals | Run commands in the chat's terminals, where you watch them. | [Terminals](terminals.md) |
| Browser and pages | Browse in the chat's own Browser page, and show you their work as a page. | [Browser and pages](browser.md) |
| Git and GitHub | Commit, branch, push and pull; read issues and pull requests, and open one. | [Git and GitHub](git.md) |
| Computer use (preview) | See your screen and use your apps, once you turn it on and allow it. | [Computer use](computer-use.md) |
| MCP servers | Use the servers you share with them. | [MCP servers](mcp-servers.md) |
| TeamRun itself | Work with chats, teammates and pages, as you would. | [Below](#teamruns-own-tools) |

What a teammate may do without asking you follows its permission mode in the chat: see [Permissions and plans](permissions.md) and [Following and approving the work](approving.md#permission-requests).
Only you answer a card, in the window: no tool or command can answer one for you.

## TeamRun's own tools

Teammates can work with TeamRun itself:

- **Chats and projects:** list, create, rename, move and delete chats; list, open and forget projects; add a teammate to a chat, or take one out.
- **Messages:** read a chat's messages, and send a message to another chat, which starts the teammate there.
  A teammate can ask to be woken when the replies end.
  Without asking, it gets a new turn when a reply to its message fails or is stopped, with the reason, such as **was stopped by the person**, and with the message nobody read when the reply hadn't started.
  This also covers a later reply that the other teammate's background task or sub-agent starts from that work.
  When such a reply goes back to no teammate's message, the teammate's manager in the organization hears of it, in the manager's Organization chat.
  A reply to your own message tells no teammate: you see it in its chat.
  One stop of several replies gives one such turn, and each counts towards **Teammate turns**.
  A reply whose own sub-agent or background task is still running counts as ended only once that work ends, and once the turn the teammate there takes for it ends too, so the waking teammate gets that turn's text.
- **Teammates and providers:** list them, with each teammate's settings, department and manager; check a provider's sign-in; and add, change or delete a teammate.
  Also move one or more teammates, or everyone in a chat, to another provider of their Sustain lists; see [below](#moving-teammates-to-another-provider).
- **Organizations:** read an organization the teammate belongs to, and change it: its name, its units with their type, leader and colour, and which teammates are in it.
  A teammate can also create an organization, with itself at the top, or delete one it belongs to.
- **Panels:** open or close the Teammates or Providers page, a chat, its Browser page, or a panel such as Work, Edited files, Plan or Background tasks.
  TeamRun refuses while you're typing.
- **Pages and canvases:** show an HTML file from the chat's folder as a page, edit it, and lay out pages on a canvas.
- **Approvals:** see which cards wait for you.
- **Flags:** put one line in front of you, for something to decide or look at that can wait, and take it back; see [Flags for you](messages.md#flags-for-you).
- **Reminders:** list the reminders the teammate has waiting in the chat, and cancel one; see [Reminders](messages.md#reminders).
- **Helpers:** start a helper to share the work; see [below](#helpers).
- **Background tasks:** run a command in the background; see [Terminals](terminals.md#background-tasks).
- **Stop:** stop a chat's working replies and helpers.
- **Move to background:** move the command a direct report's reply waits on to the background; see [Move a command to the background](approving.md#move-a-command-to-the-background).

### Which settings a teammate runs with

`teamrun_list_chats` tells a teammate which provider, model, effort, speed, context window and mode each teammate's next reply in a chat uses, and which of them you chose for that chat only.
With `teamrun_own_settings`, a teammate reads the provider, model, effort, speed and mode its running reply uses, by the names you see, so it can sign an issue, a pull request or a commit correctly.
A change you make while a reply runs shows from the next reply on.

With `teamrun_set_chat_settings`, a teammate sets the model, effort or speed that it, or another teammate of the chat, uses in this chat only, or goes back to the teammate's own.
Only you can let a teammate use another provider in a chat; the tool leaves that choice as it is.
The next reply uses them, and the chat's history says who set what.

### Suggesting an automation

With `teamrun_propose_automation`, a teammate suggests an automation when you ask for one, such as "do this every Monday at 9".
A card shows its name, when it starts, the task, the permission mode and the chat, and nothing is saved until you choose **Allow once**, in every permission mode.
A run that an automation started can't add another.
See [Automations](automations.md) for how they work.

### Moving teammates to another provider

With `teamrun_move_teammates`, a teammate moves one or more teammates, or everyone in a chat, to another provider, as you do with **Move to provider**: see [Sustain](sustain.md).
You're asked once for the whole move, in every permission mode.
Only accounts in a teammate's own Sustain list count, and an account that is used up, turned off or signed out is refused.
The answer says for each teammate where it works now, or why it wasn't moved.
A reply that is running ends where it started, and permission modes stay as they are.

### Who a teammate can reach

When a teammate uses `teamrun_list_teammates`, it sees units and managers only for organizations it belongs to.
With `teamrun_organization_place`, a teammate can see its own manager, direct reports and the units under it.
Each unit names its leader or says it has none.

A lead uses `teamrun_message_report` to send work to a direct report's Organization chat.
The tool automatically requests a new turn for the lead with the last text of each reply, so it takes no `wake_when_done` option.
With `teamrun_give_issue`, a teammate says which teammate works on an issue, so that you see it beside that teammate before the work starts.
It sends no message, and an issue belongs to one teammate: giving it again moves it.
An issue that isn't there or is closed isn't given, and the teammate is told so; when TeamRun can't read its repository or can't ask GitHub, it's given with a note.
The issue stays with that teammate until somebody gives it to another one, takes it away, or it's closed.
An issue that was taken away belongs to nobody until somebody gives it again.
A message to an Organization chat goes to the teammate the chat belongs to, whomever it names, never to another.
No other teammate can be added to such a chat.
Both `teamrun_send_message` and `teamrun_message_report` take `urgent`, for a message that must stop or correct work that runs now; see [Urgent messages](messages.md#urgent-messages).
If the report's background task or sub-agent later starts a follow-up reply, the lead can hear back again when that reply ends.
Each follow-up counts towards **Teammate turns**.
If the next turn would exceed **Teammate turns** or **Teammate hand-offs**, the lead's chat shows a limit notice and no new turn starts.

### Reading long results

When a message preview cuts off text, a teammate can read the rest in parts with `teamrun_read_content`.
For a list or a group of fields, it uses `teamrun_read_cut`.
You can [read those parts from the command line](command-line.md#long-outputs) too.

### When they ask you

| Asks | Tools |
|---|---|
| Never | Tools that only read, such as listing chats or reading messages, and small changes: creating or renaming a chat, adding a teammate to a chat, starting a sub-agent, and showing a page or a canvas. |
| Medium risk | Sending a message to another chat, stopping another chat's replies, resetting another teammate's session, setting another teammate's model, effort or speed for a chat, taking a teammate out of a chat, moving a chat to a project, changing a chat's folders, opening a project, adding or changing a teammate, and creating or changing an organization. |
| High risk | Deleting a chat, forgetting a project, deleting a teammate or changing its provider, moving teammates to another provider, deleting an organization, a unit or a unit type, and running a background task. |

These cards offer **Allow once** and **Deny**.
In an [unrestricted mode](permissions.md#unrestricted-modes), the medium-risk ones and starting a background task show no card.
A teammate can't delete its own chat, forget its own project, or take out or delete itself.

On Antigravity, and on an added ACP agent that names them when it asks, as Gemini CLI, Claude's own ACP adapter and Qwen Code do, only TeamRun's tools that read run without asking; the others ask.
On fx and on other added ACP agents, TeamRun's tools that read ask too.

## Canvas

Ask a teammate to lay out several versions of a design on a canvas so you can compare them side by side.
The canvas opens in its own tab, named after the canvas.
You see all the artboards on its first page.
Each artboard shows a version of a [page the teammate made](browser.md#pages-your-teammates-show-you).
When the teammate revises an artboard or moves it, the open tab updates.

### Zoom, focus and pan

The canvas tab's toolbar names the canvas, with **Zoom out**, the zoom level, such as **100%**, and **Zoom in**.
The zoom level opens a menu:

- **Fit the canvas** zooms so the whole canvas shows in the tab.
- **25%**, **50%**, **100%** and **200%** zoom to that level.
- **Focus an artboard** lists the artboards by their titles: choosing one zooms to it, with a margin around it, and brings it into view.
- **Focus the next artboard** goes to the one after it, and from the last back to the first.

Any other zoom leaves the focused artboard.
Each has a key: see [In a canvas tab](shortcuts.md#in-a-canvas-tab).

To pan, drag the canvas's background with the left or middle button.
Hold Space to drag over an artboard too.

## Helpers

A teammate can start helpers of two kinds, to share its work:

- **An explorer** only reads.
  It runs on Claude Code, Pi and Local models, whose read-only mode TeamRun can rely on.
  Codex runs none, since your own Codex rules could let a command run outside its read-only sandbox.
- **A helper** is a new session of the teammate's provider, or another teammate of the chat, working in the chat's folder.
  It shows in the reply as a **Helper** row, or under that teammate's name.

A reply runs at most 4 at once, and only one helper works in a folder at a time: a second waits its turn.
They show in the **Sub-agents** panel, each with **Stop sub-agent**.
A sub-agent can't start sub-agents of its own: on Claude Code, Codex, Grok, OpenCode and GitHub Copilot, TeamRun turns that off for its turn.
Antigravity, Cursor and an ACP agent you added can't turn it off for one turn, so there TeamRun refuses to start a sub-agent, and says why.

## Instruction files and memory

A teammate reads your instruction files and memory, and the project's, as the provider's own tool does.
TeamRun adds only the teammate's role, except for Antigravity, below.

| Provider | Reads |
|---|---|
| Claude Code | `CLAUDE.md` files, `.claude/rules`, `CLAUDE.local.md`, `AGENTS.md` where there is no `CLAUDE.md`, and the project's memory, which Claude also saves to without asking, unless you turn auto memory off. A project's `CLAUDE.md`, rules and settings load only in a project [you trusted in Claude Code](permissions.md#projects-you-trusted-in-claude-code). |
| Codex | `AGENTS.override.md` or `AGENTS.md` in your Codex folder, then each `AGENTS.md` from the repository's root down. Your hooks and command rules still apply. It reads its memories, and TeamRun's chats don't add to them. |
| GitHub Copilot | `copilot-instructions.md`, `.instructions.md` files, `AGENTS.md`, `CLAUDE.md` and `GEMINI.md`. Copilot Memory doesn't reach a TeamRun chat. |
| Cursor | `.cursor/rules`, `AGENTS.md` and `CLAUDE.md`. Its User Rules are a setting of the Cursor app, so they aren't passed, and it keeps no memories. |
| Grok | Your own Grok home's instruction files, rules and memory, then the project's files. Your permission rules, hooks and MCP servers apply as in your own Grok. |
| Antigravity | `AGENTS.md`, `GEMINI.md` and rules, yours and the project's. TeamRun reads these and passes them in, at most 64K characters a file and 128K in all, and leaves out rules set to `manual`. |
| OpenCode | `AGENTS.md`, or `CLAUDE.md` or `CONTEXT.md` without one, and the files its own settings name. |
| Pi | `AGENTS.override.md`, `AGENTS.md` or `CLAUDE.md`, in its agent folder and in each folder up from the chat's. |
| Muse Code | What Muse Code itself loads; its project skills and rules load only in a folder it trusts. Not checked yet. |

The short hidden prompt that writes a chat's title reads none of these, except that Codex's and Copilot's still read your own top-level instructions file.

## Agents outside TeamRun

An agent you run outside TeamRun can write to your teammates too: see [Outside agents](outside-sessions.md).
