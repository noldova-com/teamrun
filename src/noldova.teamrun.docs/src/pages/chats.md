# Chats

A chat is where you and your teammates work on something together: you write, they answer, and you see every step they take.
Every chat works in a folder, and you can have as many chats as you like, in as many projects.

This page covers starting, finding and tidying your chats.
What to write in them is on [Write to your teammates](messages.md).

## Start a chat

Do one of these:

- Choose **New chat** at the top of the Explorer, or press Ctrl+N (Cmd+N on macOS).
- Choose **New chat** in a project's menu, to start one in that project.
- In [Teammates](teammates.md), choose **New chat** on a teammate's row, to start one with that teammate.

A new chat starts in the selected project.
With no project open, it starts as a chat without a project, which works in an empty folder of its own: you can start without choosing a folder.
If an empty chat that you never used is already there, New chat takes you to it rather than making another.

A new chat starts with the teammate you used last.
To let another one answer, mention it or choose it in the [picker beside the message box](messages.md#who-answers).
With no teammates yet, the chat first shows **Your first teammate**, as in [Getting started](getting-started.md#3-make-your-first-teammate).

## Find a chat

- **In the Explorer:** chats are grouped under **Pinned**, **Organizations**, **Projects** and **Chats** (those without a project).
  A project shows 10 chats, then **Show more**.
- **Your recent chats:** Alt+↑ and Alt+↓ (Option on macOS) move through the five chats you used last, stopping at the newest and the oldest.
- **Search:** choose **Search chats** in the Chat menu.

### Search

Search looks in two places:

- **Chats:** chats whose title holds what you type.
  Before you type, it shows your **Recent chats**, the 20 updated last.
- **Messages:** the text of messages, not teammates' reasoning or steps.
  Each result shows a snippet, who wrote it, its chat and how long ago; opening it opens the chat at that message.

In both searches, put a space on both sides of a word to find it as a whole word: a space before or after it matches a space, a line break or the start or end of the text.
A space on one side only checks that side.
For example, `" AI "` finds “AI tools” and “Ask AI” and skips “main” and “AI!”.
Spaces inside the phrase match exactly.

A search takes up to 256 characters.
When you paste more, it says so and looks for nothing; your text stays in the field, and the search goes on once you shorten it.

![The search open with a long paste in its field, and below it: Search takes up to 256 characters](/screenshots/chats-search-too-long.png)

A search of one or two characters looks only through the latest 2,000 messages, and counts stop at 1,000.

![The search open on Messages, with three results showing their snippet, who wrote it and their chat](/screenshots/chats-search.png)

## Open a chat

Click a chat to preview it in a tab; double-click it to [keep its tab open](window.md#chats-and-projects).
The tab's breadcrumb shows where the chat lives: its project, or **Chats**, with the name of a folder you attached.
A chat opens where you left it.

## Tidy your chats

Open a chat's **More** (⋯) menu in the Explorer, or right-click it.

| To… | Choose |
|---|---|
| Keep it at the top | **Pin**, and **Unpin** later. Pinned chats show first, under **Pinned**. |
| Rename it | **Rename**, or press F2 on its row. Type a **Title** and **Save**. |
| Move it to a project | **Move to project…** (or **Move to another project…**), then the project, or **Move to a folder…** to open a folder as a project and move it there. |
| Work in a folder of yours, in place | **Attach a folder…**, for a chat without a project. See [Projects and folders](projects.md). |
| Send its teammates on to another provider | **Move to provider**, for teammates with a Sustain list. See [Moving a teammate yourself](sustain.md#moving-a-teammate-yourself). |
| Put it away without deleting it | **Archive**. See [Archiving a chat](#archiving-a-chat). |
| Delete it | **Delete**, then confirm. |

You can also drag chats into the order you want, or into another project, and use Ctrl+Shift+↑ and ↓ (Cmd+Shift on macOS) to move the selected row.
The order and the pins stay across a restart.

### Archiving a chat

Archive a chat you are done with: it leaves the Explorer, and its messages and files stay as they are.
A notification at the bottom right offers **Undo** for a few seconds.

Once a chat is archived, **Archived chats** stands at the end of the Explorer with their number.
It lists them, the one archived last first; open one to read it.
**Unarchive** and **Delete** show at the end of a row when you point at it or reach it with the keyboard.

![The list of archived chats, with each chat's project and when it was archived](/screenshots/chats-archived.png)

- **Take a chat back:** choose **Unarchive** in the list or above the chat's message box, or send a message in it.
  What needs you also brings it back, and what only ends in it doesn't.
  So it comes back when a teammate asks you something or [flags something for you](messages.md#flags-for-you) in it, when its reminder is due, or when a message comes from another chat or the command line.
- **While something still runs in it:** TeamRun says what, such as a reply or a reminder, and asks before it archives the chat.
  With **Archive anyway** the work goes on.
  When a reply or a background task ends in an archived chat, or an answer it waited for comes from another chat, it stays archived: the chat and **Archived chats** show in brighter, heavier text until you open it.
- **Search** still finds an archived chat and its messages, marked **Archived**.
- The chat of a teammate in an organization can't be archived while the teammate is in it.
  Once the teammate is out, it can, and adding the teammate again takes the chat back.

### Deleting a chat

Deleting removes the chat and its messages; it can't be undone.
When you delete a chat or an organization, choose **Forget project**, or rewind a chat, TeamRun removes the discarded content from its database, change log and search index.
It frees the disk space in the background.

- A chat without a project whose own folder holds files says how many files go with it, and offers **Move to a folder…** to keep them.
- A chat with an attached folder leaves that folder and its files as they are.
- Deleting also closes the chat's terminals and takes back any computer-use access you gave it.
- A link, a notification or a tab that still names the chat opens only the line **This chat was deleted.**

## Chat titles

A new chat is named after its first message at once, and a model then gives it a better title in the background.
The model writes the title in the first message's language, without a label such as “Chat title”.
A title you choose yourself is never replaced.

**Title model**, in [Settings](settings.md#chats), chooses which model writes titles; **Same as the chat** uses the model that answered.
Each title is one more short request to that provider, counted against its plan.
Some providers can't write titles, so they aren't offered there; see [What each provider can do](provider-features.md).

## What a chat shows

From top to bottom:

- **The members bar:** who's in the chat, and **Add chat member**.
  See [Teammates in a chat](teammates.md#teammates-in-a-chat).
- **The history:** your messages, and each teammate's replies with their steps.
  See [Following and approving the work](approving.md).
- **The message box,** with the picker and the permission button.
  See [Write to your teammates](messages.md) and [Permissions and plans](permissions.md).

The docks around the chat show its **Background tasks**, **Pages**, **Git**, **Plans**, **Sub-agents**, **Work**, **Activity** and **Edited files**; see [Find your way around](window.md).

## Follow a reply

While a teammate works, its latest step shows under its newest text or step, and **Working for** on its name row counts the time.
Once the reply ends, it says **Worked for** with the time the reply took, also while a background task it started still runs.
Select it to open its details.
In an opened reply, the steps before it stand in a row right above it, such as **Ran 2 commands**, which opens to their list.
The latest step joins that row once the next step starts, the reply writes a text or the reply ends, and an open row stays open.
Until a reply writes its first text, its row is as tall as that text's first line, so nothing moves when the text arrives.
A command shows its description when the provider gives one.
Otherwise TeamRun names the action when it recognizes it, such as **Read index.ts**, or shows **Running a command**.
If the provider shares thoughts, you can also see the first sentence of the latest thought.

![A reply's name row says Working for 12s, and its running step under it says Running a command](/screenshots/chats-activity-live.png)

With **Show only a reply's last text** on, as it is unless you turned it off, open the reply's name row to show the summary of its steps.
When the steps fold into a summary, open it to see the steps in order.

![A folded summary reports two commands and one thought](/screenshots/chats-activity-folded.png)

Open a command step to see exactly what ran and what it printed.
A command that showed **Running a command** now reads **Ran a command**.

![The open list shows a thought, Check the working tree and Ran a command](/screenshots/chats-activity-steps.png)

When a tool call fails, its step shows **Failed**, including calls from Pi and local models.
To see the input and output of a failed step automatically, turn on **Open failed steps** in Settings › TeamRun › Chat details.

See [Steps](approving.md#steps) for how to show or hide the live step.
