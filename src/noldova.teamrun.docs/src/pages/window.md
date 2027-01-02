# Find your way around

This page shows the parts of TeamRun's window, and where to find each thing.

![The whole window at its default size: the Explorer with Git beside it on the left, a new chat in the middle, Background tasks and Pages above Plans and Sub-agents on the right, and Activity and Edited files as icons on the collapsed bottom dock](/screenshots/window-tour.png)

## The parts of the window

| Part | Where | What's in it |
|---|---|---|
| **Explorer** | Left | [**Today**](today.md), **New chat**, **Open folder** and, when the Browser module is active, **Open browser**, then your **Pinned** chats, your **Organizations**, your **Projects** and your **Chats** without a project. **Git** is the tab beside it. |
| **The chat** | Middle | The members bar, the chat's history and the message box. Teammates, Providers, an organization and other pages open here as tabs too. |
| **Right dock** | Right | **Background tasks**, **Pages** and **Work** on top; **Plans** and **Sub-agents** below. |
| **Bottom dock** | Bottom | **Activity** and **Edited files**, and your terminals once you open one. It starts collapsed to their icons; choose one to open the dock. |
| **Status bar** | Bottom edge | The plan usage of the account answering in this chat, such as `5h 42% · Week 10%`, with the account's name before it, such as `Work · 5h 42% · Week 10%`, when you have more than one of that provider. It follows the teammate when [Sustain](sustain.md) moves it to another account, and its tooltip lists each account the teammate may use, a line each. Choose it to open Providers. The folder's Git branch and the notifications are there too. |

A layout you changed stays as you left it.
The **View** menu lists every dock, and its **Panels** menu every panel, with a check on each open one.
On Windows and Linux, the **Layout** button in the top bar lists them too.
**Reset the layout**, in the same menus, puts every tab back where it started.

To keep a dock out of the way, right-click one of its tabs and choose **Auto-hide**.
The dock then stays closed to a strip of icons, and opens over the chats when you choose one; it closes again when you press outside it or press Escape.

## The Explorer

**Today**, the first row, opens the page with [what needs you](today.md) across all chats, and its number counts it.
The buttons under it include **New chat** and **Open folder**.
**Open browser** appears when the Browser module is active.
The space above each section heading matches the gap between chat rows.

### Chats and projects

- **Pinned:** chats you pinned, first.
- **Organizations:** each organization, with its units and teammates.
  See [Organization](organization.md).
- **Projects:** each folder you opened, with its chats.
  A project shows 10 chats, then **Show more** with how many are left.
- **Chats:** chats without a project, newest first.

A chat row shows a mark while something happens in it:

- a pulsing green dot: **Working**;
- a hand: **Waiting for permission**;
- a question mark: **Waiting for your answer**;
- a blue dot: **For you, no rush**, something a teammate [flagged for you](messages.md#flags-for-you).

A chat's tab shows a dot before its title too: a pulsing green one while a teammate works in the chat, a still amber one while a reply waits for your approval, and a blue one while a teammate has something for you that can wait, which fades in and out while a reply runs.

![Three chats' tabs: Photo import with a green dot, Offline maps with an amber one and Release notes with a blue one](/screenshots/window-tabs.png)

The same dot shows on a reply's **Working for** line, a running sub-agent in the **Sub-agents** panel and an Organization card's running line, amber on the reply's line and the card while it waits for you.

Click a chat or a teammate to preview its chat in a tab, whose title is in italics; the next one you click takes that tab over.
Double-click to keep the tab open.
With the keyboard, Enter previews the row's chat, and Ctrl+Enter, or Cmd+Enter on macOS, keeps its tab open.
With **Preview tabs** off under **Settings › Appearance**, one click opens a tab that stays open.
Drag chats, projects and pins into the order you like.
TeamRun keeps the order, the pins and folded groups across a restart.

### A chat's menu

Open a chat's **More** (⋯) menu, or right-click it:

- **Pin** or **Unpin**
- **Rename** (or press F2)
- **Move to project…** or **Move to another project…**
- **Move to a folder…**, at the end of **Move to project…**'s list, opens a folder you choose as a project and moves the chat into it
- **Attach a folder…**, **Replace the folder…** and **Detach the folder**, for a chat without a project
- **Add an extra folder…**, to let the chat's teammates work in another folder too
- **Move to provider**, to send its teammates on to another provider of their [Sustain lists](sustain.md#moving-a-teammate-yourself)
- **Delete**

A project's menu has **New chat** and **Forget project**.
What each does is on [Chats](chats.md) and [Projects and folders](projects.md).

## The menus

### File

On Windows and Linux, the last row closes TeamRun as a whole: **Exit** on Windows, and **Quit** on Linux, with Ctrl+Q.
On macOS it's **TeamRun › Quit TeamRun**, with Cmd+Q.
While work still runs or a text isn't saved, TeamRun asks first.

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

- **Manage teammates:** opens [Teammates](teammates.md).
- **Manage automations:** opens [Automations](automations.md).
- **Manage providers:** opens [Providers](providers.md).
- **Manage MCP servers:** opens [MCP servers](mcp-servers.md).
- **Manage computer use:** opens the access you gave to the screen and apps.
  See [Computer use](computer-use.md).

### Help

- **TeamRun documentation:** opens this documentation in your browser.
  On Windows and Linux it's second, below **Check for updates**.
  On macOS it's first, since **Check for updates** is in the TeamRun menu.
- **About TeamRun:** on Windows and Linux, Help's last row opens **Settings › About**, which shows TeamRun's version and links to its website and its releases.
  On macOS, **About TeamRun** is in the TeamRun menu.

### Commands without a menu

The command search, Ctrl+Shift+P (Cmd+Shift+P on macOS), finds every command you can use now, including some with no menu item:

- **Open the chat's Browser page**, also the Browser button in the top bar;
- **Move row up** and **Move row down** in the Explorer, Ctrl+Shift+↑ and ↓ (Cmd+Shift on macOS);
- **Show data folder**;
- **Connect outside agents**;
- **Show organization chat** and **Hide organization chat**, in an open organization;
- **Load TeamRun's data again**, only after some of it couldn't be loaded.

The keys are on [Keyboard shortcuts](shortcuts.md).

## Settings

TeamRun's own settings are on the **TeamRun** page of Settings: see [Settings](settings.md).
Settings of the app around TeamRun, such as **Check for updates** and the time format, are on its other pages.

## On a small screen

On a short window, such as 905 × 500 pixels, the members bar and the message box give way so the chat history keeps most of the room: the message box starts one line high and grows to four.
As the chat gets narrower, the composer's bar folds step by step, down to who answers, and the permission button moves into the picker's menu.
