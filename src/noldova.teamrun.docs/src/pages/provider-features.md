# What each provider can do

Each provider runs through its own tool, and not every tool offers TeamRun the same features.
This page shows which features each provider has in TeamRun, and why some can't.

Settings' page **What each provider can do** shows the same answers for one provider at a time, with the reason beside each one, and covers each ACP agent you added.
Local models have their own answers there; what they do is on [Providers and sign-in](providers.md#what-a-local-models-teammate-does).
Where a provider can't do something, TeamRun keeps the control in place but turned off, with the reason as its note or tooltip.

Each answer is one of four:

- **Works:** TeamRun offers it for that provider.
- **Can't:** the provider's tool doesn't offer it to TeamRun.
- **Not built yet:** the provider could, but TeamRun doesn't support it for that provider yet.
- **Not checked yet:** TeamRun offers it, but no one has seen it work or fail with that provider yet.

Where an answer differs on one platform, the cell adds that platform's answer, such as "Works; macOS: Can't", and Settings shows it as a line of its own with the reason.

The **Added ACP agent** column is any agent you add from the ACP Registry or as your own command; see [ACP agents](acp-agents.md).
For OpenCode, fx and Pi, **Install** works by running the tool's own installer in a terminal.
You update the tool yourself, unless npm installed your OpenCode or Pi, as [Providers and sign-in](providers.md) says for each.

## At a glance

- **Codex and Claude Code:** rewind, compaction, plan and read-only modes, plan usage meters, and carrying on with another account when usage runs out.
  Both take a message into a running reply; Claude Code does while it uses a tool.
- **Grok:** rewind, compaction, plan and read-only modes, plan usage meters, and messages into a running reply.
- **GitHub Copilot:** compaction, plan and read-only modes and plan usage meters; no rewind within its session, and it doesn't ask you questions.
- **Pi:** rewind, compaction, a read-only mode and messages into a running reply; no plan mode.
- **OpenCode and Cursor:** plan and read-only modes; no rewind within their sessions, and no plan usage meters.
- **fx:** no plan mode and no read-only mode.
- **Antigravity:** a plan mode, but no read-only mode, and no rewind within its session yet.
- **Muse Code:** most of it isn't checked yet.

The tables below have every ability: read down your provider's column.

## Features

| Ability | Codex | Claude Code | Grok | GitHub Copilot | OpenCode | Cursor | fx | Antigravity | Pi | Muse Code | Added ACP agent |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Run and stop a turn | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Resume a chat | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Rewind within the provider's session | Works | Works | Works | Can't | Can't | Can't | Can't | Not built yet | Works | Can't | Can't |
| Compact the context | Works | Works | Works | Works | Works | Can't | Works | Works | Works | Not checked yet | Works |
| Compacts on its own | Works | Works | Works | Works | Works | Not checked yet | Works | Works | Works | Not checked yet | Not checked yet |
| Images in a message | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Files in a message | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Extra folders beside the main folder | Works | Works | Can't | Works | Can't | Not checked yet | Not checked yet | Works | Works | Can't | Not checked yet |
| Steer a message into a running turn | Works | Works | Works | Can't | Can't | Can't | Not checked yet | Can't | Works | Can't | Can't |
| Chat title written by the model | Works | Works | Works | Works | Can't | Works | Works | Works | Works | Can't | Can't |
| Choose a model | Works | Works | Works | Works | Works | Works | Works | Works | Works | Works | Works |
| Choose an effort | Works | Works | Works | Works | Works | Can't | Works | Works | Works | Works | Works |
| Choose a fast speed | Works | Works | Works | Works | Not built yet | Can't | Works | Can't | Can't | Can't | Can't |
| Choose a context size | Works | Works | Can't | Not built yet | Not built yet | Can't | Can't | Can't | Can't | Can't | Can't |
| Plan mode | Works | Works | Works | Works | Works | Works | Can't | Works | Can't | Can't | Can't |
| Read-only mode | Works | Works | Works | Works | Works | Works | Can't | Can't | Works | Can't | Can't |
| Unrestricted mode | Works | Works | Works | Works | Works | Works | Works | Works | Works | Works | Works |
| Permission cards | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| TeamRun's approved tools run without asking | Works | Works | Works | Works | Works | Works | Can't | Works | Works | Not checked yet | Works |
| The provider asks the person questions | Works | Works | Works | Can't | Can't | Can't | Can't | Works | Works | Not checked yet | Works |
| Plan checklist in the reply | Works | Works | Works | Works | Can't | Works | Can't | Can't | Can't | Not checked yet | Works |
| Tokens and cost of a reply | Works | Works | Works | Works | Works | Can't | Works | Not built yet | Works | Can't | Works |
| Plan-limit meters | Works | Works | Works | Works | Can't | Can't | Can't | Works | Can't | Can't | Can't |
| Rows for the provider's own sub-agents | Works | Works | Works | Works | Can't | Not built yet | Can't | Works | Can't | Can't | Can't |
| A background sub-agent outlives its turn | Works | Works | Works | Can't | Can't | Not built yet | Can't | Can't | Can't | Can't | Can't |
| Stop one sub-agent | Can't | Works | Works | Can't | Can't | Can't | Can't | Can't | Can't | Can't | Can't |
| Follow and stop background tasks | Works | Works | Works | Can't | Can't | Can't | Can't | Can't | Can't | Can't | Works |
| Move a running command to the background | Works | Works | Works | Can't | Can't | Can't | Can't | Can't | Can't | Can't | Can't |
| TeamRun's explorer sub-agent | Can't | Works | Not built yet | Not built yet | Not built yet | Not built yet | Not built yet | Can't | Works | Can't | Not built yet |
| Generated images in the reply | Works | Can't | Works | Can't | Not checked yet | Works | Can't | Works | Can't | Not checked yet | Works |
| TeamRun's tools in a turn | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Shared MCP servers, stdio | Works | Works | Works | Can't | Works | Works | Not built yet | Can't | Works | Not checked yet | Not built yet |
| Shared MCP servers, HTTP | Works | Works | Works | Works | Works | Works | Not built yet | Can't | Works | Not checked yet | Not built yet |
| Switch the person's own servers on | Works | Works | Can't | Works | Works | Can't | Works | Not built yet | Can't | Not built yet | Can't |
| List the person's own servers | Works | Works | Works | Works | Can't | Works | Works | Can't | Works | Works | Can't |
| Sign in from TeamRun | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Sign out from TeamRun | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Several accounts | Works | Works | Works | Works | Works | Works; macOS: Can't | Not built yet | Can't | Works | Not checked yet; macOS: Can't | Can't |
| Show the signed-in account | Works | Works | Works | Works | Not built yet | Works | Can't | Can't | Can't | Can't | Can't |
| Install and update from TeamRun | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |

## / commands

Commands you type in the composer starting with `/`.
**/compact** and **/logout** follow "Compact the context" and "Sign out from TeamRun" above.
TeamRun compacts a Local models session itself, and passes **/compact** on to the other providers that can compact.

| Command | Codex | Claude Code | Grok | GitHub Copilot | OpenCode | Cursor | fx | Antigravity | Pi | Muse Code | Added ACP agent |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| /compact | Works | Works | Works | Works | Works | Can't | Works | Works | Works | Not checked yet | Works |
| Commands the provider lists | Can't | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |
| Other built-in commands | Works | Works | Works | Works | Works | Not checked yet | Can't | Works | Can't | Not checked yet | Works |
| Custom commands, prompts and skills | Can't | Works | Works | Not checked yet | Works | Not checked yet | Can't | Can't | Works | Not checked yet | Works |
| /logout | Works | Works | Works | Works | Works | Works | Works | Works | Works | Not checked yet | Works |

## Why some features are missing

**Claude Code**

- It takes a message into a running turn only while it uses a tool, and only from Claude Code 2.1.286 on; while it writes or asks you, the message waits.

**Codex**

- It can't stop one sub-agent: nothing ends what a sub-agent runs in Codex's sandbox.
- It can't run TeamRun's explorer sub-agent: by Codex's documents, a command a rule allows runs outside its sandbox.
- It runs neither commands it lists for the chat nor your custom prompts: Codex's `/` commands belong to its own terminal app.
  TeamRun runs four of them itself: `/review`, `/fork`, `/rename` and `/archive`.

**GitHub Copilot**

- No rewind, and no stopping one sub-agent or a background task: Copilot's connection with TeamRun doesn't offer them.
- No questions to you and no generated images: Copilot gives its model no tool for them.
- A background sub-agent doesn't outlive its turn: Copilot holds the turn open until each sub-agent ends.
- Shared MCP servers that run on your computer: Copilot refuses each one.
- Context size: Copilot offers a longer context only for some models, for the whole program, and TeamRun hasn't been able to check one yet.

**OpenCode**

- No rewind within its session: its connection can only copy the whole session.
- No questions to you, no plan checklist and no rows for its sub-agents: its connection with TeamRun doesn't pass them on.
- Speed and context size: OpenCode keeps both inside each model, and TeamRun doesn't support them for it yet.
- No extra folders: OpenCode offers no option for them, and asks before each use of a folder outside the working folder.

**Cursor**

- Each Cursor model comes with one fixed effort, speed and context size, and Cursor refuses any other, so you choose only the model.
- It can't compact its context, rewind, or report plan usage or plan limits: TeamRun has no way to ask it for them.
- Questions: when Cursor sends one that TeamRun can read, its choices show on a card.
- It always starts the MCP servers in your own Cursor settings, so TeamRun can't switch them.
- One account on macOS: it keeps its sign-in in the Mac's keychain, which every Cursor profile shares, so TeamRun takes one Cursor provider per Mac.
- Extra folders aren't checked yet: Cursor starts with `--add-dir`, but no turn has shown the folder reaching it, so TeamRun gives it none yet.

**fx**

- No rewind, no plan-limit meters, no rows for its sub-agents and no stopping a background task: fx's connection offers none of them.
- fx decides when it compacts on its own; `/compact` asks it to compact at once, when fx lists that command.
- No read-only mode: every fx mode keeps every tool.
- It can't ask you questions: fx runs a TeamRun turn as not interactive.
- No plan checklist and no generated images: fx sends only text and tool calls.
- One account per computer so far, and no account shown: TeamRun runs fx with its one folder in your home folder, and fx doesn't name the account.
- TeamRun's approved tools still ask: fx names a tool in a way another server's tool could also take.
- Extra folders aren't checked yet: TeamRun gives them only to an agent that says it takes them, and fx hasn't said so.

**Antigravity**

- No rewind yet: the Antigravity CLI can copy a session, but TeamRun doesn't use that yet.
- Antigravity decides when it compacts on its own; `/compact` asks it to compact at once, when it lists that command.
- No plan checklist: it writes its plan's steps as plain text.
- Extra folders don't fence it in: TeamRun passes them, but its tools can read and write outside them without asking, so removing a folder from a chat doesn't reliably take access away.
- No shared MCP servers: Antigravity keeps their values in its own session store.
- The plan, but no account shown: the CLI keeps its sign-in in your computer's keychain, which TeamRun never reads, and doesn't name the account.
- Two sets of plan limits, one for its Gemini models and one for its Claude and GPT models.
- One account per computer: the CLI keeps one sign-in in your computer's keychain, shared by every Antigravity profile and your own `agy`, so TeamRun takes one Antigravity provider per computer.

**Pi**

- No plan mode and no rows for its sub-agents: Pi leaves them out by design.
- No speed and no context size choice: Pi names no speed, and each model's context is fixed.
- No plan checklist and no generated images: Pi's replies carry only text, thinking and tool calls.
- No account shown: Pi names only the provider and the kind of sign-in.
- Pi has no permission system, so its modes, **Ask first**, **Read only** and **Allow all**, are TeamRun's own.

**Grok**

- No context size choice, and TeamRun can't switch your own MCP servers on for it.
- No extra folders: Grok takes them only in its sandbox settings, not for one chat.
- Saving a generated image fails on Windows.

**Muse Code**

- Most answers are **Not checked yet**: TeamRun reaches Muse Code, but hasn't seen it answer a turn yet.
- No plan or read-only mode: Muse Code's own guide lists them as missing.
- No sub-agents and no background tasks: it offers neither.
- One account on macOS: it keeps its sign-in in the Mac's keychain, which every Muse Code profile shares, so TeamRun takes one Muse Code provider per Mac.
- No extra folders: its sandbox writes only in the working folder and its temporary folder.

**Added ACP agents**

- No speed, context size, plan-limit meters, sub-agent rows or account: the agent connection names none of them.
- No rewind: the agent connection can only copy a whole session.
- No plan or read-only mode: the agent connection gives no mode a meaning TeamRun can rely on.
- One account each: an agent runs with the one sign-in it keeps in your home folder.
- **Compact the context** works only for an agent that lists `/compact` and reports that it compacted.
- Extra folders aren't checked yet: TeamRun gives them only to an agent that says it takes them, and none has said so yet.

GitHub Copilot, OpenCode, Cursor, Antigravity, Muse Code and added ACP agents can't take a message into a running turn: their connection has no way to add a message to a turn that is already running.
