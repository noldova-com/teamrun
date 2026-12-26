# Terminals

Each chat has terminals of its own, in its folder, where you and your teammates run commands you can watch.
And a teammate's reply can offer its commands with a **Run** button, so you run them with one click.

## Open a chat's terminal

Choose **New chat terminal**, in the terminal's shell menu, or press Ctrl+Alt+\` (Cmd+Alt+\` on macOS).
It opens in the bottom dock, in the folder of the chat on screen.

A chat's terminals show only while that chat is on screen.
Switch to another chat and they hide, while their shells keep running; come back and they're there.
Deleting the chat closes them, and quitting TeamRun stops them, unless **Keep terminals on quit** is on in Settings, on the **Notifications** page.

Move a chat terminal to another dock and it stays there when you switch away and back.
A collapsed dock stays collapsed, and a terminal tab you close stays closed.

On macOS and Linux, the shell menu offers the installed shells TeamRun integrates with, including Bash, Zsh, fish and PowerShell (`pwsh`).
On Windows, Ctrl+V pastes in every shell, including Git Bash and Command Prompt.
As you type, a terminal shows the rest of an earlier command in gray, and offers a list when you press Tab.
**Color typed commands**, off by default, colors the command too; it's in Settings, on the **Terminal** page.
Command Prompt does so with its default prompt; if you set a `PROMPT` of your own, it stays as it is, without suggestions.
Press Esc in the terminal to restore a maximized dock when no full-screen program is running.

**New terminals**, in [Settings](settings.md#terminals), chooses what the terminal panel's **+** opens: a **General** terminal, the default, or one for **This chat**.

## Watch a teammate's commands

A teammate's terminal tools run their commands in the chat's terminals, where you can watch them.
Each shows in the reply as a step, such as "Run in" and the terminal's name, with the command and its output.

## Run a reply's commands

When a reply holds a shell code block, such as `bash`, `sh`, `zsh`, `powershell`, `pwsh` or `cmd`, the block offers **Run** once the reply has finished writing.
Nothing runs until you press it, and your own messages offer no Run.

![A reply's bash block after Run, with the command's output in the terminal under it](/screenshots/terminals-run.png)

The run opens where **Run opens in**, in [Settings](settings.md#terminals), says:

- **Chat**, the default: in a terminal right under the block, in the chat.
  It looks like the code block above it, with the same fill, edge and corners.
  Press Ctrl+\` there to go back to the message box.
- **Terminals panel**: in the chat's terminal tab.

When the chat's terminal is still running a command, the block asks first: **Stop it and run** stops that command and runs this one, and **Run in a new terminal** uses another terminal.

The block runs in an installed shell of its kind: `bash` in Bash, `sh` and `shell` in Bash or Zsh, `zsh` in Zsh, `powershell` and `pwsh` in PowerShell, and `cmd` in Command Prompt (which opens a new terminal on each Run).
With no such shell installed, the run is refused, naming the kinds.
To run a `fish` block, choose fish in the shell menu and paste the commands into that terminal.

An earlier block keeps its run's output after the next run, also after a restart, up to 8,000,000 characters a chat.
That output is yours only: no teammate reads it.

## Links in a terminal

Ctrl+click a link in a terminal (Cmd+click on macOS) to open it.

## Background tasks

A teammate can also run a command unseen, in the background, such as a build or a server.
Its step in the reply names the command by the teammate's description, such as **Started in the background: Build the guide**.
It shows in the **Background tasks** panel, with its output and a Stop, and wakes the chat when it ends.
It's high risk, so it asks you first, except in an unrestricted mode, which asks for nothing, and it's refused in a read-only mode.
More is on [Following and approving the work](approving.md#background-tasks).
