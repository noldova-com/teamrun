# Projects and folders

Every chat works in a folder: its teammates read and change files there, and its terminals start there.
A project is a folder you open in TeamRun, and its chats work in it.
A chat can also have no project and work in a folder of its own.

## Projects

**Open folder** in the Explorer opens a folder as a project.
Opening a project selects it, so **New chat** starts a chat there.
A folder is one project, also when you open it through a link or type its path in other letter case.

The Explorer lists:

- **Pinned** chats first;
- your organizations, covered on [Organization](organization.md);
- **Projects**, each with its chats;
- **Chats**, the chats without a project, newest first, ten until you choose to show more.

You can drag every row into the order you want: pinned chats, organizations, units, teammates, projects and chats.
Only the chats under an organization's units and teammates keep their place.
A row goes to any place in its own list, and the Explorer scrolls while you hold it at the top or bottom edge.
A project's chat can also go to another project, and a teammate or a unit to another place in its organization, as [Build your organization](organization-build.md#organizations) says.
**Move row up** and **Move row down**, Ctrl+Shift+↑ and ↓ (Cmd+Shift on macOS), move the selected row the same way.
The order survives a restart.

Forgetting a project removes that project and every chat under it from TeamRun, and then deletes its checkpoints.
When that fails, TeamRun tries again at each start, and [Files without a chat](settings.md#files-without-a-chat) in Settings shows what is left.
A checkpoint is a saved state of the project's files that a rewind can put back.
The folder stays, and so do the files in it.
TeamRun asks you first.
The question names how many checkpoints the project has, or says "any checkpoints" when the count can't be read.
When the project has none, the question says only that the project and its chats are removed.

### A missing folder

When a project's folder is missing, can't be read, or doesn't answer within a few seconds, as on a disconnected drive or share, its name shows muted with a "Folder missing or unreachable" mark.
A reply in its chats fails before the teammate starts, with a note naming the folder.
Restore the folder, or move the chat with its menu's **Move to another project…**.
The next reply runs once the folder is back.

A chat whose attached folder is missing or doesn't answer shows the same way: its title muted, and a crossed-out folder after it, with the folder in its tooltip.

## Chats without a project

**New chat** with no project open, or from a chat without a project, starts a chat that asks for no folder.
It works in a folder of its own inside TeamRun's data folder, and starts with an empty Git repository of its own, so a teammate's search stops there.

Its menu offers:

- **Move to project…**, to move it into an open project.
  When its folder holds files, TeamRun first says how many it copies into the project's folder, and that the chat's own Git history isn't copied.
  Its menu also has **Move to a folder…**, to open a folder as a project and move the chat there.
- **Attach a folder…**, to work in an existing folder in place, with nothing copied.
  Then **Replace the folder…** and **Detach the folder**, which takes the chat back to its own folder; both ask first, and nothing in the folder is deleted.

Deleting a chat without a project whose folder holds files says how many files it removes, and offers **Move to a folder…** to keep them.
Deleting a chat with an attached folder leaves that folder and its files as they are.

A move, attach or detach is refused while a reply or a teammate's background work still runs in the chat; the refusal names that work.
Another chat's reply in the same folder doesn't stop an attach, a detach or a delete, and a rewind of that folder makes them wait until it ends.
While a rewind's file restore is still finishing after its time ran out, they are refused with a message that says so rather than waiting.
A chat in an organization that works in the organization's folder counts that folder as its own here.
Moving a chat without a project into a project is still refused while a reply runs in the project's folder, since the files it copies there would count as that reply's changes.

## Scratch folders

Each chat has a scratch folder in TeamRun's data folder, separate from the folder you work in.
Teammates use it for their own scripts, notes and temporary output.
Ask the teammate to save anything you want to keep in the working folder.
A picture in the scratch folder shows in a reply that names it by its full path, until you delete the chat.
TeamRun removes the scratch folder when you delete the chat.

The folder button at the end of the chat's members row says how much its scratch folder holds.

![The folder menu of a chat: its project's folder, its scratch folder with 22.3 GB in 7 items, and Add a folder…](/screenshots/projects-scratch-menu.png)

Choose **Scratch folder** there, or **Show contents…** at its end, to list what is in it, biggest first; **Show in Finder** (**Show in File Explorer** on Windows, **Open containing folder** on Linux) opens its place.
Choose items, with a click anywhere in their rows, and then the button that moves them, such as **Move 3 items to Trash…**, or **Move all to Trash…** (**Recycle Bin** on Windows); TeamRun asks first and never deletes them for good, so their space comes free once you empty the system's trash.
A shortcut's row says where the shortcut goes, such as **Shortcut to …/trail-site/website**, and that moving it leaves that folder alone.
Point to that line to see the whole path.
When the folder or file is gone, the row says that it isn't there any more.

![A chat's scratch folder: seven items with their size and last change, one of them a shortcut that says where it goes, two of them chosen, and the buttons Move all to Trash… and Move 2 items to Trash…](/screenshots/projects-scratch-contents.png)

While a reply, a helper or a background task may still use the folder, nothing can be moved, and a message you send during a move is answered once the move ends.
The sizes keep counting while teammates work, and a folder TeamRun can't count shows "Unknown".
The chat and its messages stay, but a picture a reply shows from a moved file no longer appears.
To see the scratch folders of all chats, open [Settings › Scratch folders](settings.md#scratch-folders).
That page also lists [files without a chat](settings.md#files-without-a-chat).

## Extra folders

A chat can work in more than one folder: beside its main folder, it can have extra folders, such as a clone next to it.
Teammates read and edit in an extra folder as in the main folder, which stays the folder they start in.
A reply's relative link to a file or image the main folder doesn't have opens from the first extra folder, in their order, that has it.
When no folder has it, TeamRun names each path it looked at.

Add one with **Add an extra folder…** in the chat's menu, or from the folder button in the chat's members bar.
For a chat with an attached folder, that button shows the folder's name, and "+2" while the chat has two extra folders; its tooltip names them.
A chat in a project works in the project's folder, so its button shows just the glyph and "+2".
Its menu lists:

- the main folder, marked **Main**, where the chat's teammates start;
  an attached folder has **Replace the folder…** and **Detach the folder** at its end.
  Without a project or an attached folder, a chat in an organization that has a folder shows the organization's folder, and any other shows "TeamRun's own folder for this chat";
- each extra folder, with a button to remove it, such as **Remove clone**;
- the chat's [scratch folder](#scratch-folders), with its size;
- **Attach a folder…**, for a chat with no project and no attached folder, and **Add a folder…**.

Choose the main folder or an extra folder to show it in Finder, File Explorer or your file manager; the last button of each row does the same.
Choose the scratch folder to see what is in it.
A path in your home folder starts with "~"; when a name or path is too long for the menu, hold the pointer over it to read all of it.
TeamRun asks before it replaces, detaches or removes a folder, and deletes nothing in it.

![A chat's folder menu, with TeamRun's own folder for the chat as the main folder, one extra folder, the scratch folder, Attach a folder… and Add a folder…](/screenshots/projects-folder-menu.png)

A folder that is gone shows "(missing)" after its name, and a missing extra folder also turns the button to the warning color.
A provider in the chat that can't work in extra folders is named at the end of the menu, with the reason.

A teammate can also ask to attach or add a folder to a chat, or to open one as a project.
On Windows, when that folder is on a network share that holds none of the folders of the chat the teammate asks from, TeamRun looks at it only after you allow the request.
The same goes for a folder that a link or a mapped drive leads to there.

## Checkpoints

Before each reply, TeamRun takes a checkpoint of the chat's folder.
When it can't, the reply runs without one and says so, and rewinding to it restores no files.
After the reply, TeamRun compares the folder with that checkpoint, and the reply lists the files its tools changed, with their diffs.
The **Edited files** panel shows them for the whole chat.

- Files Git ignores, such as build output in `node_modules`, are left out of the list.
  While **Follow .gitignore files** is on, as it is by default, they stay out of checkpoints too; with it off, the checkpoint keeps them too.
- A checkpoint leaves out a file over 10 MiB, so a rewind doesn't bring back what a reply changed in one.
- When a reply clones a repository into the chat's folder, the comparison skips the new clone's files if Git confirms its history predates the reply.
  Edits to the chat's own files and files in a project the reply starts with `git init` still appear.
- A reply lists at most 1,000 changed files and 4 MiB of diffs.
  Past that, it says the list is incomplete.
- Files that changed while none of the reply's tools ran, such as by a pull or another program, get their own note on the reply, not the Edited files panel.
- A command that ran in a folder outside the chat's folder gets a note that files it changed there without naming them aren't listed.
- On Windows, TeamRun doesn't look at a file that a tool names on a network share, unless the share also holds one of the chat's folders.
  That also holds for a file that a link or a mapped drive leads to there.
  When a command names such a file, the reply says the list is incomplete.

Checkpoints need no Git, so a folder without Git has them too.
They never touch your project's own Git.

Checkpoints never cover your home folder or a folder that holds it.
A reply there says no checkpoint was taken and lists only the changes its tools reported, and a rewind there restores no files.

### A folder too large to checkpoint

A checkpoint takes in up to 1 GiB of new and changed files.
When there is more than that, the reply shows a card, **This folder is too large to checkpoint**:

- only the changes the teammate's own tools made are listed;
- rewinding to this reply won't restore its files;
- rewinding to an earlier reply that has a checkpoint restores the whole folder.

While **Follow .gitignore files** is off, the card offers **Turn on Follow .gitignore files**, which leaves out build output and other files Git ignores.
The card shows once per chat until its reason changes; its close button dismisses it.

### Rewind

Rewinding takes a chat back to before one of your messages, and can put your files back too: a way to undo a reply you don't want.

1. On one of your own messages, choose **Rewind to here**.
2. In **Rewind the chat**, leave **Also put the files back as they were before this message** ticked to restore the files, or untick it to keep them as they are.
   It works in folders without Git too.
   When TeamRun knows that no files can go back, the box is off and the dialog says why: TeamRun saved no copy, the chat's folder has changed since, or there is no reply to undo.
3. Choose **Rewind**.

![The Rewind the chat dialog, with the box that also puts the files back ticked](/screenshots/projects-rewind.png)

Restoring a large folder takes seconds: the dialog then says **Restoring files…** and, after three seconds, for how long.

The dialog says how many of the replies you see go.
A reply to a background task that shows nothing isn't counted, but Rewind goes back over it too.
The message and everything after it are removed, and the message comes back into the message box, ready to edit and send again.
If the box already held a draft, TeamRun asks whether to replace it.
A message you sent into a running reply can't be taken back alone: Rewind goes back to the message that reply answers, and the dialog says so.

The restore covers only the paths the removed replies changed.
A file changed by something else, such as a pull or your own edit, stays as it is.
When TeamRun can't be sure a reply listed every file it changed, the whole folder is restored instead.
That also undoes your own edits since that reply, so the rewind dialog says so under the box before you choose **Rewind**.

When TeamRun can't restore the files, the rewind says why, such as another program having changed them, or the chat having moved to another folder since.
If another program changes a file while TeamRun puts it back, no version is lost.
The one that can't go to its place goes into a new folder in the project, "Files not put back".
A line above the message box then says so in every chat of the project, until you choose **Done** in one of them or the folder is gone.
If another program saves a file where there was none before, and TeamRun has to undo the rewind, the file stays where it is, and such a line says so.
The same line can also name an incomplete copy that TeamRun made itself and couldn't remove.
Click the folder's name to see it on your computer; the names of the files show while you point at the line, or when you reach it with Tab.
If the folder stops responding for 60 seconds, the checkpoint or rewind fails.
Check that the drive is available before trying again.

Each teammate whose reply you remove remembers the chat up to its last reply that stays, when its provider can go back in a session: Claude Code, Codex, Grok, Pi and Local models can.
The teammates whose replies all stay go on as before.
With another provider, or when the session can't be found any more, the teammate forgets the chat: it starts again and is told what was said before; in a long chat, only the latest part.
The rewind dialog then says who will forget the chat, and why, before you choose **Rewind**.

![The Rewind the chat dialog, with a warning that Ana will forget the chat and why](/screenshots/projects-rewind-forgets.png)

Commands and sub-agents that the removed replies started are stopped.
Those of earlier replies run on, and reminders stay set.

## Git and GitHub in a chat

The **Git** view shows the repositories the chat on screen works in; see [Git and GitHub](git.md).

A GitHub link to an issue or a pull request in a message, yours or a teammate's, shows as a chip with GitHub's mark.
Its card shows the item's state, number, title, repository and author, and each part opens its page on GitHub.
Text written as `owner/repository#123` counts too.
A bare `#123` counts as an item of the chat's repository, when the folder's Git remote is on `github.com`.

The message's text stays as typed, so **Copy message** keeps the plain link.
Signed out of GitHub, offline, or with the GitHub module off, a link stays a plain link, and nothing asks you to sign in.
Once you sign in, or the module starts, the chips come back.

What a GitHub sign-in connects to is on [Privacy and network](privacy.md).
