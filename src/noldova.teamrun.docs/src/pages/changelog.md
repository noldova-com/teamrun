# Changelog

What each version of TeamRun brings, newest first.
To get the newest, see [Download TeamRun](https://teamrun.noldova.com/download/); to update, see [Updates](install.md#updates).

Each version's files and their SHA-256 hashes are on [TeamRun's releases on GitHub](https://github.com/noldova-com/downloads/releases); to check one, see [Checking a download](install.md#checking-a-download).

## 0.1.0

*January 2, 2027*

Teammates can start work by themselves, another teammate can check finished work, and Today says what each one is working on.

- **Automations.**
  A teammate can start work by itself: once, every day, on chosen weekdays or every few hours, or when something happens on GitHub, such as a failed check or a new issue.
  You write what it should do, and choose the teammate, the chat and the permission mode.
  Automations run while TeamRun is open.
  Use **Stop all** to pause them, and **Resume** to allow them again.
  Choose **Manage automations** in the View menu, or ask a teammate to suggest one.
  See [Automations](automations.md).
- **Have work checked.**
  Under a finished reply that changed files, **Have it checked** lets another teammate look at the change.
  It names what it thinks is wrong, the author fixes or answers each point once, and you accept the work or send it back.
  Tick **Build and test** to run the folder's own commands too.
  Claude Code and Codex can check only on macOS for now; local models can check on every system.
  Folders under **Private folders** in Settings are never offered for a check.
  See [Have it checked](approving.md#have-it-checked).
- **Today says more.**
  Every running reply has its own row with the issue, the step or the question it is about, and how long it has run.
  A pull request that is ready to merge, or that has a failed check nobody works on, stands under **Needs you**.
  **Finished** shows who did the work and the first line of the answer, and also lists merged pull requests and finished checks.
  Select a heading to fold its group.
  See [Today](today.md).
- **An easier first start.**
  The form for your first teammate says when its provider isn't signed in, and you can sign in right there.
  After **Skip for now**, the empty page offers what to do next.
  When a provider can't be checked, its row says why.
  When you add Codex or Claude Code, the server address is out of the way until you choose **Use your own server**.
- **Change the permission mode while a reply runs.**
  Claude Code can take the new mode during the reply, except to or from Auto, also for open requests that the change affects.
  With other providers, a stricter mode stops the reply, and any other mode counts from the next reply.
- **Grok updates by itself.**
  TeamRun installs a new Grok once it has been the newest for a day, or offers it, as you chose in Settings.
- **Panels that hide by themselves.**
  Choose **Auto-hide** in a side or bottom panel's menu, and it opens over your chat only when you need it.
- **Shortcuts with two presses.**
  In Settings, under **Keyboard shortcuts**, a command can take two presses, such as Ctrl+E and then D.
- **Developer tools under the page.**
  A web page's developer tools now open below it.
  Their own menu moves them to the left, to the right or into their own window.
- **Faster.**
  Long chats open sooner the first time after a start: in our test on Windows, a chat of 600 messages opened in half the time.
  After the update, TeamRun prepares your chats for this in the background.
  TeamRun keeps answering you while many teammates start at once or move to another account.
  Staging thousands of files in a very large repository is quicker.
- **Replies that stop early.**
  When a provider's program closes in the middle of a reply, TeamRun says so and tries once to go on in the same session, if the provider can.
  **Restart to update** no longer fails because a reply doesn't end.
- **Messages.**
  A message you send into a running reply reaches the teammate you mention.
  When you press **Stop** right after you added a message to a running reply, the message doesn't go out, and its text goes back into the message box.
  Text you type while TeamRun quits is kept, or TeamRun asks before it is lost.
- **Search.**
  A found message opens at its place, also in an archived chat.
  Search says when it stopped counting, such as "1000+".
- **Accounts.**
  With **One account at a time** on, replies that start while the account changes now follow the same order as the others.
  The message box no longer shows the account, since the status bar does.
- **Git.**
  A conflict you partly solved by hand opens as you left it.
  When saving in a diff fails, your text stays.
  Discard leaves a file alone when it changed after you were asked.
  A file where only the line endings changed says so, and a double click in a diff selects a word.
  A chat without a folder no longer shows a branch before its first commit.
- **Rewind.**
  When a rewind leaves files in place, such as one that another app saved meanwhile, TeamRun says so.
  A rewind keeps an earlier session reset and the offer to start a new session.
- **On a Mac.**
  A video goes into full screen and back smoothly.
  A notification shows TeamRun's icon once.
  Settings says when macOS blocks TeamRun's notifications.
- **Smaller fixes.**
  After you click a row, its buttons no longer stay when the pointer moves to another row.
  Tabs keep their own icons after a restart.
  Settings fits a narrow tab.
  A plan you folded stays folded.
  Taking the camera or microphone back from a website works at once, and the pages that could use it load again.
  With **Only when I ask**, TeamRun no longer looks for new provider versions once at the start.

## 0.0.49

*December 30, 2026*

One page shows what needs you, who is working and what is finished, and your organization is a tree in the Explorer.

- **Today.**
  The new page **Today** lists what needs you, who is working and what is finished, across all your chats.
  Answer a request, sign an account in again or finish a teammate's flag right in its row, or select a row to open its chat at that place.
  Work you started stays one row while teammates hand it on to each other, and moves to **Finished** once the last of them is done.
  It leaves the list when you have seen the answer, or when you choose **Clear**.
  Open **Today** from the first row of the Explorer, which counts what needs you, from the search, or with Ctrl+Shift+D (Cmd+Shift+D on macOS).
  See [Today](today.md).
- **Your organization is a tree in the Explorer.**
  Each unit stands under its parent, with its teammates first and its units after them, and folding it hides everything inside.
  A folded unit shows a dot when somebody inside waits for you, has something for you, or works.
  Drag a teammate or a unit to another place, or choose **Move to unit** in its menu.
- **Undo works in more folders.**
  Replies in a folder with a built Electron app can be undone again.
  In a folder with more than 1 GiB of new files, which gets no checkpoint, a reply no longer waits for a long search.
- **Git.**
  Where a diff needs files that a partial clone left out, **Load it** gets just those from the remote.
  The status of a large repository stays quick after a checkout or a copy.
  A repository's history tab carries the name of its folder, such as "Git: shop".
- **Going on with another account.**
  A new message no longer shows the wrong account for a moment, and the line about the change looks like the lines of work around it.
  What a background command found, and a reminder, reach the teammate's next provider when its last one was turned off meanwhile.
- **Messages.**
  The buttons under a message you sent no longer touch it.
  The message box shows the mode the reply really runs in.
  A waiting message that is just being sent shows no error, and a change you were making to it stays in the message box.
- **Windows and tabs.**
  On a Mac, **Window opacity** and **Blur** change every open window at once.
  A chat you open shows its messages at once, not an empty page first.
  The edge beside a web page moves with a quick drag too.
- **Terminals.**
  On a Mac, the output of a very short program is no longer lost.
  TeamRun goes on when the terminal you started it from has ended.
- **Codex.**
  Titles and summaries written by Codex need Codex 0.179 or newer.
- **Smaller fixes.**
  Every icon button says what it does when you point at it or reach it with the keyboard.
  The Explorer highlights the chat in front again after you looked at an organization.
  Old messages are read in the background after a start, so they no longer hold up opening a chat.
  A reply lists both files when their names differ only in capital letters.

## 0.0.48

*December 29, 2026*

You can put a chat away without deleting it, let all teammates share one account at a time, and see through TeamRun's windows.

- **Archive a chat.**
  Choose **Archive** in a chat's menu, and it leaves the Explorer while its messages and files stay as they are.
  **Archived chats** at the end of the Explorer lists them, and search still finds them.
  **Unarchive** or a message brings a chat back, and so does a question a teammate has for you in it.
- **One account at a time.**
  With several accounts of Claude Code or Codex, put them in an order on the Providers page.
  All teammates then work on one of them until it is used up, and go on together with the next.
  The page shows which one is in use, which one is next and when each resets, and **Use now** switches by hand.
  It stays off until you turn it on.
- **See-through windows.**
  **Window opacity** on the **Appearance** page of Settings lets what is behind a window show through its background, while text and cards keep their full color.
  It works on macOS, on Windows 11 version 22H2 or later, and on Linux in a Wayland session.
  On macOS and Windows, **Blur** softens what is behind.
- **Sustain keeps your choices.**
  A model, effort or context window you chose stays when a teammate goes on with another account of the same provider, as far as that account offers it.
  You can change the model and effort of an entry under **Fallback order** in place.
  Teammates also go on by themselves when you remove, turn off or sign out of their account, and when a limit comes in the middle of a long reply.
- **A clearer Providers page.**
  The providers you use come first, and the disabled ones are folded below them.
  TeamRun checks your sign-ins when you open the page, and a row speaks up only when something is wrong.
  An account that reached its limit says "used up", and when it is back.
- **Questions from other programs.**
  A terminal or an editor can ask a teammate for a text, without opening a chat and without giving the teammate any tools.
- **Two fingers magnify a page on a Mac.**
  Move them apart on the trackpad to see a page in the browser, or a page or canvas in a chat, up to 4 times larger.
- **Chats keep their order and their mode.**
  Messages stay in the order you wrote them when a background task ends.
  A reminder keeps the permission mode of the reply that set it, and a teammate that is moved keeps its mode, or gets the closest one that allows no more.
- **Codex.**
  Replies in parallel chats go on when one teammate is read-only and another isn't.
  What a background command found reaches your next message, also after `/compact` or `/review`, and **Stop** ends a command that was just going to the background.
- **Windows and notifications.**
  A window that stayed blank loads again by itself.
  Clicking a notification brings forward the window it came from, also a minimized one.
  Icons are softer and all of one size.
- **Smaller fixes.**
  An unsent answer to a teammate's flag still closes the flag after a restart.
  A chat that was deleted says so when you open it from an old tab or link.
  Back and Forward in the browser are no longer lost when you press them just as a page appears.

## 0.0.47

*December 28, 2026*

You can move a teammate or a chat to another provider yourself, a teammate stays on an account until it is used up, and the pop-up windows of websites work again.

- **Move to provider.**
  Choose it in the menu of a teammate or of a chat in the Explorer, and the teammate goes on with another provider of its Sustain list, such as to spend a week's usage before it resets.
  The menu shows how much usage each one has left and when it resets, when the provider gives those details.
  A reply that is running ends where it started, and the next one runs on the new provider until that one is used up.
  Teammates can move each other too, after you allow it.
- **A teammate stays on an account until it is used up.**
  With **Continue elsewhere when a limit is hit** on, a teammate that went on with another account stays there, and no longer goes back as soon as its own account resets.
  That holds in all its chats but those where you chose its provider yourself.
  Then it goes on with the account whose usage resets soonest, or with the next one in your list.
  If TeamRun switched it to another kind of provider by itself, it still comes back as soon as an account of its own kind has usage.
  Where you moved it by hand, it stays until that provider is used up.
- **Pop-up windows of websites.**
  A window that a site opens, such as one for signing in, shows its page again; it could stay empty.
- **Going on with another account is one quiet line.**
  The chat shows one reply with a line such as "6:36 PM · Monday is full, Builder goes on with Tuesday", with no error and no notification.
  **Show details** says how the session went on.
  When every account is full, one notification tells you for all the teammates that stop for it.
- **The status bar follows the account in use.**
  It shows the usage of the account a teammate works on now, and its tooltip lists every account the teammate may use.
- **Nothing is lost at a move.**
  When a command, a sub-agent or a reminder from before the move wakes a teammate, it goes on by itself on the account it uses now, with the whole result.
- **More in the browser.**
  Right-click a page and choose **Inspect** to open its developer tools in a window of their own; only you can open them.
  A small panel shows the zoom while you zoom.
  On a Mac, a swipe goes back or forward as soon as you lift your fingers.
  **Reload** asks before it sends a form again also right after its page failed to load.
- **Terminal on a Mac.**
  zsh keeps its history after TeamRun closes, together with the history of your other terminals.
- **Smaller fixes.**
  TeamRun shows its window when you start it from a Windows console.
  Closing TeamRun while it shortens a long message no longer crashes its background process.

## 0.0.46

*December 27, 2026*

You can act on pull requests and give out issues in TeamRun, the browser keeps your tabs and lets unused ones sleep, and many small faults are gone.

- **Act on a pull request.**
  Approve it, request changes, merge it or close it from its row's **…** menu, in a teammate's card and in the Work view.
  The menu has only what your GitHub account may do, and each action asks first.
  A merge that skips a rule names every rule before it.
- **Give a teammate an issue.**
  Press **+** beside **Issues** in a teammate's card or beside its name in the Work view, and write the issue's number or address.
  Teammates can give each other issues too, so you see who has one before the work starts.
  For an issue that a message to a teammate named, the message of a commit it pushed now counts too, as its branch and pull request do.
- **Requests of everyone below.**
  When a teammate anywhere below a leader waits for your answer, a row above the message box of that leader's Organization chat shows it.
  It says who waits and what for, with **Allow** and **Deny**, **Review** when the row can't show the whole request, and **Answer** for a question.
- **Browser tabs come back as you left them.**
  After a restart, your own tabs have their Back and Forward, their place on the page and the text you typed.
  On a Linux computer without a keyring, they come back at their addresses only.
- **Unused browser tabs sleep.**
  A tab of your own that you haven't looked at for an hour gives back its memory, and its page loads again when you select it.
  A tab that plays sound, downloads or uploads a file or holds text you typed stays awake.
  Settings has the time and a switch to turn it off.
- **More in the browser.**
  It completes the name of a site you went to before, and remembers the zoom you give a site while **Save history** is on, except in a tab a teammate has used.
  You can duplicate a tab, go back and forward with the keyboard, the mouse or, on a Mac, a swipe, and open links and pictures or search from the right-click menu.
  **Clear browsing data…** asks what to clear.
- **Unsent messages are safer.**
  When TeamRun can't quit within two seconds, it says why, and tells you whether the text you typed is kept for the next start.
  If it says that the text will be lost, copy it before you choose **Quit now**.
  A message to several teammates keeps its text and files when you look at another chat, and goes to those chosen when you pressed **Send**.
- **Answers reach the teammate that asked.**
  An answer that names another teammate arrives, and one that can't be sent waits above the message box with the reason.
- **Sustain and usage limits.**
  A new account or plan starts without the old one's limit, and work goes on also when a turn that started by itself reaches a limit.
  When Claude Code refuses to continue another account's session, the teammate goes on in a new one with a handover.
- **A chat says when a new session starts.**
  A line names the reason, such as another provider, profile folder or server address.
- **Chats open calmly.**
  When you go to another chat, the one before usually stays in view until the messages of the next can be shown.
  When reading them takes unusually long, or the first time you open a tab from the last session, the message box still comes first.
  A search in a very large history and a list of thousands of chats no longer hold everything up.
- **The Git view.**
  **Amend the last commit** is only for the commit you chose it for, and a cherry-pick or a revert with nothing left can be skipped.
  A staged file with a new name shows only its edits.
  The pull request is read again about every 3 minutes while you look at it.
- **Local models.**
  A slow model gets the time it needs, an answer cut at its limit no longer looks finished, and a wrong path no longer ends the reply, nor a half-written tool call the chat.
- **Rewind and plans.**
  Rewind on a message you sent into a running reply goes back to the message that reply answers, so it undoes the work too.
  A waiting plan can still be approved after you choose another model.
- **Smaller fixes.**
  Two pictures made at once each show in their own step, and cells copied from Excel paste as text.
  An Organization chat stays in reach when its teammate leaves.
  Removing an API key asks first.
  A folder is one project, also through a link.
  Places that still load stay empty for a second and then show only a small spinner.

## 0.0.45

*December 27, 2026*

A teammate now answers in every chat, sessions survive failed starts, and you can see each teammate's open issues.

- **A teammate answers in every chat.**
  There is no default teammate any more.
  A new chat starts with the teammate you used last; with no teammate yet, TeamRun helps you make your first one.
  A chat where the default teammate answered goes on with one of your teammates, with the provider, model, effort and permissions the chat had.
  It never gets more permissions than the chat had or you gave that teammate; when none fit both, you choose them once before you send.
  The teammates you already have don't use what the default teammate noted about your projects.
- **Each teammate's open issues.**
  They show beside its pull requests above the chat, in its card and in the Work view.
  An issue is a teammate's when a message to it named the issue, and its own branch or pull request names it too.
- **Dragging the scrollbar shows where you are.**
  In a long chat, grey bars stand in the places of messages that aren't loaded yet, and the day and time show beside the scrollbar.
- **Teammates keep their session.**
  When a provider can't open a session because of a slow start, no network or a sign-in, TeamRun tries once more.
  If that fails too, the reply ends with the reason, and your next message goes on in the same session.
  So does a teammate whose reply you stopped, or that ended because you quit TeamRun, right at its start.
- **Your project's Claude Code setup.**
  In a project you trusted in Claude Code, its instructions, skills, hooks and allow rules now work in TeamRun too, also when Claude Code uses its usual folder.
  In a project you haven't trusted yet, a line in the reply says so and holds the command that opens Claude Code there.
  A git repository inside a trusted folder needs its own trust, as in Claude Code.
- **Right numbers for Claude.**
  Each reply shows its own tokens and cost; before, it counted everything the chat had used so far.
- **Codex follows your settings.**
  A changed model, effort or speed works from the next message on, also in a chat in use and after a plan.
- **Find in a selection.**
  In a diff or a conflict in the Git view, the search and **Replace all** can keep to the part you selected.
- **A calmer Git view.**
  A diff opens at the line where you left it.
  When you go to the next changed file, its name, the buttons and the diff change together.
- **Undo is safer.**
  Undoing a reply no longer deletes files in a folder that had been a file before, and it brings back a folder's old name.
  In a conflict, undo puts every conflict back.
- **Chats open sooner and stay in place.**
  Steps and command output have their final height at once, so the messages below them no longer move.
- **Less space on your disk.**
  TeamRun keeps older versions of pages compressed, and each still opens exactly as it was.
  It does this in the background in small steps, once a backup has been made and checked.
- **Less work for your computer.**
  Helpers that go on after a long reply ended no longer keep a processor core busy.
- **In the terminal.**
  `teamrun send` and `teamrun chat` no longer take `--kind`, `--provider`, `--model` and `--effort`, since the chat's teammate answers with its own.
  Name another teammate with `@` instead, or one who is already in the chat with `--teammate`.
- **Smaller fixes.**
  Two chats side by side each show their own model, effort and permissions.
  A new chat gets its name also when you change the model before the first message.
  A teammate that waits for another's background work gets its result.
  Unstaging a renamed file takes back its old name too, and **Commit and push** pushes only the branch you confirmed.
  A chat keeps its chosen mode after a restart, and a reply that an update stopped shows the files it changed.

## 0.0.44

*December 26, 2026*

TeamRun starts sooner, its browser can do much more, and a chat can use a provider of its own.

- **The browser does more.**
  You can give a web page a file, and PDFs show right in a tab, where you can search, print and save them.
  A page can ask you for your camera, your microphone and what you copied, and you choose **Block**, **Allow once** or **Allow**.
  Right-click opens a menu, and a button in Settings, on the **Browser** page, deletes what sites saved.
- **A faster start.**
  In a measurement, the Explorer was there after 0.9 instead of 1.4 seconds on a Mac, and after 1.8 instead of 3.1 seconds on Linux.
- **A request you can't see.**
  When a teammate waits for your answer further up in a chat, a row right above the message box shows who asks and what for, with **Allow** and **Deny**.
- **Another provider for one chat.**
  Choosing another provider under the message box now counts only for this chat; the teammate keeps its own everywhere else.
  **Make it @Ana's default**, with your teammate's name, changes the teammate itself, and its permissions stay as strict as before.
- **Organization chats belong to one teammate.**
  Only its own teammate answers in a teammate's Organization chat, whoever writes there.
- **Teammates remember more.**
  After a rewind, each teammate goes on from its last reply that stays, where its provider can do that.
  A changed Role now also counts in the chats you already have.
  Claude teammates can cancel every reminder they set in a chat, also older ones.
  When a teammate comes back to a provider it used in a chat before, it goes on where it left off there, which saves usage.
- **Messages reach a busy teammate.**
  A teammate that works for a long time learns that messages wait for it and can answer them in the same reply, yours first; nothing is stopped.
- **Waiting for the Keychain.**
  When a reply needs a saved key and the Keychain on a Mac, or the keyring on Linux, waits for you, TeamRun says so after two seconds, and Stop works at once.
- **Run a check again.**
  In the Git view, a check's page can run the check again or cancel it.
- **Web pages on Linux need the sandbox.**
  Sites, and the pages and canvases your teammates make, open only while Chromium's sandbox is on, which keeps harmful pages away from your files.
  Ubuntu refuses it for the AppImage; a notice there says what to do, and the Debian package opens them.
- **In the terminal.**
  The options `--kind`, `--provider`, `--model` and `--effort` of `teamrun send` and `teamrun chat` still work, but a later version refuses them.
  Name a teammate instead.
- **Smaller fixes.**
  **Stop and send** no longer cancels the waiting messages of other teammates.
  An opened reply shows its finished steps while it still works, and reply times say when the reply started.
  A chat's newest lines no longer move for a moment as it opens, and **Background tasks** stays in place when you choose **Show more**.
  Codex's `/review` ends when the review is done.
  When the disk is full, TeamRun says how much room it needs.

## 0.0.43

*December 25, 2026*

Changed files open in color sooner, and a waiting permission is easier to notice.

- **Changed files open in color.**
  In the Git view, the first file you open has its colors sooner.
  Going from one file to the next hardly flickers, and both sides get their colors together.
- **A waiting permission shows everywhere.**
  When a teammate's chat waits for your answer, its row in the left menu, its card and its folded department turn amber too, as its tab does.
- **The right teammate answers.**
  When another teammate writes to a teammate's own chat without a name, that teammate answers.
  Before, the default teammate could answer and do the same work twice.
- **Writing to a teammate while it works.**
  A message with the teammate's name, such as "@Alice hi", is sent now.
  Before, it could be refused with "Provider settings are required".
- **Less work for your computer.**
  A long answer with its steps open takes less work to draw while it's being written.
- **A message sent at just the wrong moment.**
  When you send a message while a teammate starts to answer something else, it waits and goes out by itself.
  Before, you got the notification "Message not sent".

## 0.0.42

*December 25, 2026*

A small update: your commit message stays while you look at files, and long replies open more smoothly.

- **Your commit message stays.**
  Opening a file in the Git view no longer clears a message you typed.
  Each repository keeps its own message until you commit it or clear the field, also after a restart.
- **The list of changes stays open.**
  It no longer folds when you open a file from it.
- **Long lists of commands open smoothly.**
  When you open a line with hundreds of commands, the ones in view are there at once, and the rest follow within a moment.
- **Less work for your computer.**
  With Codex, Grok or a local model, the window updates once instead of twice when a command ends.
  A chat with many work steps opens with a little less delay.
- **Safer Stop.**
  Right before TeamRun ends a program, it checks again that it's the right one.

## 0.0.41

*December 25, 2026*

Choose how the browser starts, see pull requests from a fork, and read long replies in peace while a teammate works on them.

- **Choose how the browser starts.**
  Settings has four new choices on the **Browser** page.
  The browser can open your tabs from last time, a new tab, an empty tab or a page of your own.
  You also choose what happens when the last tab closes, and the size every page opens at.
  Ctrl+0, on a Mac Cmd+0, brings a page back to that size.
- **Pull requests from a fork.**
  When a teammate pushes to a fork, the pull request in the original repository shows like any other: in the teammate's card, in the Explorer and in the Work view.
- **A calmer place to read.**
  A reply with hundreds of steps opens at once.
  When a line comes in above the text you're reading, your text stays where it is.
  Chats stay smoother while a teammate adds to a long reply.
- **Your answers are counted in the reply's top line.**
  When you allow or deny a request while a reply runs, its top line says so, such as "1 request allowed".
  Open the reply to see each one at its place in time.
- **A clearer question before a teammate controls an app.**
  It says in plain words which app the teammate wants to use, who it's from and what the teammate can do in it.
  Well-known password managers and apps that show one-time codes can never be allowed.
- **Nothing is missing without a word.**
  When a long message, thought, file change or result is still loading, or couldn't be loaded, TeamRun says so and offers **Retry**.
- **TeamRun quits faster on Windows.**
  With a project folder open, it takes about a second instead of more than three.
- **Smaller fixes.**
  A local command with a saved value answers again after a restart.
  The browser's history no longer misses a page when the computer is busy.
  Diffs load again by themselves when TeamRun's background process restarted.

## 0.0.40

*December 25, 2026*

Chats open whole at once, a failed check shows its log inside TeamRun, and Rewind takes better care of your files.

- **Chats open with everything in place.**
  A chat that other chats write to, or one with very long replies, showed a nearly empty view for a second or more.
  Now its whole view comes at once, also when it opens at the place where you left it.
  Its text stays in place right after it opens.
- **See why a check failed.**
  In the Git view, choose a check of your branch's pull request on GitHub, and TeamRun shows the run's jobs, its steps and each step's log.
  The failed step is open, and its log stands at the error.
- **Rewind takes care of your files.**
  While it works, the window says "Restoring files…" and for how long, and it says whether the next reply still knows what was said before.
  When TeamRun stopped during a rewind and goes on later, it no longer deletes or overwrites a file you changed since.
  A file that can't go back to its place is kept in the folder "Files not put back", and a line above the message box takes you there.
- **Steer a waiting message from another chat.**
  When a teammate's message waits for its turn, **Steer** gives it to the running reply right away, without stopping anything.
  It works while Codex, Claude Code, Grok or Pi replies.
- **Safer work with your apps.**
  Keys and clicks an agent sends to a web page never paste, copy or cut what you copied or selected.
  In terminals and code editors, an agent that controls an app clicks only with the left button.
  On-screen keyboards, and well-known clipboard managers and automation tools, can't be allowed any more.
- **Waiting for the Keychain.**
  When the Keychain on a Mac or the keyring on Linux takes long to answer, TeamRun says so and goes on by itself.
  When a sign-in can't be kept, it says what helps.
- **Copy a long selection.**
  A selection over messages the chat has scrolled away from is copied whole, and **Quote** takes all of it too.
- **A faster first checkpoint.**
  The first checkpoint of a big project takes about half as long.
- **Smaller fixes.**
  A long reply with hundreds of steps stays smoother while a teammate works on it.
  The line you press to open a step stays under the mouse.
  While a list scrolls, its rows no longer show through beside a heading that stays in place.
  A page a teammate shows you keeps its pictures for dark mode.
  Stopping a command of a local model on Windows no longer takes a minute.
  The lists on the MCP servers page have no lines any more, and a row says "1 more can use it".

## 0.0.39

*December 24, 2026*

Bookmarks and history in the browser, a way back from a damaged database, and long chats that stay quick all day.

- **Bookmarks, history and a new tab page in the browser.**
  The star in the address field keeps a page, and a Bookmarks page holds them all, with folders and a search.
  A History page finds the pages you visited in your own tabs; they stay on your computer for 90 days, and you can remove any of them or turn it off.
  A new tab shows your favorites and the tabs you closed last, and Ctrl+Shift+T, on macOS Cmd+Shift+T, opens the last one again.
  TeamRun gives teammates no tool that reads any of it.
- **Restore the backup.**
  When a reply fails because the database is damaged, **Restore the backup** stands right under it.
  Activity, Changes, Plan and Sub-agents show what they can still read, and an unreadable step comes back from the daily backup by itself.
- **Long chats stay quick.**
  A chat shows its newest messages sooner when you open it, and a very long last reply shows its end first.
  A chat that works all day no longer takes more and more memory.
  Dragging a large chat's scrollbar shows more messages, sooner.
  A chat with one very long text opens again.
- **Reminders in Background tasks.**
  The panel shows the reminders Claude teammates set, and **Cancel** removes one.
  Running, Reminders and Finished all fold, each with its count.
- **Codex's free resets.**
  When Codex gives your account a free reset, its row in **Your providers** shows it, and **Use it** gets your limits back.
  With several, you choose which one to use.
- **Files without a chat.**
  Settings › Scratch folders lists the files that no chat uses, and the checkpoints that belong to no project.
  You can look at them and delete them; TeamRun never removes them by itself.
  In a chat's scratch folder, a shortcut says where it goes.
- **GitHub in your chats.**
  A link to a branch shows a card with its latest commit and its open pull request.
  The chips of pull requests, issues and runs are read again when you come back to the window, so a merged one no longer stays "Open".
- **Command Prompt on Windows.**
  It suggests the rest of an earlier command and colors what you type, as the other shells do.
- **No lost messages between teammates.**
  When a teammate answers someone in another chat and the answer reaches no one, TeamRun tells it, so it can send a message instead.
  When a teammate can't start because its provider is turned off, signed out or deleted, the chat says why.
- **Clearer buttons.**
  The button that leaves a question without doing anything says **Cancel**, and the main button always stands last, at the right.
- **Buttons that stay under the mouse.**
  The Copy button of a message you sent can be pressed again, and only the message under the mouse shows its buttons.
  A double-click on a chat always keeps its tab.
- **Smaller fixes.**
  A page in the browser no longer crashes when you open an address while it still loads, and clicks in a page are no longer lost.
  After a crash on Windows, apps you opened from a terminal stay open.
  TeamRun quits cleanly when you log out or shut down on Linux.
  The **Quote** button is easy to read in the dark theme.
  A folded line no longer shows a green check beside its time.

## 0.0.38

*December 24, 2026*

Chats that open at once, a daily backup of your data, and a browser that searches and downloads.

- **Chats open at once.**
  On one test Mac, a chat opened right after TeamRun's start now shows in 0.2 seconds instead of almost 4.
  **Start chatting** and **New chat** open the chat at once on a slow disk too.
  Very fast scrolling through a long chat shows much less empty space.
  With **Show only a reply's last text** off, a very long reply is drawn much more smoothly while it's written.
  A very long sub-agent result shows its first part at once; the rest follows.
- **Codex asks you, not itself.**
  With Codex 0.180.0 or newer, a chat in **Default** mode could have its requests approved by Codex itself.
  TeamRun now tells Codex to ask you.
- **A daily backup.**
  Once a day TeamRun backs up its database and checks the copy; Settings › TeamRun › Data shows the last one.
  If part of a message is lost, TeamRun brings it back from an older backup.
  If the database is damaged, TeamRun offers to restore the last good backup.
- **Search and downloads in the browser.**
  Type words in the address field and press Enter to search with DuckDuckGo, Bing, Google or Brave Search.
  The search engine's suggestions stay off until you turn them on.
  Your own tabs now download files, and a list beside the address field shows them.
  Teammates never download files.
- **Quote what you select.**
  Select text in a chat and choose **Quote** beside it to answer it in the message box.
  Right-click to copy it, quote it in a new chat or search the web for it.
- **One look for every list.**
  Rows have the same height, gaps and corners in every list, and grow with **Interface text size**.
  Branch names, times and paths in requests no longer use the code font; commands keep it.
- **Drag rows where you want them.**
  In the Explorer, a teammate moves to any place in its unit, and a unit to any place among the units.
- **Clearer replies.**
  A reply that has ended says **Worked for** and its time, also while a task it started still runs.
- **Work that goes on.**
  An update of Claude Code no longer ends your teammates' background commands, except on Windows when it was installed with npm.
  A server left running by a command TeamRun runs itself, as for local models, has a row in Background tasks, with **Stop**.
- **Network folders on Windows.**
  When a teammate asks to open or add a folder on another network share, TeamRun looks at it only after you allow it.
- **Smaller fixes.**
  A very large picture an agent made no longer goes missing after TeamRun has run for long.
  A teammate named in a line that begins with `>` is no longer asked to answer.
- **Gone.**
  The browser's blue loading line; the ring in the tab still shows loading.
  **Show organization** in the View menu; open any organization from the Explorer.

## 0.0.37

*December 23, 2026*

Answers to what you write while a teammate works, calmer panels, and an app that goes on when the disk is slow or full.

- **An answer right away.**
  When you send a message while a teammate works, it answers you in a short message before its next step, and then goes on.
  It does so with Claude Code, Codex, Grok and Pi, which take a message during a running reply.
  fx should too, but we haven't seen it work yet.
  Below each message you send, the reply goes on under the teammate's name again, with its own arrow that opens the steps of that part.
- **A calmer Background tasks panel.**
  Running tasks come first, each as one plain line, and finished ones are folded below them.
  Open a task for its command and its output.
  To hide finished tasks, turn off **Show finished tasks** in Settings › TeamRun › Chat details.
- **Answered requests out of the way.**
  In a teammate's Organization chat, the permission requests and questions you answered fold into the line of collapsed messages, which says how many you allowed or denied.
  One that still waits stays in sight with its buttons.
- **One short folder menu.**
  A chat's main folder, extra folders and scratch folder stand in one list.
  TeamRun asks before it takes a folder out of a chat, and deletes nothing in it.
- **TeamRun keeps going on a slow or full disk.**
  It tells you when saving takes long, and loses nothing you send.
  A queued message that can't be sent because the disk is full waits above the message box and goes out by itself once the disk works.
- **Stop reaches everything.**
  Stopping a chat also stops its sub-agents that still work after the reply has ended.
- **Menus.**
  Help opens this documentation and, on Windows and Linux, About; File ends with **Exit** on Windows and **Quit** on Linux.
  On macOS the View menu lists every panel, so the top bar no longer has a Layout button there.
- **Less memory.**
  TeamRun keeps fewer long outputs of finished steps in memory, and closing a chat's tab frees its messages.
- **Smaller fixes.**
  A double-click on a teammate or on a chat's name keeps its tab open.
  Times in a chat's notes, such as when a usage limit resets, follow your Time format setting.
  In a narrow chat, your messages, the replies and the message box end at the same right edge.
  A reply or command now ends when its own program ends, even if that program left another one running, such as a server.
  A chat's Browser page stays usable after the chat moves to a project.
  When a teammate opens a panel right after you sent a message, it now opens.
  On Windows, a program that writes a lot of output no longer slows down other replies.
  Access you take back from Computer Use stays taken back, also after a sudden restart.
  On macOS, quitting TeamRun or closing a repository no longer takes up to 23 seconds.

## 0.0.36

*December 23, 2026*

Providers that update by themselves, a browser that makes it harder for sites to follow you, and messages that are answered once and in order.

- **Providers update by themselves.**
  TeamRun installs a provider's new version once it has been the newest one for a day, and a notification says which provider it updated.
  Replies already running go on.
  To be asked first, choose **Ask** in Settings › TeamRun › **Update providers**.
- **Harder for sites to follow you.**
  The browser blocks other sites' cookies, tells other sites only which site you came from, and asks every site not to sell or share your data.
  It's on by default; Settings' Browser page turns it off everywhere, and the shield in the address field for one site.
- **Your own browser tabs open any public site.**
  Links, forms and sign-ins no longer stop at a site you haven't opened before, and signing in with another account opens its small window.
  A teammate still opens only the sites the workspace allows.
  When a teammate no longer needs its chat's Browser page, it can close it.
- **Answered once, and in order.**
  A message that waited stands with its reply where it was answered, and one sent into a running reply is no longer answered a second time.
  A message goes only to the teammate you chose: when that teammate can't answer, the message box keeps it and says why.
- **Urgent messages between teammates.**
  A teammate can mark a message to another chat as urgent, to stop or correct work that runs there; it goes into the running reply.
- **Local models ask and wait.**
  They can ask you questions in a card, and a long command goes on in the background instead of being stopped after 2 minutes.
- **Reminders come when they're due.**
  A reminder a Claude teammate set for itself now comes after a long pause or a restart too.
- **Teammates know their own settings.**
  They can read which model, effort and mode each chat uses, their own included.
- **An easier first start.**
  A new chat names the providers TeamRun finds on your computer and takes the first one you add.
  A provider's form comes into view when you choose it, and a sign-in you cancelled can be started again with a button.
- **A calmer look.**
  The Scratch folder dialog has no lines or frames, keeps its buttons in view, and finishes its count while teammates work.
  The tab of an Organization chat shows only the teammate's name.
  The running dot has equal space on both sides, and the words beside it stay in place.
- **Your data, safer.**
  A start without your database, or with an older copy of it, no longer deletes files of chats it doesn't know.
  A chat on a damaged part of the database opens and shows every message that can be read.
  Messages sent while an update is prepared are answered after the restart.
- **Smaller fixes.**
  Pictures have their full place as soon as a chat opens, so the text below stays still.
  The button to the newest message always stands just above the message box, and the scroll bar of waiting messages has its full length.
  Stop reaches a reply's helpers first, even when the disk is full.
  A window that stops responding asks before unsaved text is lost.
  Pictures on a network drive that is gone no longer hold up the whole app.
  Local models' commands start at once on Windows, where TeamRun now has a single Start menu entry.
  On a slow Mac, a teammate's request to control an app has more time to start.
  Searching with spaces around a word finds only the whole word.
  The Linux package says what TeamRun is and shows its license.

## 0.0.35

*December 22, 2026*

A smaller database, a view of all open work, and local models that plan, use your files and your shared tools.

- **About half the disk space.**
  TeamRun now keeps long outputs and file changes compressed, and the same text only once.
  Old chats shrink in the background after the update, and every message reads as before.
  The first start needs free space once for a copy of the database made before the update: about 1.1 times its size on Windows and Linux, and almost none on a Mac.
- **Scratch folders you can see and clean.**
  A chat's folder menu says how much its teammates keep in their scratch folder, and **Show contents…** lists it, biggest first.
  What you no longer need goes to the Trash; nothing is deleted for good.
  **Settings › Scratch folders** lists every chat's folder with its size, and cleanup rules there can clean old or large ones, once a day if you like.
  The rules are off until you choose them.
- **The Work view.**
  The Changes view is now **Work**: it lists open pull requests by teammate, for one chat or for all, with their checks, review and changed lines.
  Where GitHub gives your account its event streams, a push, a review or a finished check shows within seconds.
- **Questions from other chats.**
  Above the message box, a chat also lists what its teammates flagged for you elsewhere; a click opens it there.
  A chat's tab shows a blue dot while something waits for you that can wait.
- **Steer and move on.**
  A message you steer to Claude Code reaches it while it uses a tool.
  **Move to background** now works for a running command of Codex and Grok too, and the teammate gets a turn when the command ends.
- **Local models go further.**
  They plan first when you ask for it, show their steps as a checklist, open the files you attach and use your shared MCP servers.
- **Plans you can read before you approve.**
  A plan that waits for your yes shows as formatted text in its own card, with **Approve plan** and **Keep planning**.
  **Show all** on a long card opens it to at most 24 lines, with its buttons still in view.
- **A teammate hears when its message goes unanswered.**
  When a reply to its message in another chat fails or is stopped, the sender gets a turn that says why.
- **Ads and trackers blocked in the browser.**
  It's on by default.
  A shield in the address field shows how many requests were blocked on the page and turns blocking off for a site.
- **Sent means sent.**
  A message sent while a chat still opens goes once the chat is ready; if it can't go, it's back in the message box and a notice says why.
- **Smaller fixes.**
  A chat's folder menu always shows its main folder first, with its full path.
  An opened step stays in place when the reply's next step joins its row, and a narrow chat shows the whole time a reply is working.
  A web page that sets no background stands on white in dark mode.
  Claude Code uses a changed saved value from the next message on, and a background command that ended says why.
  The first message after a restart no longer fails when the restart stopped background commands of Claude Code.
  A moved file is one row among a reply's changed files, and copied messages no longer hold the names of icons.
  On some Windows computers the first message after a start no longer waits half a minute for the models.

## 0.0.34

*December 22, 2026*

Every reply's answer stays in view, permission requests are quicker to answer, and a teammate keeps the model you picked.

- **Every answer stays in view.**
  **Show only a reply's last text** is now on by default, unless you turned it off, and every finished reply under one name keeps its last text.
  Only its steps and earlier texts fold under the name row.
  To see every text in its place, turn it off under Settings › TeamRun › Chat details.
- **Clearer names and times.**
  Replies that other chats woke stay under one name while their background tasks run, with one count of the running tasks.
  A name row says "Working for" until all its work ends, and a line of another teammate's work says whose it is, such as **Lead worked for 40s**.
- **Permission requests in a manager's chat.**
  A teammate's waiting command shows on up to four lines, so you can allow most commands without opening the card.
  Requests you answered fold into one quiet line.
- **A picked model stays.**
  A teammate set to Opus 5.5 stays on Opus 5.5 when an update brings a newer Opus; only Default model follows the newest.
  **Edit teammate** names each chat that keeps its own model, effort, speed or permission mode.
- **Steps per reply.**
  Settings › TeamRun › Replies sets how many steps one Claude reply may take, or **Unlimited**.
  It starts at 400, and a reply that reaches it says so.
- **Open pull requests beside each teammate.**
  A number shows how many pull requests a teammate has open and whether a check fails; point at it to see each one.
- **Calmer animations.**
  The pulsing dots and the spinner take less work from your computer while teammates work.
- **Smaller fixes.**
  An Enter pressed while TeamRun reads the models now sends the message.
  Rewind and Copy of a message you steer into a running reply stand under its box, not over its text.
  Attaching a folder no longer waits for another chat's reply there, and a command with many spaces no longer holds up every chat.

## 0.0.33

*December 20, 2026*

A calmer chat: short answers stay in place, Stop agents really stops, and background work comes back in one turn.

- **Short answers stay in place.**
  While a reply works and has written nothing yet, its row is already as tall as the first line of its text, so the end of the chat no longer jumps when a short answer arrives or when the reply ends.
- **Stop agents stops every reply.**
  Ctrl+Shift+Period and the command now end every running reply in every chat, also one that waits for a permission, an answer or its turn.
  Until you choose **Resume**, only a message you send starts a reply; work that ended meanwhile waits above the message box, marked **Waits for Resume**.
- **Finished background work in one turn.**
  When several background commands and sub-agents end while a teammate is busy, it gets them all in one turn, and the chat shows them in one line that counts the failed ones.
- **Lines say when they still work.**
  A line of messages from other chats says "working for" until all its replies end, and the name row counts only what is folded under it.
- **Fewer stale notices.**
  A reply no longer shows **Couldn't send a message** when a later step sent to the same chat, and an idle chat that compacts no longer wakes the teammate that talked to it.
- **Local models go further.**
  A Local models reply goes on past 24 steps, offers the thinking levels its server names, and names a chat in time even with a slow thinking model.
- **Antigravity gets extra folders.**
  Antigravity teammates now get a chat's extra folders.
  Its tools can still read and write outside them without asking, so removing a folder doesn't reliably take access away.

## 0.0.32

*December 20, 2026*

A chat that's easier to read: one answer under each name, steps that say what they did, and lines that open the same way everywhere.

- **One answer under a name.**
  With **Show only a reply's last text** on, everything under one name shows its last text alone.
  The rest folds under the name row, such as "Worked for 21s · 8 background commands", and opening it shows the reply as it happened, with its texts and steps in their places.
- **Steps say what they did.**
  A single step shows its own title, such as "Run the tests", instead of "Ran 1 command", and opens straight to its input and output.
  A step you open stays open, and one you close stays closed.
- **Running work keeps its place.**
  The green dot looks the same everywhere, and the count of running work, such as **1 task running**, stays at the end of its row and opens the panel that lists it.
- **Lines open the same way.**
  The output of a background command, a sub-agent's answer and a step share one look, and you can click a line's words, not only its arrow.
- **The files card is easier to read.**
  The lines added and removed stand in columns, and a picture or a moved file says only **Added** or **Moved**.
- **Screenshots at their real size.**
  A screenshot from a high-resolution display no longer shows twice as large.
- **Antigravity's models and limits.**
  Its models are listed as soon as you sign in, and its row shows the five-hour and weekly limits.
  A used-up limit now says so, with its reset time.
- **A new key for Stop agents.**
  It's now **Ctrl+Shift+Period** on every system, so showing hidden files in Finder no longer takes TeamRun's tools away from your agents.
- **Messages to a busy Claude Code teammate.**
  One sent while it handles a background command no longer shows as failed when Claude Code has it.
- **Scrolling stays where you put it.**
  A jump in a long chat ends at its message and shows it sooner, and what you read stays in place while older messages load.
- **A request you open stays open.**
  A teammate's request that you open in its manager's chat no longer closes by itself when you scroll away or leave the chat.

## 0.0.31

*December 18, 2026*

A calmer chat: one line for work that isn't for you, one name for replies in a row, and lighter cards.

- **One line for work between your messages.**
  Messages from other chats, the replies to them and background commands fold into one line, such as "3 messages from Carol, Dan · 2 sent · worked for 21s · 11:36–11:39 AM".
  While a reply works in it, the line says what it does and has its **Stop**.
  A reply leaves the line only when it has something for you, such as a last text, a question, an error, a page or a picture.
  Opening the line lists every message and command in it, and each opens to its steps.
- **One name for replies in a row.**
  A teammate's replies in a row stand under one name, with one time, one "Worked for" and one **Stop** for all of them.
  **Copy** and **Show stats** are beside that time and take all of the replies.
- **Each request or error said once.**
  A reply's time follows the teammate's name, and the name row no longer repeats what the card or the red error under it says.
- **Lighter cards.**
  A page is one line with its title as a link, a reply's pictures sit side by side when they fit, and a plan opens by itself while it waits for your approval.
- **The message box says who you're writing to.**
  The picker follows the teammates you mention, and you can open each one's model and permissions.
  While a reply runs, the send button says what it does: **Steer**, **Queue** or **Stop and send**.
- **Waiting messages look like messages.**
  A message waiting its turn shows as yours, above the message box, with **Waiting** under it.
- **Fewer settings.**
  **Why a reply started** and the two settings for grouping messages from and to other chats are gone.
  Such messages now always fold into the line.
- **The history stays where you read.**
  A fast scroll up no longer makes the messages in view jump when earlier ones load, and messages already loaded show at once while the ones around them are read.

## 0.0.30

*December 16, 2026*

A smaller database, a message box that takes text at once, and a Stop that keeps your message.

- **A smaller database.**
  TeamRun no longer keeps a second copy of every message.
  After the update it removes the copies it already had in the background, then gives the space back to your disk.
  With a very large database this can take hours: a 13.7 GB test database took about two hours and ended at 7.2 GB.
  You can keep working meanwhile, and close TeamRun at any time: it carries on at the next start.
- **Type as soon as a chat opens.**
  The message box takes text at once, also while a long chat still loads.
  What you typed stays when you close a tab, leave a chat or a save fails, and two windows can change the same unsent message.
- **Answer a waiting teammate from its manager's chat.**
  Under the line saying a teammate waits for you, each of its requests has a row with **Allow**, **Review** or **Answer**.
  The tray menu also starts with the replies that wait for you, and opens their chat.
- **Stop keeps your message.**
  A message whose reply you stop before the teammate got it is no longer counted as sent, so the next reply brings it.
  Stop now stops only the replies that run, and teammates waiting for their turn keep their place.
  If a Claude Code reply hasn't ended 8 seconds after Stop, TeamRun closes Claude Code, which also ends the background tasks it was running.
  It doesn't do that while Claude Code works on another reply that you haven't stopped.
- **Your messages go first.**
  A message you write while a teammate replies is answered right after that reply, before waiting messages from other chats and finished background work.
- **Less typed text in the history.**
  Keys a teammate types into a terminal, a page or an app are stored hidden when TeamRun recognizes the call.
  A new request to type keeps its text only while it waits.
  Requests stored before this version stay as they are, and a call that leaves out a required field can still keep its text.
  Turning a mode down, or turning **Plan first** on, closes the permission requests the new mode refuses.
- **A chat keeps its pull requests.**
  The pull requests of the branches its teammates pushed stay in the Explorer and the Changes view after the clone moves to another branch.
- **Clearer steps and cards.**
  Steps say what they do, such as "Listed the chats" or "Sending a message to Bob", and a request's card shows every input the tool gets.
  A teammate can suggest the answer to its flag, and **Answer** puts it into the message box.
- **Text size grows the whole chat.**
  **Message text size** now also grows steps, names, cards, buttons and the message box.
- **Long chats stay quick.**
  Messages show sooner after a fast scroll, and a long reply with its steps open updates faster.
  Long Codex chats go on past 16 MB of history, and a busy chat keeps its tools after 12 hours.

The first start after the update takes longer, because TeamRun first makes a checked copy of your database.
Please leave TeamRun open until its window shows.

## 0.0.29

*December 15, 2026*

Long chats that scroll at once, a flag for what can wait, and a calmer chat when teammates write to each other.

- **Long chats scroll at once.**
  Drag the scrollbar far through a long chat, and the messages there show in a fraction of a second.
  TeamRun also stays quick while many long replies run, since it saves only the step that changed.
- **For you, no rush.**
  A teammate can put one line in front of you for something that can wait, while it works on.
  A blue dot marks the chat, and the line shows above the message box with **Answer** and **Done**.
- **Names start only who is addressed.**
  When a teammate writes to another chat, only the teammates named at the start of the message or of a line answer there.
  A name in the middle of a sentence no longer pulls a teammate into the chat.
- **A calmer chat between teammates.**
  Messages a teammate sends to other chats in a row fold into one line, and each shows once.
  Replies in a row under one name share one footer, with one **Copy** and one **Show stats**.
  Steps, notes and times are a lighter gray than the text written for you.
- **More texts to edit.**
  **Settings › Instructions** now also lists the wake, handover and compaction texts, and the other texts TeamRun adds for a teammate.
- **No message lost, and no freeze.**
  A message sent while a reply runs stays in the queue until it's in the chat, also with a full disk.
  Two cases in which TeamRun stopped answering until a restart are fixed, and a step with a very deep input no longer locks its chat.
- **From a reply to its running tasks.**
  Choose the count in a reply's header, such as `1 task running`, to open Background tasks at that reply's tasks.
- **Staging one line in the Git view.**
  A line staged alone lands where the file has it, and a file deep in the tree keeps its counts inside its row.

The first start after the update takes longer, because TeamRun first makes a checked copy of your database.
Please leave TeamRun open until its window shows.

## 0.0.28

*December 14, 2026*

A much smaller database, a chat that stays in place while teammates work, and a Git view that marks the open file.

- **A smaller database.**
  TeamRun keeps only the latest copy of each changed message for sync, instead of a whole copy for every change.
  The first start after the update takes longer, because TeamRun first makes a checked copy of your database: about a minute for 13 GB on our test Mac, and several minutes on a slower disk.
  Please leave TeamRun open until its window shows.
  The file then shrinks in the background.
- **A working reply always says so.**
  The status dot, "Working for" and Stop stay together on one line while any reply of a message runs.
  Replies that share the line also share its Stop.
- **Empty texts stay out of the chat.**
  A text you list in **Settings › TeamRun › Treat as an empty reply** no longer shows after a teammate's steps either.
  A reply to your own message always keeps its text.
- **Who waits for you.**
  When a teammate waits for your answer, its manager's chat says so and opens the right chat.
- **Pictures from a chat's other folders.**
  A reply shows pictures from the chat's scratch folder and its extra folders, and names one that it can't show.
- **The rest of a long message.**
  A very long message, output or diff, and a picture cut from a reply, now loads its rest when you look at it, and says so when it can't.
- **The open file in the Git view.**
  The row of the file whose diff is in front is marked, the buttons' tooltips are short, and staging one change keeps its lines in order.
- **Long chats stay light.**
  Long replies and long command outputs take less memory, and TeamRun starts without reading every saved message.

## 0.0.27

*December 13, 2026*

Background commands without a card in the modes that ask for nothing, and a shorter chat when many teammates write to each other.

- **Background commands follow the teammate's mode.**
  In a mode that asks for nothing, a teammate starts a background command without a card.
  In every other mode the card still names the command, its folder and what it's for.
- **A shorter chat between teammates.**
  Two or more messages from other chats in a row fold into one line that opens to all of them, and a reply to them that says nothing becomes a check on the message's line.
  A teammate that answers several in a row shows its name once.
  Choose more texts that count as empty, such as a single period, in **Settings › TeamRun › Treat as an empty reply**.
- **Quieter steps.**
  The rows of a reply's open steps have the size of the chat's other muted lines, and the step running now keeps its place when it ends.
- **Pictures in a page.**
  A page shows the pictures it names by a path from its file.
- **Faster scrolling back.**
  Each step back through a large chat reads only about as much of it as it shows.

## 0.0.26

*December 13, 2026*

A chat that stays still, a teammate as a sub-agent, Codex and Pi on your own API keys, any context size, background commands that ask first, Plan first that holds everywhere, and more.

- **A chat that stays still.**
  With **Messages from other chats** set to Open, a chat no longer jumps up and down, or shakes its scrollbar, as it opens and scrolls.
- **A teammate as a sub-agent.**
  A teammate can hand part of its work to another teammate of the chat, on that teammate's own provider, model and role, and gets its answer back.
  The helper never runs in a mode above the one that started it, and its row says when its mode was lowered.
- **Codex and Pi on your own API keys.**
  Choose a key from **Settings › API keys** instead of a sign-in: an OpenAI key for Codex, an Anthropic or OpenAI key for Pi.
  The commands, hooks and MCP servers Codex starts never see the key, and Pi's own files never hold it.
- **Any context size.**
  When a provider doesn't report how much context a model takes, TeamRun sets no limit of its own, so you can choose 400K or more.
- **Background commands ask first.**
  Before a teammate starts a background command, a card names the command, its folder and what it's for, in every mode.
  The Background tasks panel names each task by what it's for.
- **Plan first holds everywhere.**
  Turning Plan first on during a reply stops its helpers that could change files, and stops a reply that can't switch to planning.
  It also holds for a reply still waiting to start, for a task Grok wakes a chat with, and for a teammate handed work by another reply.
  Once you approve a plan, the helpers the reply starts after that work in its own mode again.
- **A failed reply offers a way on.**
  A reply that fails twice in the same session says why and offers **Start a new session**.
- **Sustain keeps a teammate's mode.**
  A teammate moved to another provider when its usage runs out runs there with the same authority or less, never more.
- **Only the pictures a reply chose to show.**
  Under a reply, only the images it wrote or linked show, at most four, so switching a branch no longer fills the chat with pictures.
- **A clearer Git view.**
  A diff's header shows the file's whole path; choose a folder to show it in the system's file manager.
  Staging a file no longer scrolls the pane, rows no longer show a tooltip that takes the next row's click, and staging in a large repository is faster.
- **A safer Windows app.**
  TeamRun ships cross-spawn 7.1.2, which fixes a critical flaw in how that library starts batch files.
- **Fixes.**
  A page loads its styles and fonts from the CDNs its instructions name, a long diff that can't load its rest says so with Retry, a reply's relative links open files in a chat's extra folders, a reply with no text no longer shows Copy, files in a repository cloned during a reply stay out of its edited files, a Codex wake that fails at its end stops waiting, a Claude Code wake TeamRun refuses can't call a tool first, Claude Code and Pi start faster with an API key, and the new-tab button in the title bar takes clicks on macOS.

## 0.0.25

*December 13, 2026*

Settings › Instructions, colours for units, a calmer chat, replies from other chats folded under a From line, wakes that keep to what their chat may use, every stored Claude key hidden, and more.

- **Settings › Instructions.**
  See the texts TeamRun adds to what each teammate receives, and when each is sent.
  Edit a text for every teammate, or reset it.
  When a new version changes a text you edited, its row says **default changed** and shows both, so you can keep yours or take the new one.
- **Colours for units.**
  Each unit type has a colour, and a unit takes it unless you give the unit its own in the unit editor's **Color** row.
  Messages moving in the organization take the colour of the unit they come from.
- **A calmer chat.**
  Messages use line height 1.5, with one even gap between a message's name, its text and its muted lines, and icons are drawn lighter.
  A reply from another chat folds to one muted line, such as **From Bob · Operations ›**, that opens in place.
  With Show only a reply's last text on, a finished reply keeps its **Worked for** line at its top.
  Opening a reply's Plan card shows the plan in place.
- **Background work after a reply.**
  A reply counts its Claude Code agents still running in the background, such as `1 task, 2 agents running`, and once they end says how long the work went on.
- **Tidier organization cards.**
  A chat's name stays on one line, the last message shows as plain text, and the files line folds into a count and the first two names.
- **A file's menu on its chip everywhere.**
  Right-click a file's chip in the Activity panel, or in a wake line, for **Open** and the system's folder item.
- **Wakes keep to what their chat may use.**
  A reply that a finished background task starts runs in the chat's current mode, and stops before any tool runs if the chat may no longer use the servers or account its session had.
- **Claude keys stay hidden.**
  Claude Code's replies and compaction summaries hide every Anthropic API key TeamRun keeps, and a removed key stays hidden too.
  On Linux and macOS, Claude Code gets its API key once when it starts, so the commands it runs can't ask for it again.
- **A teammate's send goes only where you allowed it.**
  If the chat, folder, provider, account, mode or message changes after you allow a teammate's message, a new card asks you again.
- **Fixes.**
  Codex starts again after a message-size failure and runs turns on a model server, Claude Code background tasks keep their output in the chat that started them, a stopped Claude Code reply keeps its last word, long messages from other chats can retry loading, a folder's checkpoint watcher stops with its last chat, and in the Git view a new or deleted file's diff shows its one side at once and a running check shows a spinner.

## 0.0.24

*December 12, 2026*

Moving a running command to the background, reply steps in words, denser trees, answers from other chats folded under a line, commands an added ACP agent runs waiting for you, cards for GitHub Actions runs and commits, and more.

- **Move a command to the background.**
  On Claude Code, a command that holds up a reply shows Move to background under its step, as Ctrl+B does in Claude Code.
  The reply carries on, the command shows in Background tasks, and the teammate is woken when it ends.
- **Reply steps in words.**
  A reply's steps say what the teammate is doing, such as "Read index.ts"; open a step to see the command and its output.
- **Denser trees.**
  The Explorer's organizations, teammates, projects and chats sit closer together, so about 15% more rows fit in the same height.
- **Messages from other chats fold under a line.**
  A message a teammate sends from another chat, and an answer that comes back from one, fold to a line naming the sender and the place, such as **Bob · Operations ›**.
  An answer TeamRun sends back to the teammate who asked folds into a Reply to line.
  Open the line to read the message, or select the place to go to that chat.
- **An added ACP agent's commands wait for you.**
  A command an added ACP agent runs in TeamRun's terminal asks on its own Run a command card, which shows the command, its folder and its environment variables, unless a permission card you approved named that command in that folder.
- **Cards for GitHub Actions runs and commits.**
  A link to a run, one of its jobs, or a commit shows as a chip, and its card shows the run's workflow, conclusion, duration and branch, or the commit's message, author and lines changed.
- **A warning on Codex's Persistent effort.**
  The effort menus note that Codex's Persistent level can run for hours and use much more of your plan.
- **Fixes.**
  Reset token now refuses messages the old token sent that hadn't reached a teammate yet, a teammate waiting for another chat's replies is woken only once that chat's background work has ended, a failed background task follows Open failed steps, the last row of a chat sits 1rem above the message box, and on Windows the first big chat after launch lays out faster.

## 0.0.23

*December 11, 2026*

A redesigned chat, pull requests in the Explorer and a new Changes view, cards for files in a chat's folder, teammates' status dots in place of spinners, panning a canvas by dragging, sub-agents that can't start sub-agents of their own, and more.

- **A redesigned chat.**
  Messages line up with the composer, with each sender's avatar in the margin on a wide window, and your own messages stay on the right in their bubble.
  A message's tools, such as Copy, Stop and how long a reply worked, sit in a footer line under it that shows on hover and focus, so nothing moves when it shows.
  Messages from other chats look like any teammate's message, with where they came from and a button that opens that chat.
  A sender's messages group under one avatar and name within 10 minutes; Settings › TeamRun › Chat details sets that time and can show every footer always.
- **Pull requests in the Explorer and the Changes view.**
  A chat's row in the Explorer and the Organization tree shows an icon for each state of the pull requests the chat opened or worked on, and resting the pointer on it shows each one's card.
  The new Changes view on the right lists the shown chat's pull requests with their checks, review and lines changed, and each repository's uncommitted lines.
  The view at the bottom that lists a chat's edited files is now named Edited files.
- **Cards for files.**
  A reply's link to a file in the chat's folders shows as a chip with the file's folder and name, and its card shows when the file last changed and its first lines.
  The card opens the file in its app, and its folder's name shows the folder in the file manager.
- **Status dots instead of spinners.**
  A chat's tab, its "Working for…" line, its row in Projects and Chats, a running sub-agent and an Organization card show the teammate's status dot, which pulses green while it works and turns amber while a reply waits for your approval.
- **Drag a canvas to pan it.**
  Drag a canvas's background, margins or an artboard's title, hold Space and drag anywhere, or drag with the middle button.
- **Sub-agents can't start sub-agents of their own.**
  A sub-agent runs with its provider's own tools that start agents turned off, on Claude, Codex, Grok, OpenCode and Copilot.
  On Antigravity, Cursor and an ACP agent you added, which can't turn them off for one turn, TeamRun refuses to start a sub-agent and says why.
- **TeamRun compacts Claude Code on small model servers.**
  Claude Code on a model server whose context length is under 100,000 tokens, which Claude Code never compacts itself, is compacted by TeamRun near that length.
- **Fixes.**
  On Windows, local models start without a slow search of the PowerShell modules, stopping a local model's command ends everything it started, a message that's only a link no longer opens a second copy of its card, and adding a waiting message from the command line no longer fails on a long text.

## 0.0.22

*December 11, 2026*

Chat messages grouped under one avatar, cards for linked pull requests and issues, teammates on a model server of your own, sessions TeamRun compacts itself, a teammate's model and effort for one chat, a computer that stays awake while teammates reply, permission cards that show what runs and why, and more.

- **Grouped chat messages.**
  A chat message's avatar sits in a gutter beside its text, with the sender's name, place and time on one line above it.
  Messages in a row from the same sender, on the same day and at most 5 minutes apart, share one avatar and name line, and each shows its time in the gutter on hover.
- **Link cards.**
  A message that is only a link to a GitHub pull request or issue shows the item's card under it: its state, place, title and author, and its changes or comments.
  A chat with no folder now shows link chips too, for links that name their repository, such as `owner/repo#12`.
- **Local model servers.**
  Add a Local models provider with a model server's address, such as Ollama or LM Studio on this computer or your network, and its teammates chat with that server's models.
  TeamRun checks that the server answers, lists its models with the context each runs, and warns when an `http://` address on the network sends chats unencrypted.
  A Claude Code or Codex provider can also run on such a server's models: give it the server's address, or leave it empty to keep your own sign-in.
- **Antigravity runs as Google's Antigravity CLI.**
  TeamRun runs Google's Antigravity CLI as `agy acp`, unchanged, and works with 1.5.28 or newer; your own `agy` comes first when it is new enough.
  Its modes are the CLI's own, so Plan mode works, its model offers the thinking levels Low, Medium, High and Extra, and its questions and sub-agents show as TeamRun's cards and rows.
  TeamRun never reads Antigravity's sign-in, and since every Antigravity profile shares it, TeamRun takes one Antigravity provider per computer.
- **TeamRun compacts local sessions.**
  When a Local models teammate's context nears its model's context length, and on `/compact`, TeamRun asks the model for a summary of the chat so far and keeps it with the latest turns.
  A line shows where the compaction happened, with the summary.
- **A teammate's model and effort for one chat.**
  Model and effort in a member's menu sets the model, effort and speed that teammate uses in this chat, and Use own model and effort clears them.
  The history says who set what.
- **Prevent sleeping.**
  While any teammate is replying, TeamRun keeps the computer from going to sleep on its own, and lets it sleep again once the last reply ends.
  Turn it off with Prevent sleeping under Replies in TeamRun's settings; closing the lid still puts the computer to sleep.
- **Permission cards show what runs, and why.**
  A card shows a cut command's whole text, a tool's input values with a mark where they are cut, and hidden, direction-changing and other invisible characters as escapes or code points.
  When Claude Code says why it asks, the card shows a "Why you're asked" line.
  A hand-off, or a message from another chat, that starts a teammate in a mode allowing more than the sender's asks you first and names both modes.
  A secret a tool call carries is stored masked, and so are the keys typed into a terminal that waits for a password.
- **Messages from the command line.**
  A `teamrun send` without a teammate's sender token is marked as from the command line, not as yours.
  Before such a message starts a teammate in a mode that allows more than read-only, TeamRun asks you.
- **Reset session holds.**
  After Reset session or `/reset`, a teammate no longer gets back what it remembered from before the reset, even across a usage hand-off or a turn on another provider.
- **GitHub with several accounts.**
  A turn signs in to GitHub's shared MCP server with the account that reaches the repository in its working folder, and asks you the first time it would use an account other than the first.
- **Git and checkpoints keep out of your home folder.**
  Git's Add repositories no longer walks into protected folders such as Desktop, Documents and Downloads on macOS, and Git never watches a worktree that is the home folder or holds it.
  Checkpoints doesn't cover the home folder or a folder above it, and a reply there says so rather than that a checkpoint failed.
  A rewind's preview of a whole project comes much sooner in a large folder.
- **Long chats open sooner.**
  A chat of thousands of replies shows its first rows a third to two thirds of a second sooner.
- **Claude Code's retries show.**
  While Claude Code retries after a rate limit or a lost connection, the reply reads "Retrying (2 of 10)…" with the reason, and an API key Anthropic refuses fails at once with a pointer to Settings › API keys.
- **Canvas zoom and focus.**
  The canvas tab zooms to 25%, 50%, 100% or 200%, fits the whole canvas, and focuses one artboard at a time.
- **Smaller changes and fixes.**
  Forgetting a project also deletes its checkpoints.
  Claude Code's edits show their real line numbers.
  `/compact` compacts Antigravity and fx sessions.
  Creating or changing a teammate refuses a model or effort its provider doesn't offer, and names the ones it does.
  Organization chats name the teammate's place, such as "FLAKES · Operations".
  A wide unit's members are all joined to it on the organization chart, and chats of a deleted unit or a removed teammate show at once under their new place.
  A message a teammate sends to its own chat shows open, and one whose send failed no longer shows as sent.
  A reply a background task woke reads "Working for" while it runs.
  Renaming a teammate renames its Organization chats too.
  A teammate attaching a folder while a turn runs there is refused before you're asked, rather than after.
  TeamRun ships Noldova Desktop 0.0.43, ui-components 0.0.73, Git 0.0.40, Checkpoints 0.0.19 and Terminal 0.0.24.

## 0.0.21

*December 10, 2026*

Replies that no longer wait behind one asking you a question, a canvas tab for a teammate's canvases, API keys kept in the system's secret store, very large replies that open at once, tighter limits on what providers and teammates can see, and more.

- **One question no longer holds up a chat.**
  While a teammate's reply waits for your answer, the other teammates' replies queued behind it in that chat start instead of waiting.
  The waiting reply says "Later replies went ahead while this one waited for your answer.", and that teammate's own later replies still wait for it.
  In an organization, when a report's reply waits for you, its manager's Organization chat names the chat that waits.
- **A canvas in its own tab.**
  A canvas a teammate makes opens in its own tab, with each artboard of its first page shown in place, and it reloads as the teammate changes it.
- **API keys.**
  Settings › API keys keeps API keys by vendor in the system's secret store, shown only masked.
  A Claude Code provider can sign in with one of its vendor's keys, handed only to Claude Code on request and never put in its environment, so the commands, hooks and MCP servers it starts don't get it.
  Providers shows the key a provider runs on, and its sign-in check says when the key can't be read.
- **Very large replies open at once.**
  A reply too large to send at once arrives with its latest steps, so its answer shows as soon as its chat opens, and its earlier steps follow.
- **Fewer macOS folder prompts.**
  Grok, OpenCode, Muse, fx and the ACP catalog agents no longer start in your home folder, so macOS stops asking whether TeamRun may access Desktop, Documents or Downloads.
- **Teammates ask before they change folders or providers.**
  A teammate opening a project or moving a chat to a project now asks you first, and the card names the folder.
  Moving a teammate to another provider always asks, even in a mode that asks for nothing.
  Updating a teammate with its own provider no longer puts its permission mode back to the default; a move to another provider still does, and its permission card says so.
- **Tighter limits on what providers and teammates see.**
  Pi's shell, the commands it runs and your own Pi MCP servers no longer find the token for TeamRun's tools, so they can't call those tools past Pi's approval.
  Antigravity no longer gets variables such as `DB_PASS`, `SESSION_COOKIE` or another provider's settings from your environment.
  A teammate's list of teammates shows units and managers only in the organizations it's placed in.
- **Organizations.**
  A lead's place lists the units under it, with each unit's leader or none, and names the unit a direct report comes through.
  A teammate can remove another, idle teammate from its own chat while its own reply runs.
  A unit's Delete button names the unit, such as "Delete DEVS".
- **Usage hand-offs need readable limits.**
  Saving a teammate's usage hand-offs is refused when its account's limits can't be read, as a change of its account or model already was.
- **Smaller fixes.**
  A teammate's terminal steps name the terminal as its tab does, rather than the console's title on Windows.
  In the Explorer, the first section header is spaced as evenly as the rows.

## 0.0.20

*December 10, 2026*

A session reset for a teammate, Claude memory that follows the teammate, chatting from the command line, a teammate's own terminal without asking, a Git view that folds its groups and acts on them whole, large chats that open at once, and more.

- **Reset a teammate's session.**
  `/reset` in the composer, or Reset session in a member's menu or on the default teammate's avatar, starts that teammate's session in the chat afresh, and a divider in the history marks where.
  A teammate can reset its own session, or ask you to reset another's.
- **Claude memory follows the teammate.**
  Settings › TeamRun › Teammates and providers chooses where Claude Code keeps a teammate's memory.
  Follow the teammate, the default, keeps it in the teammate's own folder whichever Claude provider runs it, so a teammate moved to another provider still finds it; The usual folder keeps it in `~/.claude`, shared with your own Claude Code.
  The first time, the memory the teammate already had is copied in, and nothing is moved or deleted.
- **Chat from the command line.**
  `teamrun chat <chatId>` sends each line you type to the chat and prints each reply as it streams, and Ctrl+C stops it.
- **Install from a provider's row.**
  A provider that isn't installed offers Install on its own row, with its progress on the kind's heading, and then Sign in.
  Settings › TeamRun › Abilities shows where a provider's answer differs on your platform, and Add provider offers a second Cursor or Muse provider only where it works.
- **A teammate's own terminal, without asking.**
  In a mode that asks for nothing, a teammate runs commands in a terminal it opened inside its chat's folder without asking you.
  Anything else High-risk still asks, with a "Why you're asked" line that says what the mode doesn't cover.
- **Terminals stay where you put them.**
  A chat's terminal moved to another dock is still there when you come back to the chat, a dock you collapsed stays collapsed, and a terminal tab you close doesn't come back.
- **Teammates set up chat folders.**
  A teammate can attach a chat's main folder and add or remove its extra folders, each after you allow it, so a lead can prepare a new report's folders before its first message.
  The card shows the folder as it really is, with links followed, and refuses one that doesn't exist or can't be read before you're asked.
- **Chats placed in an organization.**
  A chat placed under a teammate or a department shows under it in the Organizations tree, newest first, and no longer in Chats.
- **A clearer organization chart.**
  A message a lead sends to one of its reports is drawn from the lead's card down to that report.
  A unit with no leader only groups people: its members count as your direct reports, and messages to leaders reach them.
- **Unlimited hand-offs.**
  Settings › TeamRun › Teammate hand-offs offers Unlimited, so a lead and its reports can pass work back and forth with no depth limit; Teammate turns still stops a loop.
- **Messages between chats in one style.**
  A message from another chat, a reply that brings work back, and a message a teammate sends to another chat now share one line that names the teammates and links the chat.
  The new Messages from other chats setting, under Settings › TeamRun › Chat details, shows them folded, the default, or open.
- **Failed steps stay folded.**
  A reply's failed step no longer opens by itself, since a step often fails without a problem, such as a search that finds nothing; its Failed status shows on its line.
  The new Open failed steps setting opens them as before.
- **A lead hears from its report.**
  When a report carries on in a later reply, started by its own background task or sub-agent, its lead is woken with that reply's last text, so a ready pull request or a question no longer waits unseen in the report's chat.
- **Large chats open quickly.**
  A chat with hundreds of long replies opens at once, without waiting several seconds for its Plan tab.
  A very long reply shows at once and reads its rest in the background.
- **Long outputs read to their end.**
  A teammate, or the command line, reads a long command output cut short in a message part by part, from any point, and a 100 MB output reads to its end in seconds.
- **Only a reply's own images.**
  A reply shows only the images it wrote, not older screenshots its commands happen to list.
- **Hidden characters shown on permission cards.**
  A tab, a direction control such as U+202E or another invisible character in a permission card's details shows escaped, as `\t` or `\u{202E}`, so a command reads as it will run.
- **GitHub chips everywhere.**
  Pull request and issue links, `owner/repo#N` and a bare `#N` show as chips in messages from other chats, in sub-agents' results and in thoughts in the Activity view, as in a reply's own text; links and files in the Activity view open too.
- **A Git view that folds its groups.**
  The Staged and Changes groups fold from their headers, which end with Unstage all, Stage all and Discard all for the whole group, even files a long list doesn't show; Discard all asks first and keeps a checkpoint to undo.
  With tens of thousands of changes, the lists show before git has counted their lines, stage and unstage move the rows at once, and a file's diff opens quickly; on Windows, reading the changes is several times faster.
  A long stage shows its progress and can be cancelled between batches, and a commit the changes moved under says so and keeps its message.
  The branch card gains Open history, Pull, Push and Publish become icon buttons, and the undo list is named Recent actions.
- **Steadier, leaner ACP agents, Codex and Pi.**
  A permission card an ACP agent cancels, such as at its own timeout, goes away, and a noisy command in an ACP agent's terminal no longer slows TeamRun.
  A long chat with Pi no longer grows TeamRun's memory turn by turn, and a Codex or Pi that writes an oversized message is stopped with that reason.
  A Claude chat still starting when TeamRun quits no longer goes on to start Claude Code.
- **Code block runs follow the chat's folder.**
  After a chat moves or its folder changes, the next Run of a reply's code block runs in the chat's current folder.

## 0.0.19

*December 7, 2026*

Azure DevOps beside GitHub, an easier diff document, every change in the Git view, actions on a whole folder, a steadier repository picker, links you follow in the browser, a Git pane that opens where the chat worked, one menu for a chat's folders, a Working line at a reply's end, cut lists that load back whole, checkpoints that give up on a drive that stops answering, and quicker commands on Linux.

- **Azure DevOps beside GitHub.**
  Settings › Accounts and hosts offers Azure DevOps, with a sign-in by Microsoft account or by personal access token.
  A repository on Azure DevOps shows its branch's pull request and checks, the pull request's page and your work items.
- **An easier diff document.**
  The diff a changed file opens is easier to read, with its change actions in the gutter.
  In the Git view, the control the keyboard is on shows an outline.
  Every diff marks a changed line by its number's color and a stripe at its start, in place of a + or − sign, and a fold reads "Show n unchanged lines".
- **Every change in the Git view.**
  The Git view lists every change, however many, not only the first 10,000, and stage, unstage and discard take any number of them.
- **Actions on a whole folder.**
  In the Git view, a folder row offers Discard and Stage in Changes, and Unstage in Staged, for every file under it; Discard asks first.
- **A steadier repository picker.**
  The repository picker stays where it is when you open a file's diff, so the view doesn't jump.
  Its list shows each repository's full path, and when two repositories share a name, the closed picker shows a hint after the branch to tell them apart.
- **Links you follow in the browser.**
  Your own click on a link to a site the workspace doesn't allow opens it, as in any browser, and the site joins the workspace; a middle, Ctrl or Cmd click opens it in a tab behind the page.
  A teammate's clicks stay limited to the workspace's sites.
- **The Git pane opens where the chat worked.**
  With no repository picked, a chat's Git pane opens on the repository its replies changed last.
- **One menu for a chat's folders.**
  A chat's folder button opens one menu with its main folder and its extra folders, each with its full path, so two folders of one name tell apart.
- **The Working line at a reply's end.**
  With Show only a reply's last text off, a running reply's Working line and live step sit at its end, under what it wrote so far.
- **Cut lists load back whole.**
  A step's long list or many fields, cut to fit the page, now load back whole when you open its card.
- **Checkpoints give up on a drive that stops answering.**
  Checkpoints and rewinds of a folder on a drive that stops answering, such as a hung network drive, give up after a minute instead of holding the folder.
- **Menus.**
  A menu row with a description keeps its value, shortcut, check mark and arrow on the label's line.
- **Quicker commands on Linux.**
  A program TeamRun starts no longer waits for the disk to record it, so short commands finish sooner.

## 0.0.18

*December 6, 2026*

Very large chats and replies load, replies keep their texts in place, deleting gives the space back, the Git pane follows every repository a chat works in, and plans fold.

- **Very large chats load.**
  A reply of thousands of steps, a step with very many fields, a very large file waiting for approval, many large images and many long waiting messages no longer stop a chat or the window from loading.
  A long text, plan or diff says how much of it shows and loads the rest, and Copy copies a long text whole.
- **Deleting gives the space back.**
  Deleting a chat, messages, a project or an organization, or rewinding a chat, removes its content from TeamRun's data and gives the space back to the disk.
- **The Git pane follows the chat.**
  A chat's Git pane offers every repository the chat works in, in a picker, and keeps your choice for each chat.
- **Replies keep their texts in place.**
  A reply folds only its runs of steps, so an answer written early in a reply stays where it was written.
  To fold a finished reply to its last text as before, turn on Show only a reply's last text under Settings › TeamRun › Chat details.
  A reply a background task wakes joins the reply it continues from its first moment, so the page no longer jumps when that task ends.
- **Leads hear back.**
  A teammate that hands work to one of its direct reports is always woken with the replies' last text once they end.
- **Plans fold.**
  Each plan in the Plans view folds to its header, and a finished plan folds by itself unless you opened it.
- **Faster checkpoints.**
  A checkpoint after many changes in a large folder reads only what changed.
  When a folder is too large to checkpoint, a card says why, once per chat, with a link to turn on Follow .gitignore files.
- **Clearer chats.**
  A chat's automatic title is in its first message's language.
  The Projects list marks a chat whose attached folder is missing, and a chat's header keeps warning of a missing extra folder.
  A chat you select is the one the top bar's commands act on at once, even while its messages still load.
- **Safer attachments.**
  TeamRun no longer clears or writes attachments through a link to a network share or a device, and says so when such a link refuses a file.

## 0.0.17

*December 6, 2026*

Long chats open again, and large pastes become files.

- **Long chats open.**
  Every chat opens however large: very long values show a preview and load the rest as you need it, and a long tool output shows its first 4 MB with a line saying how much of it is shown.
- **Large pastes become files.**
  A paste over 256 KB is attached to your message as a text file instead of filling the composer.

## 0.0.16

*December 6, 2026*

Extra folders and a scratch folder for each chat, teammates that shape their organizations, a new default layout, Git diffs you edit and stage, and calmer replies.

- **More folders for a chat.**
  Add extra folders beside a chat's main folder, such as a clone next to it, from the chat's menu or its header's folder button; teammates read and edit there as in the main folder.
  Each chat also has its own scratch folder outside your folders, for the scripts and notes a teammate makes for itself.
- **Teammates and organizations.**
  Teammates can create, rename, move and delete organizations and departments and place teammates in them, asking you first, and read an organization whole.
  Drag organizations, departments and teammates to a new place in the left menu, and show or hide the chat in the Organization view.
- **A new default layout.**
  A fresh install and Reset the layout put Git beside Explorer on the left and start the bottom dock collapsed to its icons; a layout you changed stays as you left it.
- **Git diffs you edit and stage.**
  Clicking a changed file opens its diff as a document, where you edit the file and stage, unstage or revert each change.
  Changed files start as a tree.
- **Calmer replies.**
  A reply's header names only the teammate, with the provider in its tooltip, and a reply a background task wakes continues the teammate's message.
  A working reply folds its narration into its steps, background tasks are compact rows, and the new Chat details settings choose the live step, why a reply started and token counts.
- **Colored output.**
  A command that prints one file, and a file a teammate reads, show their output in the file's language's colors.
- **Steadier work.**
  The question before quitting or updating also names background tasks, sub-agents, checkpoints being saved, Git writes and terminal commands still running.
  On Windows, TeamRun run as administrator opens its own window beside yours.
  A teammate's chosen context window applies with Claude even when your Claude Code settings set another.
- **Terminal.**
  fish is integrated, and on macOS and Linux the shell menu offers bash, zsh, fish and pwsh.

## 0.0.15

*December 4, 2026*

Updates for the providers you installed with npm, Antigravity's newest server, faster checkpoints, tidier replies, and the brand's marks on the documentation site.

- **Provider updates.**
  Claude Code, Codex, GitHub Copilot, OpenCode or Pi installed with npm shows a newer version from the npm registry, with Update to install it in the same place.
  Any other provider's heading says how your copy is updated, with Homebrew, winget, npm or its own update command, and refreshing Your providers checks for newer versions too.
- **Antigravity's newest server.**
  TeamRun installs and updates Antigravity's latest server, 1.3.0 or newer, from Google's own release folder.
  When the check can't reach its source, the installed server keeps working and its heading says so.
- **Faster, steadier checkpoints.**
  A large file you didn't touch no longer shows as changed after a reply.
  Checkpoints follow your project's ignore files by default, and taking one is faster.
  If you had turned Follow .gitignore files off and want it off, turn it off again.
- **Tidier replies.**
  A reply's list of the files it changed folds under its summary line, such as "Edited 11 files", until you open it.
  A reply a background task started names the task on one line, such as "Started when the background task Run the probes ended.", with the whole command in a tooltip.
- **The brand everywhere.**
  The documentation site's header and footer marks, favicon and share image are the common Noldova brand's, as the app's icons are.
- **Smoother windows.**
  On macOS, a start after a crash no longer waits on the alert asking to reopen the windows.
  Esc on a toolbar control gives the focus back in one press, and closing a tab puts the focus where it was in the tab that becomes active.
- **Terminal and Git.**
  Ctrl+V pastes in every shell on Windows, Esc restores a maximized dock, and the first terminal on Windows starts sooner.

## 0.0.14

*December 3, 2026*

New icons, a dock you can maximize, terminals in WSL that know their distribution, and Git undos you can cancel.

- **New icons.**
  TeamRun's program, window, dock, About and tray icons are the common Noldova brand's.
  On Windows and Linux the tray shows a white dot for unread replies and a white ring while a teammate runs; on macOS the menu bar shows them on the icon's glyph.
- **A dock you can maximize.**
  Ctrl+Shift+' (Cmd+Shift+' on macOS) maximizes or restores the dock, from the View menu too, and Esc restores it.
  A dock that has never held a tab starts collapsed, and collapsing a dock gives the focus back to where you were.
  Ctrl+F6 brings you back to the element of a region you last had, such as a list row.
- **Terminals in WSL.**
  A WSL terminal suggests commands, folders, files and git branches from the distribution itself, and comes back in the folder it started in.
  The new setting Restore terminals at start keeps the last run's terminals out of the window when you turn it off.
- **Git undos you can cancel.**
  A running undo can be cancelled from the Git view's banner until it starts to change your repository.
  A Git write asked for while another runs says which one is still running.
- **Quicker comparisons.**
  Comparing a checkpoint with your folder walks only what changed since the last whole capture, so it takes a fraction of the time in a large folder.
- **Steadier on macOS.**
  TeamRun no longer quits when it relaunches from its install folder, and a busy Mac no longer waits up to half a minute before the window starts.

## 0.0.13

*December 2, 2026*

Rewinds that say what happened to your files, Git that never waits for good, a tidier layout and steadier sign-outs.

- **Rewinds that tell you.**
  The Rewind dialog says, before it runs, when Restore files would put back the whole folder, and why.
  A rewind says when its files stayed as they were, or came back while its messages were kept.
  A reply before which no checkpoint could be taken says so, and a reply a teammate started itself now takes one.
- **Git that never waits for good.**
  A discard, a stash apply or pop, and their undo wait at most 2 minutes, then say to try again.
  An undo checks only the files it puts back, and says why when it's refused.
  Git's actions report what they refused or what failed as notifications, and a push refused because your branch is behind offers Fetch and Force push.
- **A tidier layout.**
  TeamRun keeps Git's own view and History, so a fresh layout shows Explorer alone on the left and Background tasks, Pages and Git on the right.
  Each dock's tab row has a Maximize button, and Ctrl+F6 (Cmd+F6 on macOS) moves through the window's regions from anywhere.
- **Steadier sign-outs.**
  Signing out of Claude, Grok, Cursor or fx stops the provider's work under that account, so no turn runs on the old sign-in.
  A Codex provider that Edit… points at another folder uses that folder's account for its checks, turns, Sign in and Sign out.
  A sign-in you cancel while its agent starts ends, and the agent stops.
- **Your accounts, kept.**
  A teammate that moved to a fallback account stays there while it has usage left, and says why when it moves off one that is turned off or signed out.
- **Permission requests and plans that reach you.**
  A chat or teammate name with a tab, a line break or a right-to-left mark no longer gets its requests refused, and a site request in an unrestricted mode waits for you.
  A plan waiting for your approval keeps its Approve plan after you scroll a long chat.
- **Licenses.**
  Settings › About has a Show license files link.

## 0.0.12

*November 30, 2026*

Git's actions as commands with keys, tabs that scroll, and a clearer first run.

- **Git, rearranged.**
  Git's Workspaces and Repository views sit on the left after Explorer, and the Commit view sits after Git on the right.
  A file's Stage and Discard buttons show as you point at its row.
  GitHub's sign-in moves to the GitHub card on Settings → Accounts and hosts.
- **Git actions as commands.**
  Fetch, Pull, Push, Stash, Stage all, Commit and New branch are commands: Search finds them, and each can take a key in Settings › Keyboard shortcuts.
  Push is Mod+P, Stash is Mod+Shift+S and New branch is Mod+Shift+N.
- **Tabs that scroll.**
  A row of tabs that doesn't fit scrolls sideways instead of hiding the tabs past its end, and keeps the shown tab whole in view.
- **Quitting, cleanly.**
  Once TeamRun is quitting, no window opens before it exits, whether from the tray, a second start or the macOS Dock.
  F10 and a lone Alt leave alone a key a field has already used.
- **A clearer first run.**
  Add provider and Found on this computer come right after Your providers, so the welcome window shows both without scrolling.
  The Providers tab is called Your first teammate while that step shows, and the side views say No chat open until a chat is shown.

## 0.0.11

*November 28, 2026*

A fix for updating from a version before organizations.

- **Organization, on update.**
  Updating from 0.0.8 or earlier no longer makes an organization with every teammate placed under you.
  An organization is made only for the departments you already had, and every other teammate joins none, as on a new install, which now starts with no organization.

## 0.0.10

*November 27, 2026*

Teammates know who reports to them, plus fixes for Claude Code and for adding providers.

- **Teammates know their reports.**
  In an organization, a teammate is told who reports to it: each teammate it manages, with the unit that one leads, or that no one does.
  When it lists its teammates, it sees each one’s unit and manager.
- **Claude Code, smoother.**
  Changing a chat’s model no longer starts a second Claude Code in that chat, and quitting closes all Claude Code chats at once.
- **Adding a provider.**
  Cancel during an install no longer adds the provider once the install ends, pressing Add or Try again twice installs it once, and an install that doesn’t finish says why.
- **Pages in view.**
  On a fresh install, or after Reset the layout, Pages comes second in the right dock, so it shows at the default window size.
  Git moves to third.

## 0.0.9

*November 24, 2026*

Organization: your whole team on one canvas, and you lead it from there.

- **Organization.**
  **Show organization**, in the View menu, opens your team as a tree on a canvas you pan, zoom and fit: you at the top, then each unit with its leader and members, nested as deep as you need.
- **Lead from the tree.**
  Under **To**, choose one teammate or a whole unit, and send one message.
  Each member answers in its own Organization chat, with its own settings, and you see how each reply is going.
  A message to several teammates says how many it goes to before it’s sent, and **Stop** beside Send stops all of it.
- **Shape it your way.**
  **Edit structure** adds, renames, moves and deletes units, and adds, moves and takes teammates out of the organization, from a menu or by dragging.
  Each organization has its own unit types, such as Team or Department, each with a name, an icon and a color.
- **Several organizations.**
  The Explorer lists each organization with its units and teammates.
  “+” makes a new one, and each can have a default folder for its chats.
- **See messages move.**
  The tree shows each message flowing along its lines, then a glow on the card that receives it.
  **Show messages moving in the organization**, in Settings, turns it off, and it stays still when your system asks for reduced motion.
- **Grok follows your chat.**
  A Grok reply runs on the model and effort you chose, and in an Ask chat TeamRun refuses every Grok tool that does more than read, even when your own Grok rules allow it.
- **Codex chats stay in TeamRun.**
  The Codex chats TeamRun starts no longer show in the Codex and ChatGPT apps’ recent chats.
  For this, TeamRun downloads the app server Codex publishes for your installed version, checked against its SHA-256.
- **Updates follow your setting.**
  TeamRun looks for new versions of Claude Code, Codex, GitHub Copilot and ACP agents only as **Check for updates** allows, though at start-up it may look once before your choice has loaded.
  On Linux, the AppImage and Debian package are now signed, and TeamRun installs only an update signed with its own key.

## 0.0.8

*November 21, 2026*

When other work comes back to a chat, the chat now says what it was.

- **Work from another chat.**
  When work a chat sent to another chat ends, the reply it starts opens with a row, “Received a message from <chat> ›”, that shows the replies.
  When nothing came back, it reads “No reply came back from <chat> ›”.
- **Sub-agents and commands.**
  When a sub-agent or a background command ends and wakes the chat, a row names it and how it ended, such as “Sub-agent “Search” ended as completed ›”, and opens to its summary or last lines.

## 0.0.7

*November 20, 2026*

Only you change what your agents may do, and fixes for waiting messages, question cards and Stop.

- **Your settings stay yours.**
  A teammate’s mode, Plan first, a plan’s approval, a provider’s MCP servers and profile folder, and a shared MCP server’s secrets and reach change only in TeamRun’s own window, and nowhere else.
- **Question cards keep your answers.**
  Your picks and typed text stay when the card scrolls out of view or you jump far back in the chat.
- **Waiting messages.**
  Editing one ends when you switch chats, a file pasted during an edit is refused with a note rather than lost, and a message being sent still goes when the waiting list can’t be read.
- **Stop during a hand-off.**
  Stop also stops the teammate that the reply was handing the work to.
- **For scripts.**
  The command line’s add-provider no longer takes a folder: TeamRun makes the provider’s folder, and the provider signs in from TeamRun’s window.
  Drop the folder from a script that passes one.

## 0.0.6

*November 19, 2026*

Fixes for chats with an attached folder, and for replies that start or stop at a busy moment.

- **Codex in an attached folder.**
  A Codex teammate that already answered in a chat now works in the folder you attached, replaced or detached.
- **No more stuck replies.**
  A wake that arrives during a rewind, a move or an attach now waits and then starts, rather than staying Pending until TeamRun restarts.
- **Take over means stop.**
  A teammate’s tool call that arrives just before you press Take over, or as its turn ends, is refused, not run.

## 0.0.5

*November 19, 2026*

Work in a folder you already have: a chat can attach it and work there in place.

- **Attach a folder to a chat.**
  In a chat without a project, choose **Attach a folder…** from its menu.
  Nothing is copied.
  **Replace the folder…** and **Detach the folder** change it later, and deleting or moving the chat leaves your folder where it is.
- **Rewinding there.**
  A rewind puts your files back from each reply’s checkpoint.
  If the chat has moved to another folder since, it restores no files and says so.
- **See what a reply is doing.**
  A reply reads “Saving a checkpoint…” while it saves one, and Stop reads “Stopping…” until the reply has stopped.
- **Known in this version:** a Codex teammate that already answered in the chat kept working in the chat’s own folder.
  0.0.6 fixes it.

## 0.0.4

*November 19, 2026*

The same app as 0.0.3, released right after it so that updating across versions, such as from 0.0.2 straight to 0.0.4, could be tried.


## 0.0.3

*November 19, 2026*

Restart to update works on every Mac, more sign-ins open in your own browser, and Codex teammates get computer use.

- **Restart to update on macOS.**
  It installs the update and restarts TeamRun into it, also when a .pkg installed TeamRun in Applications.
- **Sign-ins in your own browser.**
  GitHub’s sign-in, a shared MCP server’s sign-in and a provider’s subscribe page open in your system’s browser, where you’re already signed in, whatever Settings choose for links.
- **Links in the terminal.**
  Ctrl+click (Cmd+click on a Mac) opens a link.
- **Computer use for Codex teammates.**
  Once you turn computer use on, a Codex teammate uses TeamRun’s computer tools.
  Computer use is still a preview, on Windows and macOS.
- **A steadier terminal.**
  On Windows, a key typed right after a resize is no longer lost, and an agent’s run no longer types into a line you’ve half typed.

## 0.0.2

*November 18, 2026*

A provider’s sign-in page now opens in your system’s browser, where you’re already signed in to the provider’s site.
In 0.0.1 it could open in TeamRun’s own browser.


## 0.0.1

*November 18, 2026*

The first public release of TeamRun: your AI agents, working as one team.

- **One chat, every agent.**
  Put Claude Code, Codex and other agents in the same chat.
  Each one reads the same chat, whichever company makes it.
- **Teammates.**
  Give an agent a name, a role, a model and an effort, and it becomes a teammate.
  One teammate’s reply can pass the work on to the next.
- **You stay in charge.**
  Approve what each agent runs, stop any reply, and see every file a reply changed.
  Don’t like it?
  Put the files back.
- **The agents you already use.**
  Claude Code, Codex, GitHub Copilot, Cursor, Grok, OpenCode, Antigravity, Pi, fx and Muse Code, and agents from the ACP registry, each on your own sign-in and subscription.
- **Windows, macOS and Linux.**
  Builds for Windows and Linux on x64 and ARM64, and for Macs with Apple silicon or Intel.
