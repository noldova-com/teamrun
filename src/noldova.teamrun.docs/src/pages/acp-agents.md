# ACP agents

Besides the providers TeamRun knows by name, you can add any agent that speaks the Agent Client Protocol (ACP): one from the public ACP Registry, or an ACP command of your own on your computer.
Once added, the agent is a provider like the others: you sign it in, and teammates can answer through it.

## Finding an agent

In the **Providers** tab, choose **Add provider**, then the last card, **ACP agent**.
In the Add provider dialog, it's **ACP agents…**, at the end of the type list.

The **ACP agents** dialog lists the registry's agents for your computer, with **Search agents**, each with its icon, name, version, description, **About** and **Add**.
Under them, **Local ACP commands** lists the commands you added.
**Done** closes it.

![The ACP agents dialog: search, a registry agent with Add, and the Local ACP command button](/screenshots/acp-agents-dialog.png)

TeamRun keeps a copy of the registry's list and fetches it again at most once an hour, so the list shows offline too, and says so when it is old.
The list leaves out the providers TeamRun runs itself, such as Claude Code or Codex.
An agent that runs through `uvx` shows with the reason it can't be added, and its **Add** turned off, for now.

An agent you add becomes the chosen provider type in Add provider once the list closes.

## Adding an agent from the registry

**Add** installs the agent's latest version:

- An agent that comes as a download is fetched over HTTPS and checked against the checksum the registry lists.
  When the registry lists none, the agent installs only from an HTTPS address and its row shows **Not checked**.
- An agent that runs through `npx` installs through your own `npm`, at the exact version the registry names.

A kind of agent that can't install on this computer says why: one that installs through npm says when npm isn't on your PATH, so you can install Node.js first, and one that comes as an archive says when your computer has no program to unpack it.
**Update** installs the registry's newer version, as for the other providers; the version it replaces stays until the next install, for a chat that may still run on it.

## Adding your own local command

1. In the ACP agents dialog, choose **Local ACP command**.
2. Fill in its **Name**, and the **Command** that starts the agent.
3. Add its **Arguments**, one on each line.
   They're saved as plain text, so put a secret in a variable instead.
4. For each variable it needs, choose **Add variable**, and fill in its **Variable name** and **Value**.
5. Choose **Add command**.

The values of its variables, such as a key the command needs, are saved encrypted on your computer, protected by your system's secret store, and given only to that command.
If a saved value is gone or can't be read, the agent doesn't start, and says why.
On Windows, a command named without its folder is found only on your PATH.

## Signing in

An agent signs in the way it names:

- **Its own sign-in:** TeamRun asks the agent to sign in.
- **A terminal sign-in:** **Sign in** runs the agent's sign-in command in a terminal.
  A local command offers it only when it has no arguments, and signs in with its own command alone, without its saved values.
- **No sign-in:** an agent that names no sign-in needs none, and shows signed in once its session opens.

Each agent runs in your home folder with the one sign-in it keeps there, so TeamRun takes one provider of each agent.
Its **Sign out** also signs out your own copy of the agent, as its confirmation says.

## Removing an agent

You can't remove an agent while a provider still uses it, or while it is installing.
Removing an agent removes its files and, for a local command, its saved values.

## What an ACP agent can do

An added agent can do what its own ACP connection offers.
Settings' page **What each provider can do** shows the answers for each agent you added; the full table is on [What each provider can do](provider-features.md).

It can:

- run and stop a turn, resume a chat, and take images and files in a message;
- offer the models, efforts and modes the agent lists, including a mode that asks for nothing;
- ask your approval through permission cards, and ask you questions;
- show a plan checklist, generated images, and the tokens and cost of a reply where the agent reports them;
- use TeamRun's tools; TeamRun's read-only tools run without asking only for an agent that names them when it asks, as Gemini CLI, Claude's own ACP adapter and Qwen Code do, and ask on the others;
- run a command in TeamRun's terminal during a reply once you approve it, and follow and stop it in the background: a permission card you approved for that command in that folder covers one run, a command that sets its own environment variables or any other command gets its own card, which shows those variables, and a read-only chat runs none;
- run the `/` commands it lists, and sign in and out from TeamRun.

It can't:

- choose a speed or a context size, show plan-limit meters, show rows for its own sub-agents, or show the signed-in account: the agent connection names none of them;
- rewind within its session: the agent connection can only copy a whole session;
- offer a plan mode or a read-only mode: the agent connection gives no mode a meaning TeamRun can rely on;
- take a message into a running turn;
- have the model write the chat's title;
- sign in to several accounts;
- list its own MCP servers, or switch them on or off: the agent connection has no way to ask for that.

Not built yet: shared MCP servers and TeamRun's explorer sub-agent.

**Compact the context** and `/compact` work only for an agent that lists `/compact` and then reports that it compacted.
An agent that doesn't list `/compact` isn't sent it: the reply says so and names the commands the agent lists.
One that lists it but reports no compaction ends the reply with a note that its context may not be compacted.
A chat with no session yet has nothing to compact, and says so.

## Good to know

- An agent needs to take MCP servers over HTTP, as that's how it gets TeamRun's tools; with a version that doesn't, every reply fails and says so.
- An agent built on Gemini CLI connects no MCP server in a folder it doesn't trust.
  TeamRun says so once in the chat: run `gemini` in that folder and choose to trust it.
