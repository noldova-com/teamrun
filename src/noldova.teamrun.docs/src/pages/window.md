# Find your way around

This page shows the parts of TeamRun's window, and where to find each thing.

![The whole window at its default size: the Explorer on the left, a chat in the middle, Background tasks, Pages and Plans on the right, and Activity and Changes at the bottom](/screenshots/window-tour.png)

## The parts of the window

| Part | Where | What's in it |
|---|---|---|
| **Explorer** | Left | **New chat**, **Open folder** and **Open browser**, then your **Pinned** chats, your **Organizations**, your **Projects** and your **Chats** without a project. |
| **The chat** | Middle | The chat's history, the members bar and the message box. Teammates, Providers, an organization and other pages open here as tabs too. |
| **Right dock** | Right | **Background tasks**, **Pages** and **Git** on top; **Plans** and **Sub-agents** below. |
| **Bottom dock** | Bottom | **Activity** and **Changes**, and your terminals once you open one. |
| **Status bar** | Bottom edge | The plan usage of the provider answering in this chat, such as `5h 42% · Week 10%`. Choose it to open Providers. |

At the default window size, 1280 × 800, the right dock shows **Background tasks** and **Pages**, and **Git** waits behind **Show all tabs**.
**Reset the layout**, in the base app, puts every tab back where it started.

## The Explorer

### Chats and projects

- **Pinned:** chats you pinned, first.
- **Organizations:** each organization, with its units and teammates.
  See [Organization](organization.md).
- **Projects:** each folder you opened, with its chats.
  A project shows 10 chats, then **Show more** with how many are left.
- **Chats:** chats without a project, newest first.

A chat row shows a mark while something happens in it:

- a spinner: **Working**;
- a hand: **Waiting for permission**;
- a question mark: **Waiting for your answer**.

Click a chat to preview it in a tab; double-click to keep its tab open.
Drag chats, projects and pins into the order you like.
TeamRun keeps the order, the pins and folded groups across a restart.

### A chat's menu

Open a chat's **More** (⋯) menu, or right-click it:

- **Pin** or **Unpin**
- **Rename** (or press F2)
- **Move to project…** or **Move to another project…**
- **Attach a folder…**, **Replace the folder…** and **Detach the folder**, for a chat without a project
- **Delete**

A project's menu has **New chat** and **Forget project**.
What each does is on [Chats](chats.md) and [Projects and folders](projects.md).

## The menus

### Chat

| Item | Key on Windows and Linux | Key on macOS |
|---|---|---|
| **New chat** | Ctrl+N | Cmd+N |
| **Open folder** | Ctrl+O | Cmd+O |
| **Search chats** | | |
| **Previous recent chat** | Alt+↑ | Option+↑ |
| **Next recent chat** | Alt+↓ | Option+↓ |
| **Go to the message box** | Ctrl+L | Cmd+L |
| **Stop the running reply** | Ctrl+. | Cmd+. |

Previous and next recent chat move through your five most recent chats, and stop at the newest and the oldest.

### View

- **Show organization:** opens your first organization.
  See [Organization](organization.md).
- **Manage teammates:** opens [Teammates](teammates.md).
- **Manage providers:** opens [Providers](providers.md).
- **Manage MCP servers:** opens [MCP servers](mcp-servers.md).
- **Manage computer use:** opens the access you gave to the screen and apps.
  See [Computer use](computer-use.md).

### Commands without a menu

The base app's command search finds every command, including some with no menu item:

- **Open the chat's Browser page**, also the Browser button in the top bar;
- **Move row up** and **Move row down** in the Explorer, Ctrl+Shift+↑ and ↓ (Cmd+Shift on macOS);
- **Choose default teammate**;
- **Show data folder**;
- **Connect outside agents**;
- **Show organization chat** and **Hide organization chat**, in an open organization;
- **Load TeamRun's data again**.

All the keys are on [Keyboard shortcuts](shortcuts.md).

## Settings

TeamRun's own settings are on the **TeamRun** page of Settings: see [Settings](settings.md).
Settings of the app around TeamRun, such as **Check for updates** and the time format, are on its other pages.

## On a small screen

On a short window, such as 905 × 616 pixels, the members bar and the message box give way so the chat history keeps most of the room: the message box starts one line high and grows to four.
As the chat gets narrower, the composer's bar folds step by step, down to who answers, and the permission button moves into the picker's menu.
