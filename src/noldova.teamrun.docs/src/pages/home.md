# TeamRun

TeamRun is a desktop app for working with AI agents as a team.
You bring the AI subscriptions you already have or models of your own, give each agent a name and a role, and they answer as your teammates: in one chat, in a whole team, or across your organization.
You see every step they take, and you decide what they may do without asking you first.

TeamRun runs on macOS, Windows and Linux, and is open source under the MIT licence.

![The TeamRun window: a chat in which Builder and Reviewer each answer one message, with the Explorer on the left](/screenshots/home-window.png)

## New here?

Your first hour, in four steps:

1. [Install TeamRun](install.md) for your system.
2. [Add a provider and sign in](getting-started.md#1-add-a-provider), with an AI subscription you already have, or [local models](providers.md#local-models).
3. [Make your first teammate](getting-started.md#3-make-your-first-teammate) and [start a chat](getting-started.md#4-start-a-chat).
4. [Approve its first step](getting-started.md#6-approve-its-first-step).

[Getting started](getting-started.md) walks you through all of it.

## What you can do

- **Chat with agents from many providers in one window.**
  Claude Code, Codex, GitHub Copilot, Grok, OpenCode, Cursor, Antigravity, Pi, fx and Muse Code, agents from the ACP Registry, and local models.
  Most run through their provider's own tool, on your own account.
  [Providers and sign-in](providers.md)
- **Give them names and roles.**
  A teammate is an agent with a name, a role, a model and its settings, which you call with `@` in any chat.
  [Teammates](teammates.md) · [Write to your teammates](messages.md)
- **Organize them into teams.**
  Put teammates into teams with leaders, see the whole organization as a tree, and send one message to a whole team.
  [Organization](organization.md)
- **Follow the work and approve each risky step.**
  A command, a file change or a new site waits for your answer whenever the teammate's permission mode says so; with Plan first, nothing changes until you approve the plan.
  [Following and approving the work](approving.md)
- **Let work start by itself.**
  A teammate can start at a time you set, or when something happens on GitHub.
  [Automations](automations.md)
- **Work in your own folders.**
  Each chat works in a project's folder, a folder you attach, or a folder of its own, and every reply can be rewound with its files.
  [Projects and folders](projects.md)
- **Use the tools beside the chat.**
  Terminals, Git and GitHub, a browser your teammates drive, pages they show you, computer use, shared MCP servers, and agents outside TeamRun.
  [Tools teammates use](tools.md)
- **Keep working when usage runs out.**
  A teammate can carry on with another account, model or teammate when it reaches its usage limit.
  [When usage runs out](sustain.md)

## Find it fast

| I want to… | Go to |
|---|---|
| Add Claude Code, Codex or another provider | [Providers and sign-in](providers.md) |
| See what a provider can and can't do in TeamRun | [What each provider can do](provider-features.md) |
| Choose a teammate's model, effort or permission mode | [Write to your teammates](messages.md#choose-the-model-effort-and-speed), [Permissions and plans](permissions.md) |
| Send a message while a reply runs | [Write to your teammates](messages.md#write-while-a-reply-runs) |
| Approve a plan before anything changes | [Following and approving the work](approving.md#plans-and-plan-first) |
| Have a teammate start work at a set time | [Automations](automations.md) |
| Undo a reply and its file changes | [Projects and folders](projects.md#rewind) |
| Send one message to a whole team | [Message your team](organization-messages.md) |
| Run a reply's command in a terminal | [Terminals](terminals.md#run-a-replys-commands) |
| Share an MCP server with my teammates | [MCP servers](mcp-servers.md) |
| Let a teammate use my screen and apps | [Computer use](computer-use.md) |
| Let an agent outside TeamRun write to my teammates | [Outside agents](outside-sessions.md) |
| Use TeamRun from a terminal | [Command line](command-line.md) |
| Change a setting | [Settings](settings.md) |
| Know what TeamRun sends and where | [Privacy and network](privacy.md) |
| Fix an error | [Troubleshooting](troubleshooting.md) |
| See what's new | [Changelog](changelog.md) |

## What you need

- A Mac (Apple silicon or Intel), or a Windows or Linux computer (x64 or ARM64); see [Install](install.md).
- For most providers, an account, such as a Claude, ChatGPT or GitHub Copilot plan.
  Without one, you can use [models of your own](providers.md#local-models): a model server, such as Ollama, or a GGUF file with llama-server installed.
  TeamRun doesn't include an AI subscription: plans, usage limits and charges are your provider's.

## For developers

Building TeamRun from source, its checks and its tests are in the README at [github.com/noldova-com/teamrun](https://github.com/noldova-com/teamrun).
