# FAQ

## What is TeamRun?

A desktop app where AI teammates work together in your chats.
Each teammate answers through a provider you already use, such as Claude Code or Codex, in most cases on your own account.
Start with [Getting started](getting-started.md).

## Do I need an AI subscription?

For most providers, yes.
With [local models](providers.md#local-models), or with Claude Code or Codex on a **Server address**, you use a model on your own computer or server instead.
OpenCode's free models need no account either.
[Providers and sign-in](providers.md) says what each provider needs.
TeamRun doesn't include a subscription: plans, usage limits and charges are your provider's.

## Which providers can I use?

Claude Code, Codex, GitHub Copilot, Grok, OpenCode, Cursor, fx, Antigravity, Pi and Muse Code, local models, and agents from the ACP registry or an ACP command of your own.
Not every provider can do everything in TeamRun: see [What each provider can do](provider-features.md).

## Can teammates on different providers work in one chat?

Yes.
Mention each teammate you want with `@`, such as `@Codex` and `@Claude`, and each answers through its own provider.
See [Write to your teammates](messages.md).

## Does TeamRun see my password or tokens?

It stores none of your providers' sign-ins: each provider's own tool keeps its own.
An [API key](settings.md#api-keys) that you save in TeamRun is different: TeamRun keeps it and hands it to the provider's tool.
Pi's sign-in file is the only one TeamRun opens, for [an entry of its own](providers.md#pi) that holds no key.
The secrets you give TeamRun yourself, such as an API key, a shared MCP server's token or a local ACP command's values, and an MCP server's sign-in tokens, are saved encrypted on your computer, and your system's secret store protects the key to them.
See [Providers and sign-in](providers.md).

## What does TeamRun send to Noldova?

Only its update check, which names TeamRun's version, your system and your processor.
A check can also send the word `daily`, which helps us estimate how many copies are in use.
Settings › **Check for updates** chooses when it checks.
See [Privacy and network](privacy.md).

## Where are my chats kept?

On your computer, in TeamRun's data folder.
Your messages go only to the providers your teammates use.
See [Privacy and network](privacy.md#where-its-kept).

## Can a teammate change my files without asking?

That's up to the teammate's permission mode: it asks before a command, a file change or a new site whenever the mode says so.
In an unrestricted mode, such as Codex's Full Access, it does most things without asking.
With **Plan first**, nothing changes until you approve the plan.
See [Permissions and plans](permissions.md).

## Can I undo what a reply did?

Yes: rewind a chat to before a message, and restore the files from the checkpoint taken before the reply.
See [Projects and folders](projects.md#rewind).

## Can I use two accounts of the same provider?

Yes, such as a Personal and a Work Codex, each with its own sign-in.
Cursor and Muse Code on macOS, fx, Antigravity and every added ACP agent take one only.
See [Several accounts of one provider](providers.md#several-accounts-of-one-provider).

## What happens when my usage runs out?

With Claude Code, Codex and Antigravity, a teammate can carry on with another account or model, or hand the work to another teammate.
See [When usage runs out](sustain.md).

## Which systems does TeamRun run on?

Windows and Linux on x64 and ARM64, and macOS on Apple silicon and Intel.
See [Install](install.md).

## How do I report a problem?

In [TeamRun's GitHub issues](https://github.com/noldova-com/teamrun/issues).
See [Troubleshooting](troubleshooting.md#still-stuck) for what to include.
