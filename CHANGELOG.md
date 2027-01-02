# Changelog

**Scope:** What each released version of TeamRun holds, newest first.

A pull request that changes what a person gets adds its entry as a file of its own under [changes/](changes/README.md), never here, and the version pull request before a release moves every entry into the version's section under `## Unreleased`, which stays empty, with `npm run set-version`, as the [README](README.md#releases) says.
That pull request also adds the release's notes for people who use the app to the documentation site's Changelog, [src/noldova.teamrun.docs/src/pages/changelog.md](src/noldova.teamrun.docs/src/pages/changelog.md), which the website's Changelog link opens.

## Unreleased

## 0.1.0

### Added

- **Automations:** a teammate can start work by itself, at a time you set or when something happens on GitHub (#3208).
  Manage automations in the View menu, or in Settings under Teammates and providers, opens them, with each one's next start, how its last run ended and its newest runs.
  Each group folds by its heading and stays as you left it.
  On GitHub, a failed check, checks that all pass, a new pull request or issue, or a new comment can start one, when someone who can write to the repository caused it.
  Right before it starts, TeamRun asks GitHub whether that person still can, and the checks of a pull request from a fork start nothing.
  An automation works in the permission mode you saved it with, and a run that needs your permission waits for you and tells you.
  A teammate can also suggest an automation; nothing is saved before you allow it.
  Stop all holds every automation until you resume them, and one that fails three times in a row turns itself off and tells you.
- **Have a teammate's work checked:** under a finished reply that changed files, **Have it checked** lets another teammate look at the change (#3217).
  You choose who checks it; the checker only reads, and the author fixes or answers what it names, once.
  Tick **Build and test** to run the folder's own commands after it.
  A card then says what is still open, and you accept the work or send it back.
  Settings has a new page, **Private folders**, for folders whose work is never offered for a check.
- **Finished on the page Today also lists what comes later:** a chat's pull request that was merged, and the end of a check of finished work, each with its chat and the time (#3341).
  A check shows in the row of the reply it checked while that is still listed.
  The row opens the chat or the checked reply, and goes once you have seen it.
- **Questions for a model** let another program choose a provider, model and effort without creating a teammate or opening a chat (#3158).
  A program can list the available teammates and the last known models without starting a provider.
  With **One account at a time** on, `ask --teammate` now follows the same account order as a reply.
  Otherwise the teammate answers with their own account.
- **Auto-hide for a dock:** in the menu of its views, a dock can stay closed to its strip and open over the chats when you press one of its views (#3431).
  It closes on a press outside it or on Escape, and is off until you turn it on for a dock.
- **Shortcuts of two presses:** in Settings › Keyboard shortcuts a command can take two presses, such as Ctrl+E, D (#3551).
  The window says that it waits for the second one; Escape ends the wait.
- **macOS's block on notifications shows in Settings:** it says when the system blocks TeamRun's notifications, with a button to the system's own page (#3499).

### Changed

- **Today says what each teammate is working on:** every reply has one row with the issue, the step or the question it is about, the teammate's open issues, pull requests and checks, and how long it has run (#3417).
  Finished work shows who did it and the first line of the answer.
  A pull request that is ready to merge, or whose check failed while nobody works on it, stands under Needs you.
  Each group folds at its heading; Finished starts folded and says when something in it failed.
- **Skip for now leads to a next step:** it closes the **Providers** tab, and the empty page offers **New chat**, **Open a folder** and the way back to your providers (#3414).
- **Your first teammate's form says when its provider isn't signed in:** it shows, for example, "Codex isn't signed in." with **Sign in** beside it (#3415).
  You finish the sign-in in your browser or in a terminal in the form, which keeps what you typed.
  **Answered by** lists the providers that are signed in first, and the form starts on one of them when there is one.
- **Files another app saved during a rewind are named:** when TeamRun has to undo a rewind, a file another app saved meanwhile, where there was none before, stays in its place (#3433).
  A line above the message box now names it, and its link shows the folder.
  The same line can also name an incomplete copy that TeamRun made itself and couldn't remove (#3474).
- **Grok updates like the other providers:** TeamRun installs a new Grok by itself once it has been the newest for a day, or offers it, as **Update providers** in Settings says (#3453).
  It takes Grok from npm, checks the download first, and stays within version 1.
- **Update to installs the version it names:** when another version is the newest by then, TeamRun installs nothing and says so (#3453).
- **Settings say when a provider's update installs itself:** while a new version waits for its day, the provider's heading says so, such as "version 1.6.7 installs itself tomorrow" (#3454).
  **Update to** still doesn't wait for that day.
- **The message box no longer repeats the account:** the line with the account, its provider and what is left of its plan is gone, since the status bar says it (#3509).
  The tooltip of the teammate's button names the provider and the account its next reply uses, also when that isn't the teammate's own.
- **Grok's Default:** the mode's description and the guide now say that Grok can create empty files and folders without asking (#3525).
- **Adding Codex or Claude Code asks for less:** the **Server address** is hidden by default, and **Use your own server** shows it (#3538).
  **Edit…** shows it at once for a provider that has one.
- **New organization:** its dialog labels the name field and confirms with **Create** (#3541).
- **Pages:** the example in an empty list names the chat's own teammate (#3541).
- **Teammates:** the page's hint says how to add a teammate to a chat (#3541).
- **Developer tools open under the page:** a web page's developer tools open below it the first time, where they always opened a window (#3431).
  Their own menu moves them to the left, to the right or into a window of their own, and TeamRun keeps the place and the size.
- **A site loses the camera or the microphone at once when you take it back,** and its open pages load again (#3431).
- **On macOS and Linux TeamRun's data folder is private to your account at every start** (#3431).
- **The command log names what Stage and Unstage really run,** `git update-index` in place of `git add` and `git restore` (#3401).
- **A file whose line endings, byte order mark or executable bit alone changed says so** in its row and its diff, in place of line counts (#3391).
  From five such files on, one line above them offers Restore and Stage for all.
- **With more than one repository, the commit card names the one the commit goes to,** such as "Commit to beta" (#3369).

### Fixed

- **A folded plan stays folded:** a plan that waits for your approval opened again by itself when you came back to its chat (#2795).
- **Your update choice holds from the start:** TeamRun looks for new versions of its providers' tools only once it has read this device's **Check for updates** choice, so with **Only when I ask** it no longer looks once at start (#2841).
- **Clearer words for a teammate's mode:** messages that said "the chat's mode" now say "the teammate's mode", and the lines for a session reset or compacted without a teammate's name no longer say "the default teammate" (#2841).
- **How to update fx:** the **Providers** tab names `fx upgrade`, the command fx documents for it, instead of its install command (#2841).
- **Trusting a folder in Claude Code no longer stops running background tasks:** TeamRun waits until the teammate's tasks have ended before it starts Claude Code again with the folder's setup (#3048).
  Taking the trust back still counts from the next reply.
- **Claude is told why TeamRun ended its background tasks:** when TeamRun starts Claude Code again, such as after a change of model, the teammate's next message names the tasks, the reason, and that the person didn't stop them (#3048).
- **A message kept from a closed window comes back once:** when that window's last save got no answer, another window put the saved part and the whole message one above the other, or brought back a line that had been removed (#3063).
- **Stop in the Organization view also ends the reply to a message that had waited:** when a teammate was still answering something else, the message waited, and Stop was gone once its own reply ran (#3065).
  Stop now ends that reply, and still no other one.
- **Stop stays while a message in the Organization view still waits:** it could disappear after an older or incomplete list of the waiting messages came in, though the message could still go out (#3072).
- **Long chats open sooner after a start:** the first opening of a chat with hundreds of long replies reads much less from the disk, and so does going back to the first message of a chat of up to 600 messages (#3090).
  After the update, TeamRun prepares your chats for this in the background, the most recently used first.
- **A reply can continue when its provider program closes early.**
  TeamRun explains what happened and tries once to continue in the same session if the provider supports it (#3257).
  If the program closes again, you can try again yourself.
- **Only the row under the pointer shows its buttons:** after a click in a row of the Explorer, the archived chats or the pull requests, that row no longer keeps its buttons or its highlight once the pointer is on another row (#3359).
  With the keyboard, the row the focus is in still shows them.
- **Restart to update when a provider doesn't end its reply:** TeamRun waited 30 seconds for it, longer than the update allows, so the update failed (#3366).
  Now TeamRun waits 10 seconds for the replies, then ends the providers' programs and keeps what each reply had written.
  Quitting TeamRun does the same.
- **A permission mode chosen while a reply runs:** a running Claude Code reply takes the new mode at once, looser or stricter, also for a request that is still open (#3378).
  With the other providers, a stricter mode still stops the running reply; for any other mode, the permission button says that it counts from the next reply, and its menu can stop this reply and go on in the new mode.
  A chat keeps the mode you choose in its menu, also when it is the teammate's default and that default changes later.
- **Questions to a teammate after a restart:** `list-ask-teammates` and `ask --teammate` use saved model names when available to choose an account (#3379).
- **The hand over the Explorer's rows:** a project's or an organization's row shows the hand, and a click works, over its whole height from its arrow to the end of its name, and so do the names of chats and teammates (#3384).
- **Claude Code replies** now say when the program closed before finishing a reply, even if its output ended first (#3405).
- **The providers fit a narrow window:** in Settings and on the first start, their rows no longer run past the right edge (#3406).
- **A provider that can't be checked says why:** when the check after adding or changing a provider fails, its row shows the reason, and on the first start so does the line beside Continue (#3406).
  With a server address filled in, the button says Add, since TeamRun signs in to nothing.
- **The first start leaves the tab you opened alone:** Providers no longer opens over a tab you opened while TeamRun was still starting (#3407).
- **A message reaches the teammate you mention:** a message you steer to one teammate no longer goes into the running reply of the chosen one (#3408).
  A message that mentions several teammates waits for the running reply and then goes to each of them.
- **Stop takes back the message you just sent:** a message added while a reply runs no longer goes out later when you press **Stop** right after it was saved, and its text goes back into the box (#3409).
  Stop in one window no longer takes back a message from another window.
- **Search says when it stopped counting:** more than 1,000 found messages show as 1000+, and a search for one or two letters counts only what it found, with a + when older messages went unread (#3411).
  When it found nothing in the latest messages, a row says so and that three characters search all of them.
- **A found message of an archived chat opens at that message** right after TeamRun started too, and its row says Archived.
- **The last place you ask for in a chat wins:** a message you open right after pressing Jump to latest stays in view, instead of the chat going to its end a moment later (#3412).
  A search result whose message was rewound says that it's no longer in the chat, instead of opening a newer one.
- **The first teammate's form is clear on a small screen:** in a new chat, the text and the **Open a folder** button no longer lie over **Your first teammate** (#3413).
  Where the chat has no room for both, they show once the form is closed, and in the smallest window the message box stays whole under the form.
  In a chat that already has messages, they stay in view above the form.
- **The Linux package's description in App Center:** it shows without broken characters (#3416).
- **A row's buttons go when they should, and stay while its menu is open:** a waiting message and a line of work no longer keep their buttons after a mouse click once the pointer leaves them (#3425).
  In the Explorer, a row keeps its menu button while its menu is open, also when a right click, Shift+F10 or the menu key opened it.
- **Automations wait quietly for the keyring:** while the system's keyring hasn't answered, an automation that waits for GitHub no longer says so, and TeamRun looks at GitHub as soon as it has (#3426).
  The page also shows that automations are held when updating a finished run fails.
- **An account that runs out no longer holds TeamRun up:** when many teammates with long chats move to another account at once, TeamRun reads each chat in a fraction of the time (#3428).
  A reply no longer fails with "didn't answer in time" when it was TeamRun itself that was busy and the folder had answered, nor does a `/` command because an agent's list of commands then came too late.
- **The account that resets first really goes first:** when an account ran out, TeamRun could go on with one whose plan had already reset instead of the one that resets next (#3429).
  It now reads an account's usage again once its plan has reset, so Usage also no longer goes on showing "100% used".
- **Everyone goes to the same account:** while teammates moved to another account, a reply that came in meanwhile could start on a third one (#3428).
- **A found provider says once that it needs a sign-in:** a provider found on this computer said "Sign-in required" twice in its row (#3437).
- **Today lists the reply of the chat it covers:** a reply that ends while Today, an organization, Settings or another tab covers its chat now shows under Finished (#3441).
  A failed reply and an automation that waits for you in such a chat, or in a minimized window, now post their notification too.
- **A note for you opens its own message:** when that message was rewound in another window, the chat stays where it is and says so, instead of showing a newer one (#3460).
  A chat you closed and opened again no longer shows an old failure of Jump to latest.
- **The line of a reset stays in the chat:** "Reviewer's context reset by you" no longer disappears into the folded messages from other chats; those before it and those after it fold into a line each (#3466).
  The lines of a compacted session and of a teammate's changed settings stay the same way.
- **Messages after a compacted session stay in view:** with only each reply's last text shown, the messages from other chats that came after it were hidden (#3466).
- **TeamRun stays responsive when many teammates start at once:** messages sent to many chats together, and the replies they start, are now handled one after another, so TeamRun answers you in between (#3467).
- **TeamRun stays responsive when many teammates start while it reads a long chat:** their replies waited for that and then all started at the same moment, but now start one after another (#3478).
- **Stop all is saved again when the first try fails:** when TeamRun can't save that you stopped all automations, such as on a full disk, it keeps trying, and the page Automations says so until it is saved (#3484).
  TeamRun also notes it in a file, so that the automations stay stopped when you restart TeamRun before that.
  When even that file can't be written, the page says that the automations may run again at the next start if you close TeamRun now.
  While TeamRun can't read whether all are stopped, it starts none and says that, and when a run couldn't be stopped, the page says so.
- **Forgetting a project deletes its checkpoints also when the first try fails:** TeamRun tries again at each start until they are deleted, and the question before says so (#3485).
- **MCP servers names the providers without a switch for what they are:** the heading over Grok, Cursor and Pi reads "No switch in TeamRun", since they do use the servers of their own settings (#3486).
- **`/archive` in a Codex chat waits for a busy session:** when something still holds the chat's session or its file, TeamRun now asks Codex again, up to three times, before it says the archive failed (#3491).
- **A failed reply still offers a new session after a rewind:** if you rewind a chat while TeamRun is reading its messages, **Start a new session** now appears under the teammate's last remaining reply when that reply needs a new session, and only there (#3493).
- **A file emptied or shortened while a rewind is undone stays:** on a disk without hard links, TeamRun took such a file for its own unfinished copy and removed it (#3496).
  If copying an app or script fails, TeamRun tries to remove the unfinished copy right away.
- **Stage and Unstage in a diff finish after you open another repository:** before, they did nothing then, and a warning said so (#3496).
- **A rewind keeps an earlier session reset:** when a rewind removes a teammate's latest session reset, TeamRun's window goes back to an earlier reset it has already read, even after that one's row has scrolled out of view (#3504).
- **Grok in Default:** when TeamRun finds a conflicting default mode, it doesn't send your message and names the settings file (#3525).
  Change that setting, or choose Always-approve.
- **Clearer words in the first steps:** **Providers** points to the providers found below only when there are some, and says that no others were found once you added them (#3534).
  When that search fails, it says so instead of saying that none were found.
  The **Local models** card says "On your computer or your own server" instead of "Installed".
  In a teammate's dialog, the hints for **Name** and **Hand off to** use plain words, and **Choose now** keeps the title "Your first teammate".
  **What each provider can do** no longer names ACP where a provider doesn't use it.
- **Tabs keep their icons:** **Today** and **Archived chats** keep their icon after TeamRun starts again (#3535).
  **Providers**, **Teammates**, **Automations**, **MCP servers**, **Computer use** and **Outside sessions** show the icon of the command that opens them, in place of a page.
- **Settings › Instructions and Settings › Scratch folders fit a narrow tab:** **Edit**, **Show contents…** and **Delete…** stay in view down to the narrowest a tab gets, and each row says the rest under its name (#3539).
- **A chat without a folder shows no Git branch before its first commit:** the status bar no longer says "main", with a Git tab behind it, in a chat that has nothing to do with Git (#3540).
- **The message box says what an installed provider still needs:** "Installed, not signed in: Codex." instead of "Found on this computer: Codex." once TeamRun has checked its sign-in (#3540).
- **A conflict partly solved by hand opens as it is on the disk:** before, the view started again from Git's merge, so Mark resolved could write over that work (#3470).
  Mark resolved is off while the text has a conflict marker left.
- **Text typed in a diff stays when a save fails:** Try again saves it, and closing the tab or quitting asks before it is dropped (#3470).
  When the file changed on the disk, only Reload is offered, which replaces the typed text.
- **A save in a diff keeps the line ending of each unchanged line,** also in a file that mixes them (#3470).
- **Discard leaves a file that changed after you were asked:** it names that file, and changes nothing where something already stands in the way (#3470).
- **Discard, New branch, Commit and push stay in the repository they began in,** also once the view shows another one (#3369).
  The Git view shows the repository of the page in front, also with another one's history tab open behind it.
- **Stage and Unstage change only the chosen files,** also where a file and a folder replaced each other (#3401).
  2,500 files of a repository with 100,000 take under a second, where they took up to 2.6.
  Discard refuses a file on Linux whose name isn't UTF-8, where it could delete another one shown by the same name.
- **A double click in a diff or a conflict selects a word, and a triple click a line** (#3401).
- **A pull request counts as passed or failed by its commit statuses too,** which some services set in place of a check, when it starts an automation (#3422).
- **A file saved while a rewind runs is kept and named,** and a file is put back whole or not at all, also on a disk that fills up (#3470).
- **Undoing a rename by letter case works on Linux:** a folder such as `Docs` that became `docs` gets its old name back (#3470).
- **Text typed while TeamRun quits is saved or kept, or you're asked before it is lost** (#3499).
- **New terminals open after a crash and an update,** while terminals of the version before still run (#3499).
- **TeamRun says when an earlier run of it still holds its data,** and offers to end it and open where it can be sure which program that is (#3431).
- **The keyboard follows a switch to another tab** (#3499).
- **A dock whose tabs are all closed shows the one you closed last when you open it** (#3431).
- **A security key with several accounts for a site always lets you choose one** (#3431).
- **On a Mac, a video goes into full screen and back in one calm move, and a notification shows TeamRun's icon once** (#3431).
- **On a touch laptop with Windows, the restore button of a maximized window works again** (#3431).
- **A web page out of sight can't open the print dialog over the page in front** (#3551).
- **Settings keep what you typed when a save fails,** and a setting's name and controls stay in place when Reset appears (#3551).

## 0.0.49

### Added

- **Today:** one page shows what needs you, who is working and what is finished, across every chat (#3312).
  Answer a request, sign an account in again or finish a teammate's flag from its row, and select a row to open its chat at that place.
  Work you started stays one row while teammates hand it on, and goes to Finished once the last of them is done, until you have seen the answer or choose **Clear**.
  It opens from the Explorer's first row, which counts what needs you, from the search, and with ⇧⌘D on macOS or Ctrl+Shift+D on Windows and Linux.
- **Load what a partial clone left out:** where a diff in the Git view needs files that aren't on this computer, Load it gets just those from the remote (#3291).
  Nothing is loaded without the click.

### Changed

- **Titles and summaries by Codex** need Codex 0.179 or newer (#3275).
  TeamRun skips an older Codex for them, and can still ask the chat's own model for a title.
  If no model gives one, the chat's first words stay its title; a handover without a summary goes on from the chat's messages.
- **Your organization is a tree in the Explorer:** each unit stands under its parent by its own name, with its teammates first and its units after them, and folding it hides everything inside (#3284).
  A folded unit shows when somebody inside waits for you, has something for you, or works.
  Drag a teammate or a unit into another unit, to a place among its rows, or out to the top, or choose **Move to unit** in its menu.
  The tooltip of a teammate or an organization shows its whole name, with its folder under it.
- **A repository's history tab has a name of its own,** "Git: " and its folder's name, such as "Git: shop", with Git's icon (#3320).
- **Window opacity and Blur change every open window at once on a Mac:** a window no longer has to be closed and opened again (#3322).
- **Settings shows less that does nothing:** Menus shows only on Windows and Linux, and the spelling languages only while **Check spelling** is on (#3322).

### Fixed

- **Old messages are read in the background after a start:** TeamRun looks through batches of them for pushes and issues (#3083).
  A slow batch used to hold up other work, including opening a chat.
- **A background command's result and a reminder** go on with the teammate's next Sustain provider when its last one is turned off meanwhile.
  When no provider can reply, the chat shows the command's result and why no reply started, instead of dropping it (#3210).
- **Both files are listed when their names differ only in letter case:** in a folder that keeps `Cart.ts` and `cart.ts` apart, as most on Linux do, a reply that changed both named only the first (#3258).
- **A waiting message that is just being sent shows no error:** once it is being sent, its row no longer offers Edit, Send now or Remove, in every window (#3270).
  When it goes while you edit it, the edit closes, the message stands in the chat as it was sent, and your changed text goes into the message box, below a draft already there.
- **A line that counts finished tasks no longer ends in a teammate's name:** when a message from a teammate that stood in the line began to wait, its name stayed behind, as in "1 task finishedLead" (#3279).
- **Replies in folders with a built Electron app can be undone again:** such a folder got no checkpoint, so nothing its replies changed could be undone (#3291).
- **A folder with over 1 GiB of new files no longer costs a long search at each reply:** it still gets no checkpoint, but this is now clear after about a second, also with hundreds of thousands of files (#3291).
- **Git's status stays quick in a large repository after a checkout or a copy:** before, each look at it could take seconds until you ran Git there yourself (#3291).
- **Menus in the window's top row open in line with their button:** they stood a little lower (#3300).
- **The buttons under a message you sent no longer touch its bubble:** a small gap keeps them apart, also under a message sent into a running reply and one that waits (#3302).
  Two messages you send in a row stand a little further apart, so the first one's buttons fit between them.
- **A new message no longer shows the wrong account for a moment:** with an account order, the status bar and the line beside the message box jumped to the teammate's own account and back whenever a reply started (#3303).
  They now keep the account in use until a reply really starts on another one.
- **Every icon button says what it does:** 24 of them, such as the refresh button in Providers and a chat row's **More**, showed no tooltip (#3310).
  Now each shows its label when you point at it or reach it with the keyboard.
- **The line that says a teammate moved to another account looks like the lines of work around it:** it has their size and gray, and its arrow is centered on the text (#3311).
- **The message box shows the mode the reply runs in:** in some chats it showed the wrong mode (#3317).
- **A chat you open shows its messages at once:** the page you leave stays in view until they are there, for at most a second, instead of an empty chat (#3322).
- **A quick drag of an edge beside a web page moves it:** it did nothing when the pointer was over the page at once (#3322).
- **Keys typed right after a shortcut in a web page arrive in their order** (#3322).
- **A short program's output in a terminal is no longer lost on a Mac** (#3322).
- **TeamRun goes on when the terminal or script that started it has ended:** it ran out of memory after a while (#3322).
- **No shells stay behind on Linux and macOS** when the system ends the process that holds TeamRun's terminals (#3322).
- **The Explorer highlights the tab in front again:** after an organization, choosing the tab of an open chat left the organization highlighted (#3331).

## 0.0.48

### Added

- **One account at a time:** with several accounts of Claude Code or Codex, you can put them in an order on the Providers page, and all teammates work on one of them until it's used up, then go on together with the next (#3036).
  The page shows which account is in use, which one is next and when each resets, and **Use now** switches by hand.
  It stays off until you turn it on.
- **See-through windows:** the **Window opacity** slider on the **Appearance** page of Settings makes the background of every window see-through, down to 0 percent (#3089).
  Text, messages and cards keep their full color.
  It is offered on macOS, on Windows 11 version 22H2 (build 22621) or later, and on Linux in a Wayland session; while forced colors are on, the window stays opaque.
  On macOS and that Windows version, **Blur** beside it blurs what is behind the window; it is on by default.
- **Archive a chat:** **Archive** in a chat's menu takes it out of the Explorer without deleting anything, with **Undo** for a few seconds (#3135).
  **Archived chats**, at the end of the Explorer, lists them; **Unarchive** or a message brings a chat back, and so does a teammate's question or flag for you in it.
  TeamRun asks first while a reply, a background task, a reminder or a question is still open in the chat, and search still finds archived chats.
  A teammate can archive a chat after you allow it, and the command line has `archive-chat` and `unarchive-chat`.
- **Questions from other programs** let a terminal or editor ask a teammate for text without opening a chat or giving the teammate tools (#3158).
  The Teammates view shows the last question's usage when the provider reports it.
  Claude needs Claude Code 2.1.290 or later to write titles and handover summaries.
- **Two fingers magnify a page on a Mac:** move them apart on the trackpad to see a page in the browser, or a page or canvas in a chat, up to 4 times larger, and together to bring it back (#3222).
  A page that handles the gesture itself, such as a map, keeps it.
  Cmd+0 brings it back too, and so do **100%** on a canvas and **Actual size** on a page in a chat.

### Changed

- **Your enabled providers come first:** the providers you have disabled stand below them under **Disabled**, folded until you open it (#3051).
  Kinds and accounts are sorted by name, in the same order in every list where you choose a provider.
- **Softer icons of one size:** icons are a little lighter than the words beside them, so the words come first, and icons that looked too big or too small now match the others (#3119).
  An icon takes the text's color while its button is under the pointer, on or open.
  Warnings, errors and other icons that carry a meaning keep their colors.
- **The Providers page checks your sign-ins by itself:** "Checked … ago" is gone (#3136).
  This happens when you open the page, and a row speaks up only when something is wrong.
  The arrow beside **Your providers** now says what it does, **Check sign-ins, usage and updates**, and does all three.
  Beside each kind you see its version and whether it updates by itself, asks first, or isn't checked for updates.
- **A Sustain entry's model and effort can be changed in place:** in the teammate's dialog, under **Fallback order**, each saved entry now has its model and effort as fields (#3143).
  Before, you had to remove the entry and add it again.
  A teammate that works on the entry you change goes on with the changed one.
- **A teammate with two entries of one account stays on the one it uses:** before, it could go on with the other one at its next reply (#3143).
- **An account that reached its limit says so, and when it's back:** the status bar, the Providers page and the organization now say "used up, back at 9:00 AM", with the day when that isn't today, instead of "99%" (#3174).
  A provider can refuse a reply before its own meter is full; the last figure stays in the tooltip.
  A limit of a few hours, or one for a single group of models, is named, such as "5h used up", and so is a provider's own group of models, such as "Gemini 5h used up".
- **The Mode setting offers System first,** then Light and Dark (#3222).

### Fixed

- **A moved teammate keeps its permission mode:** a teammate that another teammate moves to a second account of the same provider keeps the permission mode you chose for it (#3041).
  On another provider it gets the closest mode that allows no more, and when that is less than before, a line in the chat says which mode it had and which it has now.
- **An unsent answer to a teammate's flag still answers it after a restart:** the message box keeps which flags its text answers, so sending it later closes them and reaches the teammates who raised them (#3062).
  Before, the quote came back without its flag: the flag stayed open, and only a teammate the text named got the answer.
- **Teammates go on when you remove their provider:** with Sustain on, a teammate moves to the next provider in their list instead of staying on the removed one, with a line in the chat, and never with a permission mode that allows more (#3126).
  Before you confirm, TeamRun names each teammate that uses the provider and says where they go on, or that they will stop answering.
- **A model or effort you chose for a chat holds on another account:** when a teammate with Sustain goes on with another account of the same provider, its replies there keep the model, effort and speed you chose for the chat, if that account offers them (#3130).
  Before, they ran with the model and effort of the entry in its list, and choosing others in the chat did nothing.
  Where an account doesn't offer the model or effort you chose, the reply runs with the ones set for that account, or its defaults, also with Sustain off, and your choice stays saved.
  On another provider the entry's model and effort still count, and your choice counts again once the teammate is back.
  The message box and the teammate's tooltip now show the model and effort the next reply uses, and **Change in the teammate** opens the list they come from.
- **Moving a chat to another provider always counts:** a teammate moved in one chat with **Move to provider** just as a reply starts there now works with the provider you chose from the next reply on (#3147).
  Before, the move could be lost when the provider chosen earlier in that chat had just run out or been turned off.
- **A deleted chat says so:** opening a chat that was deleted, such as from an old tab, a link or a notification, shows **This chat was deleted.** instead of an empty chat with two errors (#3155).
- **Messages stay in the order you wrote them when a background task ends:** a reply that was held back by the reply to a background task's end no longer keeps its place above it (#3160).
  Before, a message you wrote later could stand above earlier ones, with its answer in the middle of the chat, and the chat showed two working replies of the same teammate.
  Chats saved with the wrong order are put right when TeamRun starts.
- **A teammate can answer your message while the reply to a background task runs:** `teamrun_answer_person` no longer says that no message waits (#3160).
  The time and the sent messages in a reply's header are now that reply's own.
- **A teammate goes on when its own account is turned off or signed out:** with Sustain on, it stays on the account it works on now, or takes the next one in its list, instead of refusing your message (#3162).
- **Pull request rows under the pointer:** the "..." button no longer touches the count of removed lines below it (#3166).
- **A long reply moves to another account:** when a teammate with Sustain reaches a usage limit in the middle of a long reply, its older steps are shortened to what was run and how it ended, so the reply goes on with the next account (#3172).
  Before, it stopped with "has no room for the chat's handover", though the other accounts had usage left.
  A new session on another account now also gets every message since the last summary of the chat, not only the newest 64 KB, as long as its model has room for them.
  **Show details** on the line where the teammate moved says what was shortened or left out.
  When every account is out, the reply now says that a message from you goes on with the work once one has room again.
- **A chat that returns to its teammate's provider keeps the check of its mode:** the permission mode chosen in the chat is compared also while a provider hasn't listed its modes yet (#3175).
  When no mode of the teammate's own provider is as strict, TeamRun says so and changes nothing.
- **A message from outside starts an added agent in its default mode:** the reply runs in the agent's default mode, as for the other providers, and so does every turn that follows from it (#3179).
  A mode you chose in the outside chat itself stays, and so do the modes you set elsewhere.
- **Codex replies in parallel chats** now continue when one teammate is read-only and another uses the same provider with its own MCP servers enabled (#3180).
  Switching a chat into or out of read-only mode keeps the same session.
  The chat tells you which background commands and sub-agents stopped when you switched.
  When Codex updates while another chat is busy, you can keep sending messages in both chats (#3195).
- **A waiting reply's model, effort and speed are checked also after you clear the chat's choice:** a reply sent with settings you chose for the chat now has them checked against the account it uses when it starts, even if you cleared them while it waited or TeamRun was updated meanwhile (#3184).
- **Refreshing the Providers page asks once for a new sign-in's usage:** an account that reports no usage right away is no longer asked twice in one refresh (#3186).
- **Requests above the message box** keep long commands and their reasons inside the chat column (#3189).
  When the teammate's name and time are visible in the chat, the hand appears there only once.
- **A teammate keeps its context window on another account:** when Sustain, **Move to provider** or a removed provider takes a teammate to another entry of its list, the context window you chose for the teammate goes along (#3190).
  Before, the reply there ran with the model's full window, so its session grew larger and used up the account sooner.
  On another model your choice only makes the window smaller, never larger than that model's own.
- **A reply shows the context window it was asked with** beside its model and effort, when you chose one (#3190).
- **A window that stays blank loads again by itself:** it could stay empty for good when one of the app's own files wasn't served as it opened (#3222).
- **A video's full screen on a Mac takes only its own display:** every other display keeps its menu bar and its Dock (#3222).
- **The pointer works again in and after a page's full screen on a Mac:** the page and the window could stop getting its moves (#3222).
- **The button on a playing video stays on Windows:** it no longer goes away at once as the page enters or leaves full screen while the pointer rests (#3222).
- **Ctrl+W, or Cmd+W on a Mac, in a pop-up window of a site closes only that window:** it closed the tab behind it too (#3222).
- **Codex background results** reach the next message in the same chat even if you first run `/compact` or `/review`, or a reply stops before it starts (#3229).
  Switching permission modes as a command or sub-agent finishes lets it save its result before the next reply starts (#3230).
- **A reminder keeps the mode of the reply that set it:** it no longer takes the permission mode of a later message in the same chat (#3237).
  The reply that an ended background command or helper starts keeps the mode of the reply that started that work.
  Where one reply tells of several, or several reminders may have started it, the lowest of their modes counts.
  A reminder that TeamRun starts itself doesn't run a second time in the provider's session.
- **Stop** now ends a command even if you stop a Codex reply just as TeamRun registers the command as a background task (#3265).
- **A pressed notification brings forward the window that posted it,** also a minimized one, rather than the one used last (#3266).
- **Back and Forward are no longer lost in the browser** when you press them just as a page is about to appear, such as in a tab you reopen (#3266).
  Stop now also ends Back, Forward and Reload to a page the browser had kept.
- **The key that closes a page's developer tools closes them only once the key press is over:** the app crashed once at that press (#3266).
  It couldn't be made to crash again, so whether this was the cause isn't known.
- **A small window always keeps a part of its top bar free to drag it by:** the search field gives way, down to its magnifier alone (#3266).
- **A window whose styles, font or icon weren't served as it opened asks for them again by itself,** so nothing typed is lost (#3266).
- **A button on a notification that changes while you hold it no longer runs the new command** (#3266).
- **The window's buttons on a Mac stand in the middle of the top bar at every text size** (#3266).

## 0.0.47

### Added

- **Move teammates to another provider by hand:** choose **Move to provider** in the menu of a teammate or of a chat in the Explorer, and they go on with another provider of their Sustain lists, such as to spend a week's usage before it resets (#3125).
  A reply that is running ends where it started, and the next one runs on the new provider until that one is used up.
  Permission modes, each teammate's own provider and its list stay as they are.
  A provider that is used up, turned off, signed out or not in a teammate's list isn't taken, and you see why.
  Teammates can move several teammates at once with their tool `teamrun_move_teammates`, after you allow it, and you can with `teamrun teamrun move-teammates` on the command line.
- **Developer tools in the browser:** right-click a page and choose **Inspect**, or choose **Developer tools** in the tab's **More** menu, and the page's developer tools open in a window of their own (#3076).
  The key is F12 on Windows and Linux, and Cmd+Option+I on macOS.
  Only you can open them: no teammate can.
- **The browser shows the zoom while you zoom:** a small panel at the page's top right shows it, with **Zoom out**, **Zoom in** and **Reset** (#3082).
  It closes by itself soon after your last step.

### Changed

- **A teammate stays on an account until it is used up:** with **Continue elsewhere when a limit is hit** on, a teammate that went on with another account now stays there until that one is used up too, and no longer goes back as soon as its own account resets (#3124).
  That holds in all its chats but those where you chose its provider yourself.
  Then it goes on with the account whose usage resets soonest, its own included, or with the next one in your list when you turned that option off.
  If TeamRun switched it to another kind of provider by itself, such as from Claude Code to Codex, it still comes back as soon as one of its own kind's accounts has usage.
  Choose another account yourself, and the next reply runs there.
  The teammate's dialog marks the account in use.
- **Going on with another account is one quiet line:** when a teammate's account is full and it goes on with another one, the chat shows one reply with a line such as "6:36 PM · Monday is full, Builder goes on with Tuesday", in place of a failed reply, the provider's limit text and a notification (#3097).
  **Show details** says whether the same session went on or a new one started, and when the full account resets, if the provider says so.
  When every account is full, one notification says so for all the teammates that stop for it, with the time the first one is back when a provider gives it.

### Fixed

- **Pop-up windows of websites open with their page:** a window that a site opens, such as one for signing in, no longer stays empty (#3144).
- **Background results and reminders reach a teammate that moved to another account:** when a command, a sub-agent or a reminder from before the move wakes it, it goes on by itself on the account it uses now, with the whole result (#3095).
  It also knows which of its commands still run after the move.
- **The status bar shows the account a teammate works on now:** when a teammate goes on with another account at a usage limit, the status bar shows that account's usage and no longer the full one's (#3096).
  With more than one account of a provider, the account's name stands before the numbers, such as "Work · Week 77%", and the tooltip lists every account the teammate may use, a line each, with its usage and reset when the provider gives them.
  A member's tooltip names the account and model it goes on with.
  That tooltip and the message box say Used up only when no account is left, and the context gauge stays when the teammate changes accounts.
- **A crash while TeamRun closes:** closing TeamRun now gives a worker that shortens a long message up to five seconds to finish.
  Stopping that worker while it compressed could crash the background process (#3115).
- **Swipes on a Mac go back and forward at once:** in the browser, a swipe sideways with two fingers works as soon as you lift your fingers, not about a second later, and two quick swipes go two pages (#3144).
- **Zooming with Cmd and the mouse wheel on a Mac:** turn a smooth wheel one notch at a time and the page zooms one step at a time, and a busy page no longer zooms too far (#3144).
- **The address field keeps the focus:** when you choose it just as a page gets the focus, what you type no longer goes to the page (#3144).
- **Reload asks before it sends a form again:** it now also asks right after the form's page failed to load, where it did nothing, and while another page is still loading (#3144).
- **Parts of a page from another site no longer get stuck:** such a part could stay empty for good when the browser got no answer while setting it up (#3144).
  The browser now stops waiting and lets it load.
- **TeamRun shows its window when you start it from a Windows console:** it could run and stay hidden (#3144).
- **zsh keeps its history on a Mac:** what you typed in TeamRun's terminal is still there after TeamRun closes, together with the history of your other terminals (#3144).
  Before, it was lost unless your `.zshrc` set `HISTFILE`.
- **zsh startup files see `ZDOTDIR` as in any other terminal:** set, exported or unset (#3144).

## 0.0.46

### Added

- **Give an issue from the card:** press **+** beside **Issues** in a teammate's card or beside its name in the Work view, or choose **Add issue…** in its avatar's menu, and write the issue's number or address (#1453).
  The **…** on an issue's row takes it from the teammate.
- **Give an issue:** a teammate can give another teammate an issue, or take it away, so you see who has it before the work starts (#1453).
  An issue that isn't there or is closed isn't given, and the teammate is told so.
- **Act on a pull request:** approve it, request changes, merge it or close it from its row's … menu, in a teammate's card and in the Work view (#1471).
  The menu has only what your GitHub account may do, each action asks first, and a merge that skips a rule names every rule before it.
- **Requests of everyone below:** while a teammate below waits for your answer, a row right above the message box of each leader's Organization chat shows who waits and what for, at any depth of the organization, with **Allow** and **Deny** (#2889).
  **Review** stands in place of **Allow** when the row can't show the whole request, and **Answer** for a question.
  The oldest comes first, and **4 more wait** opens the others.
  The row for a request further up in a chat has the same look.
- **The browser completes a site's name:** type the beginning of a site you went to before in the address field, and Enter opens it (#2961).
- **More ways to go back and forward in the browser:** Alt+← and Alt+→, on macOS Cmd+[ and Cmd+], the mouse's back and forward buttons, and on a Mac a swipe sideways with two fingers (#2961).
- **Duplicate a browser tab:** **Duplicate tab** in a tab's menu opens a copy beside it, with Back and Forward, the place you had scrolled to and the text you had typed (#2961).
- **More in the browser's right-click menu:** it opens a link or a picture in a new tab, opens a link in your own browser, searches the web for the text you selected, and has **Back**, **Forward**, **Reload** and **Find on page** (#2961).
- **The browser remembers a site's zoom:** the zoom you give a site holds in all its tabs and after a restart, while **Save history** is on (#2961).
- **Unused browser tabs sleep:** a tab of your own that you haven't looked at for an hour gives back its memory, and its page loads again about where you left it when you select the tab (#2961).
  A tab that plays sound, downloads or uploads a file or holds text you typed stays awake.
  **Put to sleep** in a tab's menu does it at once, and Settings has the time, the sites that stay awake and a switch to turn it off.

### Changed

- **A teammate's issues also come from its commits:** an issue a message to the teammate named is the teammate's also when only the message of a commit it pushed names it (#1453).
- **A model, mode or level that is no longer in its list now reads "not offered right now":** it read "not in the current catalog", and "Not in catalog" in the Teammates table (#2888).
- **TeamRun says why it can't quit:** when it can't quit or close a window within two seconds, it shows the reason, also when something couldn't be saved (#2976).
  **Quit now** ends it anyway; what isn't saved can be lost.
- **Choose what to clear in the browser:** **Clear browsing data…** asks whether to clear the history of the last hour, day or week or all of it, cookies and sign-ins, saved pictures and files, and your answers to sites (#2961).
  **Delete what sites saved…** now keeps your answers about the camera, the microphone and what you copied.
- **Browser tabs come back as you left them:** after a restart, your own tabs have their Back and Forward, the place you had scrolled to and the text you had typed (#2961).
  On a Linux computer without a keyring they come back at their addresses only.
- **The Git view keeps its pull request up to date:** the pull request in the Git view's GitHub or Azure DevOps row is read again about every 3 minutes while it shows and TeamRun's window is in front (#3044).
  Before, a review or a merge showed only when you came back to the window, or while a check ran.
- **Loading shows without a word:** a place whose content still loads, such as a tool call's output, a file in the diff or the earlier messages of a chat, stays empty for the first second and then shows only a small spinner (#3046).

### Fixed

- **Amend is only for the commit you chose it for:** **Amend the last commit** in the Git view turns itself off once the branch has another last commit, or once that commit is pushed (#2663).
  It fills in the commit's whole message; before, a very long one was cut.
- **Undo after a discard undoes that discard:** before, it could undo something a teammate or another window did at the same moment (#2663).
- **A staged file with a new name shows only its edits:** its diff compares it with the file it was before, where the whole file looked new (#2663).
  You can unstage a single change of it, and the new name stays staged.
- **A cherry-pick or a revert with nothing left to commit can be skipped:** the Git view and the page of its conflicts say so and offer **Skip this commit** (#2663).
- **Commit ends a merge in which you kept only your own side:** before, that button in the Git view stayed off (#2663).
- **Typed commit messages stay apart:** on macOS, two folders whose names differ only in capital and small letters no longer share one (#2663).
- **Sustain goes on after a turn that started by itself:** when a teammate's background command or sub-agent ended and the turn that followed reached a usage limit, the work stopped although another account had usage left (#2784).
  A sign-in refused in such a turn now shows on the provider too.
- **Two pictures at the same time:** when a teammate makes two pictures in one reply at once, each step now shows and keeps its own picture (#2787).
  Before, both could show the second one, and the first was gone.
- **A helper's picture:** a picture that a helper makes in one step now stays inside the helper's steps.
- **An answer that names another teammate:** it now reaches the teammate that asked (#2788).
  Before, the question showed as answered, but no message went into the chat.
- **An answer that can't be sent:** it now waits above the message box with the reason, so you can send it later, change it or remove it.
- **Sustain and usage limits:** a teammate runs on its own provider again as soon as that provider gets another account or another plan (#2789).
  So does a provider that you move to another folder, API key or server address.
  Before, the old limit held until its reset, possibly for days.
- **Shared MCP servers:** a helper that waits for another one in the same folder now gets the shared MCP servers also when the reply has ended meanwhile (#2790).
- **Approve plan stays after a model change:** a waiting plan could no longer be approved once you chose another model, effort or speed for the teammate, or once a message had gone into the reply that wrote the plan (#2791).
- **One project per folder:** opening a folder through a link, or with its path in other letter case, gives the project it already is instead of listing it twice without its chats (#2792).
- **Rewind on a message sent into a running reply undoes its work:** only the message went, while the reply, its file changes and the teammate's memory of it stayed.
  Rewind now goes back to the message that reply answers, and the dialog says so before you confirm (#2793).
- **A file link in a reply from another project's chat opens that project's file:** it opened the file of the same name in the project of the chat that got the reply, or none; links to issue and pull request numbers there follow the same project now (#2794).
- **A Claude sub-agent asked for more after it finished:** it shows as running again, can be stopped on its own, and its permission requests reach you (#2799).
  Before, nothing showed it working, and a request after the reply ended was refused.
- **An answer Claude Code takes back no longer stays beside the one that replaces it:** when Claude refuses in the middle of an answer and another model goes on, or a response is dropped and asked for again, a short note stands in its place (#2800).
- **A Claude reply names the model that answered:** after a usage limit or a refused sign-in it showed `<synthetic>`, the name Claude Code gives its own notices (#2801).
- **Any model can be chosen in a chat:** a model that doesn't offer the teammate's own effort or speed is no longer refused there, and runs at its own default (#2802).
  **Model default** as the speed also stays chosen when the teammate has a speed of its own.
- **Cells copied from Excel paste as text:** TeamRun attached the picture that comes with them and dropped the text, also while a waiting message was edited (#2803).
- **A teammate you picked stays picked:** a message goes to the teammate you picked with `@`, also when they were renamed before you sent it, or when Backspace left a first word that another teammate has too (#2804).
  The message is sent with their current full name.
  When you complete the shortened name to another teammate's, it goes to that one.
- **A message to several teammates keeps its files and its text:** an unsent message to a department, the leaders or everyone lost its files when you looked at another chat, and its text when a teammate joined or left meanwhile (#2805).
  After a restart the files are still gone, and the message box now says which.
- **A teammate's tooltip above the chat:** it now names the model and effort you chose for the teammate in this chat, and says when that model's plan is used up (#2806).
  Before, it named the teammate's general ones.
- **A note about signing out stays in its chat:** the line under the message box about `/logout` no longer stays there when the box moves to another chat (#2807).
- **An Organization chat stays in reach when its teammate leaves:** once a teammate leaves an organization or is deleted, its Organization chat shows under Chats, or in its project, so you can open, rename, move or delete it (#2808).
  Add the teammate again and the chat is back on the teammate's row; a deleted teammate's chat becomes an ordinary one that another teammate can join, also when the teammate was deleted in an earlier version.
  Such a chat, and the chats of a deleted organization, go on in the folder they worked in.
- **A provider is checked again when you change how it signs in:** after another profile folder, server program, API key or server address was saved, its row said **Not checked** until you chose **Check again** (#2809).
- **A teammate with Sustain on, moved to a provider with a server address:** it can now be saved, and Sustain turns off with the move, since that provider's limits can't be read (#2810).
- **Removing an API key asks first:** the trash button in **Settings › API keys** deleted the key and its value at once (#2811).
  TeamRun now asks, and names the providers that use the key and go back to their own sign-in.
- **Add unit and Add teammate open without an old error:** they no longer show why an earlier action in the Organization view was refused (#2812).
- **A new chat in a list you put in your own order:** it now goes to the top, as it does before you drag a chat (#2813).
  Before, it went last, often behind Show more.
- **Connect outside agents:** the open tab now follows Outside sessions and its port as you change them in Settings, so the address and the token are there at once, and a failed read offers Retry (#2814).
- **A step where Codex looks at a picture names the file:** it was named "Codex item imageView" (#2818).
- **A Codex plan with a daily, monthly or yearly limit shows how much of it is used:** TeamRun knew only the 5-hour and the weekly limit (#2819).
- **`list-chats` names the folder a chat really works in:** for a chat in an organization with a default folder, `teamrun list-chats`, the tool `teamrun_list_chats` and the chat list for outside programs gave the folder TeamRun keeps for the chat, although its replies work in the organization's folder (#2823).
- **`list-teammates` and `list-chats` no longer say that a waiting teammate is answering:** a reply that waits for its turn counted like one that has begun, also in the tools `teamrun_list_teammates` and `teamrun_list_chats` (#2824).
- **Replies that go on after a restart:** one that started at once could miss TeamRun's own tools, such as sending a message or showing a page (#2825).
  When such a reply failed right away, no notice said so, and the computer could go to sleep while it ran.
- **A long reply is listed from its beginning:** `list-messages`, and a teammate's `teamrun_list_messages`, show all of what a reply says, also when it has more steps than one page holds (#2826).
  Before, such a reply was listed with its last words only, without a note.
- **The help of `new-chat` says who answers:** without `--teammate`, the teammate used last does (#2827).
- **A reply says when it waits for another local model:** it only showed that it was working while a reply on another model or context window ran or waited for you (#2828).
- **A local model on Windows reads letters such as ü or я in a command's output:** they came as question marks, so it didn't find files with such names (#2829).
- **A local model or Pi teammate knows a message whose reply failed at the start:** when a reply failed or was stopped before the model's first answer, as when the model's server wasn't running, the next message left out the one before it; now it brings it along (#2830).
- **A local model's answer that was cut at its token limit no longer looks finished:** the reply now ends as failed and says that the answer isn't whole, also to a teammate that waits for it (#2831).
- **A tool call a local model wrote only in part no longer ends the chat:** some servers refused every later message; now the call isn't run, and the model is asked to make it again (#2832).
  With servers that give their calls no ids or the same one, a reply shows each step.
- **A chat on a local model goes on after you change to a model that can't see images:** every reply failed once the chat had an image; now that model is told that images were left out, a note says so once, and a model that sees images gets them again (#2833).
- **A local model that gives a wrong path is told so:** its whole reply ended as failed when the path wasn't text; now it gets the error and tries again (#2834).
- **A slow local model gets the time it needs:** a reply no longer ends with "fetch failed" when the model reads for more than five minutes, and the summary of a long chat, also with `/compact`, has no time limit (#2835).
- **A hand-off after a code sample reaches the right teammate:** a code marker inside the sample's text no longer ends it, so a name in the sample starts no one and the name after it does (#2836).
  A name in underlined emphasis, such as `__@Bob__`, is read as one in stars is.
- **An approved plan stays approved:** approving a plan, or a hand-off's note, in the same moment as a step of the reply's sub-agent is no longer lost (#2853).
- **TeamRun's tools in siGit Code's and fast-agent's steps:** a step in which one of these added agents calls a TeamRun tool now names that tool, as other agents' steps do (#2871).
- **A local model or Pi teammate whose session file is gone starts again with the whole chat:** it went on without its earlier work and nothing said so; now a note in the reply says so (#2883).
- **New sessions:** a chat now says when a teammate's next reply there doesn't go on in its last session (#2885).
  A line names the reason: the teammate's provider changed, that provider got another profile folder or server address, or the teammate took over the chat.
- **A chat works from its organization's folder in the window too:** the Git view, a chat's pull requests, and links and pictures by a relative path use the organization's default folder, where the chat's replies work (#2901).
- **A search holds nothing else up:** with a very large history, chats didn't open and replies weren't saved while TeamRun looked for words that few or no messages have (#2903).
- **A long chat list no longer holds everything up:** with thousands of chats, the ones changed last show at once and the older ones follow, and other requests get their answer in between (#2904).
- **A background command on Windows is shown ended only once everything it started has ended:** when Grok or another ACP agent was stopped or closed, a program the command had started could go on running while the chat showed the command as ended (#2910).
- **A chat keeps its model's own effort and speed:** when a teammate takes over a chat that ran on its model's default effort or speed, the chat no longer switches to the teammate's own (#2916).
- **TeamRun says correctly how it keeps your secrets:** an API key, a shared MCP server's saved secret and its sign-in are saved encrypted, protected by your system's secret store (#2918).
  Four texts said that the secret store itself keeps them.
- **An opened request shows its start:** a request opened above the message box shows its first line and stands right above the box, with no empty space under it (#2920).
- **Escape closes the documentation site's page menu on a phone:** pressed on the **Pages** button, it left the menu open (#2927).
- **A sent message to several teammates leaves the box:** when you looked at another chat while the message was still being sent, the box showed it again, so you could send it twice (#2958).
  When it doesn't reach everyone, the box keeps it and names who didn't get it, and sending it again unchanged goes only to them, also after you closed the panel.
- **A sub-agent's step stays when you approve a plan:** a step it finishes while the approval is being sent is no longer lost when the send fails, and stays in view when it works (#2973).
- **An unsent message survives a quit that can't save it:** when TeamRun is too busy to save what you typed, or the disk is full, **Quit now** keeps the text on your computer, and it's back in its chat at the next start (#3007).
  Files attached to it aren't kept, and TeamRun says so.
- **A chat no longer shows empty for a moment as you open it:** the chat before stays in view until the messages of the one you open can be shown (#3013).
  When no tab is open yet, or reading them takes unusually long, the tab opens with the message box first, as before.
  So does a tab from the last session, the first time you click it.
- **Your own MCP servers in a Git worktree:** a teammate in a worktree gets the servers Claude Code keeps for the main checkout only when that checkout lists the worktree, as a folder's trust already works (#3023).
- **A Claude teammate's memory in a Git worktree:** a teammate in a worktree uses the main checkout's memory only when that checkout lists the worktree, as its MCP servers and a folder's trust already work (#3026).
- **An answer is sent once:** an answer to a teammate's question no longer goes out a second time when TeamRun ends just after saving it (#3028).
- **A new account keeps its own status:** when a provider runs on another account, a reply that began on the one before and is refused its sign-in no longer marks the new account as expired (#3030).
- **A new plan starts with its own limits:** once the plan usage names another plan, a reply that began on the plan before no longer brings back a usage limit (#3031).
- **A message goes to those chosen when you pressed Send:** choosing another department, or everyone, in the Organization view while a file is still being prepared no longer sends the message there (#3034).
  Messages also arrive in the order you sent them, so one without a file waits for the one with a file before it.
- **Stop works from the moment you press Send to a group:** a message that nobody has yet, because its file is still being prepared or an earlier message is still on its way, goes back into its box (#3034).
- **A file that can't be read is reported where you sent it:** the reason shows in the box the message came from, not in the one you look at by then (#3034).
- **An edited answer goes to the teammate who asked:** when you edit an answer that waits and use Answer on another teammate's flag meanwhile, the flag's answer becomes your next message (#3035).
- **An unsent message to a group survives the update:** a message you wrote to a department, the leaders or everyone in an earlier version is no longer deleted when that group has other teammates by now (#3058).
  It shows above the message box in the Organization view with the teammates you wrote it to, and goes into the box when you choose Put in the message box.
- **A new account starts without the old one's limit:** when a provider changes its account or plan just as a reply stops at a usage limit, the old limit is no longer kept for the new one (#3059).
- **A new sign-in stays:** when an older sign-in check answers after a newer one, its answer no longer replaces the newer one, such as by showing the provider as signed out right after you signed in (#3060).
- **Stop in the Organization view ends only what your message started:** another reply that runs in a recipient's chat goes on, and the Stop button no longer comes back when a later reply starts there (#3061).
  Pressing Stop for a second message also works while the first Stop is still ending its replies.
  A message that waited behind another reply can be stopped there only while it waits: once its own reply runs, stop it in that teammate's chat.
- **A chat goes on when Claude Code refuses a session of another account:** after a chat moves to another account, a newer Claude Code can refuse to continue the session that the first account started.
  The teammate now goes on in a new session with a handover and answers your message, instead of failing each time with a text that names an account's address (#3064).

## 0.0.45

### Added

- **Each teammate's open issues:** they show beside its pull requests above the chat, in its card and in the Work view (#1453).
  An issue is a teammate's when a message to it named the issue, and its own branch or pull request names it too.
- **Dragging the scrollbar in a long chat shows where you are:** grey bars stand in the places of messages that aren't loaded yet, instead of empty space, and the day and time of the message at the top show beside the scrollbar (#1476).
- **A chat says when a project's Claude Code setup isn't loaded:** in a project you haven't trusted in Claude Code yet, a line in the reply says that its instructions, skills, hooks and settings aren't loaded, and holds the command that opens Claude Code there, so you can trust it (#2876).
- **Find in a selection:** in a diff or a conflict in the Git view, the search and Replace all can keep to the part you selected (#2898).
  The find bar has a new layout, in which nothing moves while the number of matches changes.

### Changed

- **Opening a chat:** many chats show their messages sooner after you click them (#2456).
  While a long chat opens, the window usually stands still for a shorter time.
- **A teammate answers in every chat:** there is no default teammate any more (#2688).
  A new chat starts with the teammate you used last, and with no teammate yet, it helps you make your first one.
  A chat where the default teammate answered goes on with the teammate you mentioned last there, or else the one you used last, with the provider, model, effort and permissions the chat had, and never with more permissions than the chat had or you gave that teammate.
  When no permissions are within both, you choose them once in that chat before you send.
  Its messages and reminders that wait go to that teammate, and with no teammate yet, they wait until you make one.
- **What the default teammate noted about your projects:** the teammates you already have don't use those notes (#2688).
  If you have none yet, the first one you make gets a copy.
- **Going back in a chat:** every teammate keeps its session when its provider can do that, where only the default teammate did before (#2688).
- **Older versions of pages take less space:** TeamRun keeps them compressed, and each still opens exactly as it was (#2716).
  It does this in the background in small steps, once a backup of its data has been made and checked, and never while you open a chat or type.
  The space this frees goes back to the disk bit by bit, also in the background.
- **The rows of Background tasks are calmer:** their titles now have the same color as the teammates' names in the Explorer, and turn brighter under the pointer and while a row is open (#2774).
- **A reply's changed files without lines:** the card with the files a reply changed, and the Edited files panel, tell their rows apart by spacing and by a background under the pointer (#2837).
  An opened file and its changes stand out by a background of their own.
- **A diff opens where you left it:** open a file's changes in the Git view again, and you're back at the line you were at, for the last 50 files and as long as the file is still the same (#2860).
- **Going from one changed file to the next is calmer:** the file's name, the count, the buttons and the diff now change together, without the bar turning gray in between (#2860).
- **A git repository inside a trusted folder needs its own trust, as in Claude Code:** a Claude teammate loads a project's settings only once you trusted that project in Claude Code itself (#2873).
  To trust one, start `claude` in its folder once and accept the question there; for a provider in a folder of its own, start it with `CLAUDE_CONFIG_DIR` set to that folder.
  Trust you give or take back there counts from the teammate's next reply.

### Removed

- **Choosing a provider or model in `teamrun send` and `teamrun chat`:** `--kind`, `--provider`, `--model` and `--effort` stop with a message, since the chat's teammate answers with its own (#2688).
  Name another teammate with `@`, which also adds it to the chat, or one who is already there with `--teammate`; `new-chat --teammate` chooses who answers in a new chat.

### Fixed

- **Steps of more ACP agents name the TeamRun tool they call:** the Claude and Codex ACP adapters, fx, Goose, Kimi Code, Kilo, OpenCode 1, Mistral Vibe and Qwen Code now show a TeamRun tool's step like the built-in providers do, with its name and details, and text typed into a page or a terminal is masked in it (#1528).
  Cursor's steps name the tool too, in the form its published program sends.
  When Claude's ACP adapter or Qwen Code asks before a TeamRun tool that only reads, TeamRun allows it without a card.
  A step of another MCP server of yours now gets a title like "Used search" with the Claude and Codex ACP adapters, Cursor, fx, Qwen Code and Goose, as with the built-in providers, and Codex's no longer looks like a command.
  A script with which OpenCode 2 types into a page or a terminal is hidden, since it holds the text.
- **No line comes in late above the message box:** when TeamRun starts with a chat open, the line about files a restore couldn't put back is there with the first messages, also when their folder is on a slow drive (#2617).
- **After TeamRun compacts a teammate's context,** its next message no longer repeats what the summary already holds (#2749).
- **Chats open and scroll with less work for the browser:** when more messages come into view, the ones already shown aren't styled again (#2771).
- **A reply that an update stopped** shows the files it changed once TeamRun is open again (#2776).
  A file changed after the stop isn't listed as the reply's.
- **On Linux,** programs that a Codex sub-agent left running also end when an update restarts TeamRun (#2776).
- **Long replies no longer keep TeamRun busy after they end:** while helpers of an ended reply still worked, TeamRun read and saved the whole reply again for each of their steps, which used a full processor core or more with a few long replies; now it saves only the step, and the same for a line added after the end, such as why a background command was stopped (#2782).
- **A new chat gets its name also when you change the model first:** a chat whose model, effort, speed or provider was changed before its first message stayed "New chat"; now it is named after that message like any other (#2783).
- **A teammate that waits for another's background work now gets its result:** when the other teammate answered a message in between, or a second teammate of the same chat waited for it too, the first one was woken with the text from before the work ended, and the result reached nobody (#2785).
- **Two chats side by side each show what is theirs:** the chat you weren't working in showed its teammate's general model, effort and permission mode instead of the chat's own, with its settings locked, and after a restart its waiting messages were missing until you clicked it (#2786).
- **A reply by Claude shows its own tokens and cost:** each reply counted everything its chat had used so far, so the figures grew with every message; now they are the reply's own, also after `/clear`, a restart or an interrupted reply (#2797).
  When Claude Code doesn't give a continued chat's earlier total in time, the first reply after a restart shows no tokens or cost.
  Replies from before this version keep the figures they were saved with.
- **Claude Code in its usual folder, `~/.claude`, uses your project's setup:** in a project you trusted in Claude Code, its instructions, skills, hooks and allow rules now work in TeamRun as they do in your terminal, so its hooks run and some commands no longer ask you (#2798).
  To take the trust back, set `hasTrustDialogAccepted` to `false` in `~/.claude.json` for the project's folder, for each trusted folder above it, and for a worktree's main checkout; the guide's page on permissions says more.
  Your own MCP servers are listed for such a provider too, and passed on while its switch is on.
- **Codex settings:** a changed model, effort or speed now works from the next message on, also in a chat in use and after a plan (#2815).
  The reply names the model and effort that wrote it.
  A review uses the settings chosen now.
- **Codex wake:** a teammate whose mode was never chosen keeps the network access set in Codex's own settings when a background command wakes it (#2816).
- **Codex session:** when a reply fails before Codex gets the message, such as for a mistake in Codex's settings file, the teammate keeps its session, and the next message goes on in it (#2817).
- **Codex speed:** choosing Standard no longer says that the provider served another speed (#2820).
- **Edits of an added agent:** an edit by an agent that sends whole files, such as Gemini CLI, shows only the lines it changed, and the counts are right (#2821).
- **Steps of an added agent:** a step with an empty field no longer stops the agent and ends the reply (#2822).
- **A reply's note names only files that changed:** after a reply, the note about changes made meanwhile could also name files next to the changed ones that nobody had touched, and undoing the whole folder could then be refused (#2860).
  A note that is already in a chat stays as it is.
- **Force push and Commit and push take only your branch:** they push the branch you confirmed, also when something switches to another branch at that moment (#2860).
- **Undoing a reply keeps a folder's files:** when a file had become a folder of the same name, an undo could in rare cases delete the files in it (#2860).
- **Chat mode:** a chat keeps the mode chosen for it after a restart (#2878).
- **A teammate keeps its session when its reply is cut off right at the start:** a reply stopped, or ended by quitting TeamRun, before the provider had begun, or one whose program didn't start, no longer makes the teammate begin a new session without its earlier work (#2881).
- **A teammate gives its session up only when the provider says that it is gone:** when a provider fails to open a session for another reason, such as a slow start, no network, a sign-in or a program that ended, TeamRun tries once more, and then the reply fails with the reason and the next message tries the same session again, instead of going on in a new session without the earlier work (#2884).
- **Deleting a teammate deletes the addresses of its pull requests and the numbers of its issues too:** TeamRun kept them in its database although no other teammate needed them (#2894).
- **Steps and command output keep their place in a chat:** they have their final height at once, so the messages below them no longer move just after they show (#2896).
- **A search shows its first result again:** in a list you search, such as the one to add a teammate to an organization, a new search could leave the list scrolled down, and Enter then chose a result you didn't see (#2896).
- **Undo in a conflict puts every conflict back:** after you undid a deletion over several conflicts, taking a side for one of them could replace the whole result (#2898).
- **Unstaging a renamed file takes back all of it:** before, its old name stayed staged as deleted (#2898).
  Its inline diff now shows what changed in it, not a whole new file.
- **Undoing a reply brings back a folder's old name:** when only capital and small letters in the folder's name had changed, such as `Docs` to `docs`, and it held other folders, it kept the new name (#2898).

## 0.0.44

### Added

- **Files for a web page:** you can give a page in the browser a file, with the page's own button or by dropping it on the page (#2626).
  A line above the page says when a page didn't get a file or a folder, and why.
- **PDFs in the browser:** a PDF shows in the browser, where it was an empty page: you can scroll, zoom, search, copy, print and save it, also a form you filled in (#2626).
  In a tab an agent uses it stays empty, and a line says why.
- **Camera, microphone and what you copied:** a page in a tab of your own can ask you for each of them, with **Block**, **Allow once** and **Allow** (#2626).
  **Site details** changes your answer later, and no agent can answer for you.
- **Delete what sites saved:** a button in Settings, on the **Browser** page, signs you out of the sites and keeps your history, bookmarks and open tabs (#2626).
- **Right-click on a web page:** a menu opens for a link, a picture, selected text, a text field, a video or sound, or the page itself (#2626).
- **Run a check again:** a check's page in the Git view can run the check again or cancel it, when your GitHub account may do that (#2626).
  **Re-run** offers the failed jobs, all jobs or the job you see, and both ask you first.
- **A request you can't see shows above the message box:** while a request for your answer is out of sight in a chat, a row right above the message box shows who asks, what for and since when, with **Allow** and **Deny** (#2670).
  It goes away while the request itself is in view, and once it's answered; with several open requests it shows the oldest and how many more wait.
  A teammate's card in the organization now names the chat that waits for you.
- **Waiting messages in a long reply:** a teammate that works for a long time learns that messages wait for it, and can take them into its reply (#2714).
  Your own come first, nothing is stopped, and each sender still gets the answer.

### Changed

- **Starting TeamRun:** the window and the Explorer show sooner (#2626).
  In a measurement, the Explorer was there after 0.9 instead of 1.4 seconds on a Mac, and after 1.8 instead of 3.1 seconds on Linux.
- **Sites, and teammates' pages and canvases, on Linux:** they open only while Chromium's sandbox is on, which keeps harmful pages away from your files (#2626).
  Where the system refuses it, as Ubuntu does for the AppImage, none of them open, and a notice says why and what to do.
  The Debian package (`.deb`) opens them.
- **Copy buttons on web pages:** a page's own copy button in the browser works without a question, right after you press it (#2626).
- **About TeamRun:** shows TeamRun's logo and links to its website and its releases (#2626).
  On a Mac, **About TeamRun** in the app menu opens it too.
- **Less memory for checkpoints:** the process that reads a folder's checkpoints ends 30 seconds after its last use instead of 10 minutes (#2626).
  That gives back up to about 84 MB for each folder in use.
- **Chromium 156:** TeamRun and its browser run on Electron 45 (#2626).
- **Sound on web pages:** a page plays none before you press or type something on its site (#2626).
- **A full disk:** when TeamRun can't open its data because the disk is full, it names the drive, says how much room it needs and what to do (#2626).
- **Another provider for one chat:** Choosing another provider under the message box now counts only for this chat (#2688).
  The teammate keeps its own provider in its other chats.
  You can choose any provider you're signed in to.
  If that provider runs out of usage, the teammate's own provider takes over first, and then its list, when you let it go on elsewhere.
  **Use @Ana's own settings**, with your teammate's name, goes back, and **Make it @Ana's default** changes the teammate itself.
- **Organization chats:** Only its own teammate answers in a teammate's Organization chat, whoever writes there and whomever a message names (#2688).
  A line in its reply that addresses another teammate starts no one there; TeamRun tells the teammate, so it can send a message to the other one's chat.
  When its usage runs out, its own Sustain list still works there, but no other teammate takes over.
  The members bar of such a chat no longer shows the default teammate, **Add chat member** or **Remove from chat**.
- **A teammate keeps its session on each provider:** when a teammate comes back to a provider it used in a chat before, it goes on in its session there and is told what was said since (#2705).
  This saves usage, since it no longer reads the whole chat again.
  If too much was said since, it starts a new session with a handover, as before.
- **Opening a line of messages and work** shows the time on the first row and again whenever the minute changes (#2722).

### Deprecated

- **Choosing a provider or model in `teamrun send` and `teamrun chat`:** `--kind`, `--provider`, `--model` and `--effort` still work, and a later version refuses them (#2688).
  Name a teammate with `@` or `--teammate` instead: it answers with its own provider, model and effort.
  Each of these options says so on the error output when you use it.

### Fixed

- **Waiting for the keyring:** a reply that needs a saved secret, the API keys page and the Outside sessions page say after two seconds that they wait for the Keychain on a Mac, or the keyring on Linux, and go on by themselves once you've answered it (#2626).
  Stop ends such a reply at once.
- **Saved sign-ins on websites:** when the Keychain on a Mac, or the keyring on Linux, stays locked, the browser keeps your saved sign-ins for a later start (#2626).
  Until then sites open without them, and a line above the page says so.
- **Secrets on more Linux desktops:** on a desktop such as Sway or LXQt, TeamRun can keep secrets while the keyring is open, where it refused before (#2626).
- **Updates of the Debian package:** when `pkexec` was missing, installing it is enough; TeamRun finds it at the next try, without a restart (#2626).
- **A web page that stopped responding:** a typed address, **Reload**, **Back** and **Forward** work again on it (#2626).
- **Copying a long log:** **Copy as Markdown** on a check's log gives all the text you selected, not only the lines in view (#2626).
- **A message that waits for the keyring:** when a provider's saved key waits for the Keychain on a Mac, or the keyring on Linux, a message you send before its models are listed now says so after two seconds, and Stop or Escape gives it back to the message box at once (#2650).
- **A chat's newest lines no longer move for a moment as it opens:** a chat with a request above a long last reply could stand a little off its end for one frame (#2670).
- **Finished steps of a working reply:** an opened reply shows the steps it has finished right above the step that runs now, so the messages its name row counts can be found there at any moment (#2687).
  Before, they only showed once the reply wrote its next text or ended.
- **Stop and send keeps the messages that wait:** **Stop and send** and **Send now** also cancelled the waiting messages of other teammates, which then were never read (#2696).
  They now end the running replies and what is left of the same work, such as a second teammate's reply to the same message of yours.
  Your message is answered first, and the messages from other chats that wait come after it, in their order.
- **A teammate's permissions come along to a new default provider:** **Make it @Ana's default**, with your teammate's name, no longer puts the teammate back to the new provider's default permissions (#2711).
  They stay at the same level or a stricter one.
- **Permissions you chose for one chat come along too:** when a teammate gets a new provider, there or in Edit teammate, such a chat never allows more than before (#2711).
  If the new provider has no mode that strict, TeamRun tells you and changes nothing.
- **A changed Role in chats you already have:** a teammate's next reply follows its new Role there too; on Claude Code, Codex and local models it kept the Role the chat began with (#2712).
  With Claude Code this needs version 2.1.267 or later.
- **Teammates cancel their earlier reminders:** a Claude teammate now lists and cancels every reminder it has waiting in a chat, also one it set before its session was renewed (#2713).
  Until now, such a reminder still started a reply, and only you could cancel it.
  A repeating reminder you held by stopping the teammate's reply starts replies again after the teammate's next finished reply, also when its session was renewed in between.
- **Teammates keep their memory after a rewind:** each teammate whose reply you remove goes on from its last reply that stays, where its provider can go back in a session (#2715).
  Until now, only the default teammate did, and the others started a new session that was told only the latest part of the chat.
  When a teammate's memory can't go back, the Rewind dialog names the teammate and says why before you rewind.
  Commands and reminders that still wait in the earlier session now come to the new one.
  Commands a removed reply started are stopped.
- **Background tasks** keeps the rows in place when you choose **Show more** (#2717).
  Scrolling clears the extra space that can appear below the list when a task ends.
- **Reply times** now show when the reply started, even if its message waited while a teammate answered others (#2719).
  A reply stopped before it started shows when it stopped.
  The same times determine which replies share a name row.
- **Codex /review:** the reply ends when the review is done; with Codex 0.180.0 it kept running until you stopped it (#2724).
- **Background tasks** keeps your scroll position when you scroll to the end just as **Show more** adds rows (#2741).

## 0.0.43

### Changed

- **Changed files open in color:** the first file of each language you open from the Git view has its colors sooner, since TeamRun gets the languages of the changed files ready while the window is idle (#2631).
- **Going from one changed file to the next hardly flickers:** the last file's changes stay in view while the next ones are being drawn, and both sides get their colors together (#2631).
- **Long replies:** a long reply with its steps open takes less work to draw while it's being written (#2682).

### Fixed

- **A new note in a long reply takes less work:** while a note was the newest part of a running reply, the window looked through all of the reply's steps again for each step, which took longer the more steps it had (#2660).
- **A teammate's marks agree while a permission waits:** a teammate's row in the left menu, its card and its folded department turn amber too when a permission or a question of another teammate's reply waits in its Organization chat, as the chat's tab does (#2670).
  Until now they stayed green or grey.
- **Naming the teammate in its own Organization chat while it replies:** a message such as "@Alice hi" is sent with Steer, Queue, and Stop and send, where it was refused with "Provider settings are required" before (#2671).
  An Organization chat that was left with the default teammate goes back to its own teammate, and its message box offers no one else.
- **An Organization chat answers with its own teammate:** a message another teammate sends there without naming anyone goes to the teammate the chat belongs to (#2671).
  Before, the default teammate could answer it and do the same work a second time in the same folder.
- **Chats by their title:** messages that refuse something in a chat name it by its title, no longer by its id (#2681).
- **A message sent just as a reply starts:** it waits in the queue and goes once that reply ends, instead of being refused with "already has a reply in progress" (#2681).
  A waiting message, an answer to a question and an approved plan's go-ahead that meet such a reply wait for it too, and `teamrun send` prints the id of the message that waits.

## 0.0.42

### Changed

- **Chats:** A chat with many work steps opens with less delay (#2456).
- **Replies that run many commands:** a finished command with Codex, Grok or a local model updates the window once instead of twice (#2654).
  This saves work while a long reply runs.
- **A line of many commands opens without a pause:** when you open a line with hundreds of commands, the ones in view are there at once, and the rest follows below them within a moment (#2655).

### Fixed

- **Stopping a command ends only its own programs:** right before TeamRun ends a program, it checks again that it is the one it means, and not another program that got the same number since (#2658).
- **A typed commit message stays:** opening a file in the Git view no longer deletes the commit message you typed, nor folds the opened list of changes (#2658).
  The message is kept for each repository until you commit it or remove it, also when you switch to another chat or start TeamRun again.

## 0.0.41

### Added

- **Pull requests from a fork:** when a teammate pushes to a fork, its open pull request in the original repository counts like any other: in the teammate's card, in the Explorer's icons and in the Work view (#1509).
  A chat with the fork's branch checked out shows it too, also when another chat pushed it (#2638).
- **Choose how the browser starts:** Settings has four new choices on the **Browser** page (#2644).
  **When the app starts** opens your tabs from last time, a new tab, an empty tab or a page of your own, whose address you give in **Page to start with**.
  **When the last tab closes** can open a new tab, and **Zoom** sets the size every page opens at.
  Ctrl+0, on macOS Cmd+0, brings a page back to that size.

### Changed

- **A long reply opens without a pause:** when you open a reply with hundreds of steps, the part you see is there at once, and the rest follows below it within a moment (#1374).
- **Asking to control an app:** the card now says in plain words which app a teammate wants to use, who it's from and what the teammate can do in it (#2576).
  A long path or reason stays beside its label.
- **Requests you answer while a reply runs:** they're now counted in that reply's top line, such as **1 request allowed**, instead of standing below it (#2593).
  Open the reply to see each one at its place in time.
- **Replacing thousands of places at once stays quick:** a comparison no longer stops the window for seconds after it (#2644).

### Fixed

- **Diffs load again after a restart:** when TeamRun's background process restarted while a long diff was loading, "Couldn't load the rest of some diffs." stayed until you pressed Retry.
  The diff now loads by itself once the process is back (#1267).
- **Smoother chats when a teammate adds a note to a long reply:** in a reply with hundreds of steps, the browser spends less time on styles while notes come in, about 30% less on Linux and 40% less on a Mac (#1374).
- **Smoother while you read an open step:** new words in a long reply's open step no longer make the window lay out the whole text above them again, so the window has less to do and draws more smoothly on a slower computer (#2399).
- **The app's databases stay locked:** on Linux and macOS, a teammate, a picture or a link that names one of TeamRun's own database files no longer makes TeamRun open it, which could drop the lock that protects the database from other programs (#2578).
- **Your place while you read:** when you've scrolled up in a long reply and a line comes in above the text you're reading, that text now stays where it is (#2593).
- **The whole result of what woke a teammate:** opening a long result of a sub-agent, or a long output of a command, in the row of the reply it woke now loads the rest; while it loads, or if that fails, the row says so and offers **Retry** (#2597).
- **Work on a line says when something is missing:** when the rest of a long file change or a long thought couldn't be loaded, only its start showed, and nothing said so.
  TeamRun now says that the rest is loading or couldn't be loaded, and offers Retry (#2602).
  A long thought in a reply's own steps says it too.
- **The names of files TeamRun couldn't put back can be read with the keyboard:** Tab now reaches the sentence above the message box, and its tooltip names the files (#2609).
- **A long message a teammate sent shows whole:** when you open such a message among a reply's steps, TeamRun loads the rest of it (#2616).
  While it loads, and when it couldn't be loaded, a line under it says so, with Retry.
  Before, only its start showed, and nothing said that the rest was missing.
- **A chat with many folded replies opens full:** its first frame could leave part of the view empty for a moment, with the missing rows a frame later.
  The view is now full from the first frame on (#2623).
- **The browser's history misses no page on a busy computer:** a page you opened by typing its address in a new tab could be missing from **History** when the computer was busy (#2625).
- **"Done" ends only the line you saw:** choosing **Done** on a line about files that couldn't be put back could also end a newer line for the same folder, when both came within the same millisecond or the computer's clock was set back in between (#2627).
- **No thin line under the buttons of an Azure DevOps pull request:** on a screen scaled to 125% or 150%, a line of the scrolled page no longer shows below them (#2633).
- **Local ACP commands with a saved value:** they answer again after TeamRun is restarted (#2639).
  Before, every reply failed with "Open TeamRun to use secrets on this machine", until the command was removed and added again.
- **Checkpoints leave the app's databases alone:** on Linux and macOS, a checkpoint, a comparison or a restore of a folder that holds TeamRun's own database files no longer opens them, which could drop the lock that protects them from other programs (#2644).
- **TeamRun quits faster on Windows:** with a project folder open, quitting takes about a second instead of more than three (#2644).

### Security

- **Password managers:** computer use can never be allowed to control well-known password managers and authenticator apps that show one-time codes (#2576).
  The list can't be complete.

## 0.0.40

### Added

- **Finish putting files back in a folder no chat uses:** when TeamRun stopped while putting files back, **Settings › Scratch folders › Files without a chat** says so and offers **Finish…** (#2482).
  It puts back the rest or undoes what it had started, and says what is in the way when it can do neither.
  Then you can also delete the checkpoints anyway.
- **See why a check failed:** in the Git view, choose a check of your branch's pull request on GitHub, and TeamRun opens a page with the run's jobs, its steps and each step's log (#2497).
  The failed step is open, and its log stands at the error.
  Before, a check always opened in your browser.
  A check that isn't a GitHub Actions job still does.
- **Steer a waiting message from another chat:** a message from a teammate that waits for its turn has a **Steer** button, which gives it to the running reply right away without stopping anything (#2499).
  It then shows inside that reply, where the teammate read it.
  The button shows only on a message that can go in, while a reply of Codex, Claude Code, Grok or Pi runs.
- **TeamRun names the folder with files it couldn't put back:** when another program changes a file during a rewind, both versions are kept, and a line above the message box names the folder with the other one, "Files not put back" (#2570).
  A click on the folder's name shows it, and the line stays until you choose **Done**, also after a restart.

### Changed

- **The first checkpoint of a big project is faster:** it takes about half as long (#2497).
  For 1,000 MiB of text, it took 5 seconds instead of 10 on macOS, 10 instead of 17 on Windows, and 5 instead of 12 on Linux.
  A new project's checkpoints can take more disk space at first, until TeamRun cleans them up in the background.
- **A clearer Rewind window:** while it restores files, it says "Restoring files…" and for how long (#2515).
  It says whether the next reply still knows what was said before, and it turns the box for the files off, with the reason, when they can't go back.
- **MCP servers:** a server's row says how many more providers can use it, such as "1 more can use it", instead of "+ 1 can" (#2540).
  A screen reader hears that too, and which providers the server is on for.
- **MCP servers:** both lists have the look of the other tables in Settings, without a frame or lines between their rows (#2562).
- **Only left clicks in terminals and code editors:** an agent that controls an app clicks there only with the left button (#2565).
  A right or middle click is refused with a clear message, and nothing is sent.

### Fixed

- **Smoother chats while a teammate works on a long reply:** in a reply with hundreds of steps, the browser spends less than half the time on its styles when a step comes (#1374).
- **Files you changed stay when a stopped rewind goes on:** when TeamRun stopped during a rewind and finishes or undoes it later, it no longer deletes or overwrites a file you edited, replaced or added since (#2482).
  A version that can't go back to its place is in the folder "Files not put back".
  A project folder you deleted meanwhile no longer comes back.
- **The Work panel leaves TeamRun's own data alone:** on macOS and Linux, it no longer opens TeamRun's own database files when they are in a project (#2482).
- **What to do when a sign-in can't be kept:** when your computer can't keep a GitHub or Azure DevOps sign-in, TeamRun now says what helps (#2497).
  It also says so when it can't keep a change to your list of accounts.
  Before, such a change was lost after a restart, and nothing told you.
- **Waiting for the Keychain:** when the Keychain on a Mac, or the keyring on Linux, takes long to answer, TeamRun says so, and goes on by itself once it does (#2497).
  Before, it could say that you're signed out of GitHub or Azure DevOps, and its start waited for the answer.
- **The line you press stays in place:** when you open a running step in a chat, its line no longer jumps down as the earlier steps appear above it (#2512).
  In a chat too short to scroll, it moves only as far as the chat can't scroll.
- **No slivers of a row above a heading that stays in place:** while a list scrolls, thin lines of its rows no longer show at the edge beside the row that stays (#2513).
  This covers the heading of a chat's temporary files, a reply's name line in the chat, and the end of the waiting messages.
- **A teammate stays in its own chat:** when a command, a sub-agent or a reminder starts a teammate's next turn, an `@Name` line for the one who asked from another chat no longer brings them into this chat (#2535).
  TeamRun tells the teammate that the line reached no one, as it does in the first reply.
- **Copying a long selection gets every message:** a selection that runs over messages the chat has scrolled away from is now copied whole, as text and as Markdown, and Quote puts all of it into the message box (#2537).
  When messages of the selection are still loading, couldn't be loaded or are too many, the chat says so at its top and copies nothing instead of leaving some out.
  The Activity, Changes and Plan panels do the same.
- **What is opened on a line of work shows all of it:** a long step, thought, text, sent message or file change, and what a sub-agent or command that woke a teammate brought, stayed shortened there (#2537).
  The line now loads the rest when it is opened, and says so with Retry when a text's rest couldn't be loaded.
- **The keyboard's place when a request is answered elsewhere:** the focus moves from the request to the line it goes into also while the chat is still opening, instead of getting lost (#2545).
- **A long chat's text stays in place as it appears:** it no longer creeps up by about a pixel right after the chat is opened (#2548).
- **The space above a line stays the same:** a line right under another line, such as a reply's under "From Bob", now has the same space above it from the first time a long chat is opened (#2548).
  Before, it stood closer until the chat was opened again.
- **A browser tab keeps its title:** when its page fails to load, the tab still shows the title it had, and it drops it once the address changes (#2552).
- **The keyboard's place when a request is answered while you're in another window:** back in TeamRun, the focus is on the line the request went into, instead of getting lost (#2554).
- **Teammates in several chats:** when work a teammate started for another chat's teammate ends after TeamRun restarted for an update, a line for that teammate no longer brings them into the chat, and its writer is told that it reached no one (#2555).
- **MCP servers:** in a narrow page, a server's row no longer runs past the right edge (#2557).
  A provider's name that doesn't fit ends with "…", with the full name in a tooltip, and the row's arrow and a provider's switch stay in sight.
- **Pages:** a page keeps every picture it names, also those for dark mode or a larger screen, which were missing before (#2574).
  When a page names a file it can't keep, such as a script or a video beside it, the teammate is told which one instead of showing a page without it.
- **Stop on Windows:** stopping a command of a local model or an added ACP agent no longer waits a minute or longer when Windows is slow to list its processes (#2589).
- **Long history:** a compaction, a summary or a hand-over no longer holds TeamRun for a second or more in a large database while it looks up the size of the model's context (#2592).
- **Chats open with everything in place:** a chat that other chats write to, or one with long replies, showed a nearly empty view for a second or more before its messages came; now the whole view comes at once, also when the chat opens at the place you left (#2599).

### Security

- **More programs an agent can never control:** on-screen keyboards, and well-known clipboard managers, launchers, text expanders and automation tools, can't be allowed any more, also when you allowed them before (#2565).
  The list can't be complete.
- **An agent leaves what you copied alone in web pages:** input an agent sends to a page in the browser never pastes, copies or cuts what you copied or selected (#2571).
  The agent is told to type the text instead.

## 0.0.39

### Added

- **Your own MCP servers with fx:** fx's teammates can use the servers you set up in fx: turn on fx's switch in Settings, on the MCP servers page (#18).
- **Reminders in Background tasks:** the panel shows the reminders Claude teammates set in the chat, with the teammate, the time, whether they repeat and their text (#2025).
  **Cancel** removes one at once, and it never starts a reply.
- **Fold Running and Reminders:** in Background tasks they now fold like **Finished**, each with its count, and TeamRun remembers it (#2025).
- **Files without a chat:** Settings, Scratch folders lists the files in TeamRun's folder that no chat uses, with their size and last change (#2057).
  You can look at them and move them to the trash; TeamRun never removes them by itself.
  Checkpoints that belong to no project can be deleted there too, and your files as they are now don't change.
- **Codex's free resets:** when Codex gives your account a free reset, its row in **Your providers** shows it, such as "1 free reset, use it by Dec 25" (#2304).
  Press **Use it** to get your limits back.
  TeamRun asks first, because you can't undo it.
  With several, you see each one with the name Codex gives it, and choose which one to use.
- **Links to a branch on GitHub:** a link to a branch shows as a chip, and its card shows the branch's latest commit and its newest open pull request in the same repository (#2475).
- **Suggestions in Command Prompt on Windows:** as in the other shells, it shows the rest of an earlier command in gray, colors the command you type and offers a list when you press Tab (#2475).
  This works with the default prompt; if you set a `PROMPT` of your own, it stays as it is, without suggestions.
- **Bookmarks in the browser:** the star in the address field keeps a page, and a Bookmarks page holds them all, with folders and a search (#2485).
  The address field's list shows the bookmarks that match what you type.
  TeamRun gives teammates no tool that reads or changes them.
- **History in the browser:** TeamRun keeps the pages you visit in tabs of your own for 90 days, on your computer only, and a History page finds them again (#2485).
  You can remove one page, a site or everything, or turn off **Save history** in Settings.
  Pages a teammate opened aren't kept, and TeamRun gives teammates no tool that reads the history.
- **Favorites on a new browser tab:** a new tab of your own shows the bookmarks you marked for it and the tabs you closed last (#2505).
  Ctrl+Shift+T, on macOS Cmd+Shift+T, opens the tab you closed last again.
  Nothing is loaded from the web for it, and **Show favorites on a new tab** in Settings turns it off.

### Changed

- **Docs for updates, network folders and Codex's requests:** the pages now say that background tasks go on through an update of Claude Code, when TeamRun leaves a folder or file on a network share alone on Windows, and who answers Codex's requests (#1144).
- **Docs for retries, checkpoints and Claude Code's variables:** the providers page says what a Claude Code reply shows while it retries, when a refused API key or sign-in stops it, and which of your environment variables a chat keeps.
  The projects page and the command line say forgetting a project deletes its checkpoints (#1144).
- **Docs for teammates and their tools:** the pages now say how to change a teammate's model and effort for one chat, that teammates can change their organization, and which servers a teammate gets as a read-only sub-agent (#1144).
- **Docs for GitHub:** the Git page says a message that is only a link to an issue or a pull request shows its card, and that the Work view names a repository your sign-in can't see (#1144).
- **Cancel:** the button that leaves a question or a form without doing anything now says Cancel instead of Close (#2389).
  While a provider installs, its window's own button says Close, since the install goes on, and only the install's button says Cancel.
- **Long last replies show their end first:** a chat that opens at its end shows the end of a very long last reply first and fills in the rest above it, while the lines you read stay in place (#2465).
- **Buttons in one order:** the app's own questions show Cancel or Close first and the main button last, at the right (#2475).
- **Large chats show sooner:** a chat that opens draws the messages you see first and those above and below them right after, and the first chat you open no longer waits for the part that reads Markdown (#2495).
- **Shortcuts in a scratch folder say where they go:** each shows the end of its path, with the whole path in its tooltip, and says when that file or folder is gone.
  In a row with two lines, everything stands on the first (#2506).
- **No check beside a line's time:** a line that folds messages, a finished sub-agent or a finished background task no longer shows a green check when a reply in it said nothing; open the line to see what is in it (#2519).
- **A teammate hears that its message reached no one:** when a teammate answers someone from another chat with an `@Name` line that can't get there, TeamRun tells it, so it can send a message instead (#2521).
  The chat shows a line such as "Told Bob that its message didn't reach Alice".

### Fixed

- **Faster drags of a large chat's scrollbar:** more messages are drawn in their quick form while the chat flies past, also when no other message like them is in view (#1036).
- **Faster drags through stopped and failed replies:** replies that were stopped, that failed or that have no text are drawn in their quick form too while a large chat's scrollbar is dragged, and still say what happened to them (#1036).
- **Shorter drags of a large chat's scrollbar:** when messages load or one changes, TeamRun works out again only how the messages around them are grouped and folded, instead of the whole chat's (#1036).
- **Activity, Changes, Plan and Sub-agents show what they can when TeamRun's database is damaged:** each panel lists the replies TeamRun can still read, and one line says that it can't read some messages of the chat (#2017).
  Before, one unreadable message left the whole panel empty, with a Retry that didn't help.
- **Restore the backup from the reply:** a reply that failed because TeamRun's database is damaged offers **Restore the backup** under its error, while there is a backup that passed its check (#2017).
- **Pull request icons come soon after the start:** TeamRun now keeps the folders each reply worked in, so it no longer reads every chat's replies again at each start, and one very large chat no longer holds up the icons of the others.
  After the update, it does this once more for each chat (#2306, #2326).
- **Unreadable steps come back:** when TeamRun can't read a step of a message, it brings the step back from the older daily backup by itself, as it does for other lost parts (#2356).
- **Long runs of replies:** a new reply shows up to three times as fast in a chat where hundreds of replies stand under one name (#2416).
- **A long sub-agent result holds the window up less when it opens:** a result of more than about 12 KB shows its first part at once and the rest right below it, as only very long ones did until now (#2419).
- **A chat with one very long text opens again:** a message that held several megabytes without a space, such as a picture written into its text, could keep the whole chat from opening (#2421).
  Such a text can no longer stop TeamRun from reading a command's output or a message's mentions either.
- **A chat with Codex that works all day no longer takes more and more memory:** TeamRun kept every finished reply until the chat had been quiet for 30 minutes, and now lets each one go as soon as it and everything it started have ended (#2423).
- **The text you read in an opened live step stays in place when the next step starts:** it moved by about a row, since the opened step moves into the reply's list of steps then (#2425).
- **A sent message's buttons can be pressed again:** when you move from a message you sent to its Copy button in the gap below, the buttons stay, whatever stands under the message (#2469).
- **Only the message under the mouse shows its buttons:** a message you sent while a teammate was replying no longer shows the reply's buttons too, and a button you clicked doesn't keep another message's buttons in sight (#2469).
- **A page in the Browser no longer crashes** when an address is opened, or on back, forward and reload, while an earlier page is still loading after a teammate worked in it (#2475).
- **A merged pull request no longer stays "Open" in a chat:** the chips of pull requests, issues and unfinished runs are read again when you come back to the window (#2475).
- **Apps you opened from a terminal stay open on Windows:** the first start after a crash no longer ends them, which could lose unsaved work (#2475).
- **A branch shows only its own pull request:** one from a fork whose branch has the same name no longer takes its place, and **Switch to branch** is off for a pull request from a fork (#2475).
- **Programs in Command Prompt on Windows count as work:** an update or a quit asks before it ends one, as it does in the other shells (#2475).
- **Checking for updates on Windows:** a check that the system refuses for a moment is tried again instead of failing (#2475).
- **Cards of GitHub Enterprise items open on your server:** no link of such a card opens on github.com any more (#2479).
- **A shortcut pressed in a page's full screen works as anywhere else:** its command runs once the page has left full screen, so what it opens or focuses stays in front (#2479).
- **TeamRun quits cleanly when you log out or shut down on Linux:** it no longer crashes when the system stops all of its processes at once (#2479).
- **Clicks in a Browser page are no longer lost:** a click, a double click or a drag now reaches a page that has just moved in the window while the window is busy (#2479).
- **A page's pop-up no longer stays open and empty in a tab a teammate works in:** it closes when it moves on to a site the tab may not open (#2479).
- **The Browser tells you each time a page may not download a file:** a second try within a second of the first no longer goes unnoticed (#2479).
- **A setting that couldn't be saved as TeamRun quit is told at the next start:** the notification "Couldn't save a setting" names it (#2479).
  Before, TeamRun started with the old value without a word.
- **Ad blocking keeps its last good list:** when the connection breaks while a filter list downloads, TeamRun no longer takes the half list for the whole one (#2485).
- **A tab of yours opens any site again sooner:** after a teammate worked in it, the tab stays with the sites you allow until you go on in it yourself, and now a link you press to one of those sites counts as that (#2485).
- **A double-click always keeps the tab:** a double-click on a chat in the left menu, on a chat's name or link in a reply, or on a question from another chat keeps its tab also on a slow computer, where it could stay a preview (#2492).
- **A very long text without a space no longer freezes the window:** a message or a text you write that holds one, such as a picture pasted as text, shows and takes your typing at once (#2495).
- **A right-click menu stays where you scrolled it:** it no longer jumps back when the window changes size as the menu opens (#2495).
- **One-line rows read as plain words:** the row of a message from another chat, a teammate's last words on its organization card and other one-line previews no longer show `**` and other Markdown marks when bold, italic or linked words contain code (#2500).
- **The Quote button is easy to read in the dark theme:** the button beside selected text has a solid background, so the text under it no longer shows through (#2509).
- **Work handed to a teammate that can't answer:** when its provider is turned off, signed out or deleted, the chat now says why nobody answers, and the teammate that handed the work over is told too (#2527).

## 0.0.38

### Added

- **Daily backup:** once a day TeamRun makes a checked backup of its database, and Settings, TeamRun, Data says when the last one was made and how large it is (#2031).
- **Repair:** when TeamRun's database lost part of a message, TeamRun brings it back from the older daily backup by itself, in an open chat too, and keeps that backup until a new one has everything it has or you let it go (#2031).
- **Restore:** when its database is damaged, TeamRun offers to restore the last good backup, and nothing starts by itself afterwards (#2031).
- **What a command leaves running:** when a command ends but a program it started runs on, such as a dev server, that program shows in a row of its own under Running in Background tasks, with its output and a Stop that ends it (#2193).
- **Quote from a chat:** select text and choose Quote beside it to answer it in the message box (#1604).
- **A menu on selected text:** right-click selected text for Copy, Copy as Markdown, Quote, Quote in a new chat and Search the web (#2267).
- **Search from the browser's address field:** type words and press Enter to search with DuckDuckGo, Bing, Google or Brave Search (#2300).
  A list under the field shows what Enter does and the open pages that match.
  The engine's own suggestions are off until you turn them on in Settings, since they send what you type while you type.
- **Downloads in the browser:** a tab of your own now downloads files, and a list beside the address field pauses, resumes, cancels, opens and shows them (#2300).
  A download you didn't start waits until you allow it, and teammates never download files.

### Changed

- **Less empty space in a very fast scroll:** a chat now draws its messages much sooner while you scroll through it very fast, so far less empty space shows on the way (#1476).
  They look as always, except that code gets its colors, and buttons and links work, as soon as the scroll slows down.
- **Steps look the same everywhere:** the Activity view shows a reply's steps as the chat does, as plain rows whose output opens to ten lines and scrolls in place, without a box of its own and without Show more (#1569).
  A step says so when it failed, was denied or still runs.
  The steps inside a sub-agent do the same, in the chat too, without their depth, a sign or a dividing line.
  A sub-agent's failed command gives its exit code after its title.
- **A sub-agent's whole result:** opening it shows all of its text, as a reply's text, instead of its first six lines with Show more (#1569).
- **Labels in the interface font:** a teammate's work branch, a running reply's time and the path in a request to change files no longer use the code font, which now marks only code, commands and their output, and values to copy (#1778).
- **One row size in every list:** chats, projects, background tasks, pages, pull requests, menus and settings now have rows of the same height, gap and corners, and buttons and fields are as high as a row (#2166).
  They grow together with "Interface text size".
- **Colored line counts in the Work panel:** added lines are green and removed lines red, for pull requests and uncommitted changes (#2166).
- **An opened thought says its first line once:** where the title already shows the whole first line, the opened text starts with the second, in the chat and in the Activity view (#2179).
  It stays whole while the title is cut or says something else, and in a list where the opened text takes the title's place.
- **Asked before a network folder is looked at, on Windows:** when a teammate asks to open or add a folder on another network share than the chat's folder, also through a link or a mapped drive, the card shows at once, and TeamRun looks at the folder only after you allow it (#2303).
- **Ended replies say so:** a reply that has ended says "Worked for" with the time it took, also while a background task or sub-agent it started still runs (#2329).
  Only the button at the row's end, such as **2 tasks running**, shows that work, until the last of it ends.
  A line of messages from other chats does the same.
- **Calmer tables in Settings:** tables no longer draw lines between their rows, and the background of the row under the pointer or an open row has round corners (#2335).
  A row's text and its buttons stand on one line at every text size.
- **Urgent messages fold too:** a teammate's urgent message now shows as one small line where the reply read it, such as "1 message from Bob · Urgent · 12:09 PM ›", instead of a card with its whole text (#2343).
  With **Show only a reply's last text** on, it's behind the reply's arrow and counted in the name row.
  An urgent message that waited shows **Urgent** in its row as well.

### Removed

- **Show organization in the View menu:** it opened only your first organization, so it's gone, from the command search too (#2330).
  Open any organization from the Explorer, under **Organizations**.
- **The browser's loading line:** the blue line under the address field is gone, since many sites draw one of their own right there (#2446).
  The ring in the tab still shows that a page loads, and Reload still turns into Stop.

### Fixed

- **Less work while a large chat's scrollbar is dragged:** TeamRun finds a chat's messages by an index instead of going through all it holds, and tells whether two replies are by the same author from their ids alone (#1036).
- **Space comes back faster on a slow disk:** after you delete chats, TeamRun's database file shrinks in minutes instead of hours on a disk that is slow to save (#1531).
- **Time beside a reply:** the time in the margin shows only while you point at that part of the reply, not at a message of yours inside it (#2166).
- **A first chat opens at once on a slow disk:** Start chatting and New chat no longer wait until the new teammate and the empty chat are safely on the disk, which could take several seconds (#2187, #2400).
  A message you send still waits for the disk before a teammate gets it.
  If the disk stays busy or refuses the change, the notice "Waiting for the disk" still tells you.
- **No Codex download left running:** on macOS and Linux, a `git` that Codex started for its plugins is now asked to stop when Codex ends, instead of running on without it (#2194).
- **No more empty space in a chat with many messages from other chats:** opening such a chat, or closing a long group of messages in it, could leave only one row visible and the rest of the view empty (#2233).
- **Less empty space around a waiting message:** a message from a teammate that waits under a working reply now stands as close to the reply's last line as the reply's steps stand to each other (#2240).
  It starts at the edge of the reply's text, and the space between it and the message box is just as small.
  Your own waiting message now stands as close to the reply as a sent one.
- **Names in a quote ask no one:** a teammate named in a line that begins with `>` is no longer asked to answer (#2269).
- **Background commands after a Claude Code update:** an update no longer ends the background commands your teammates run (#2272).
  The chat goes on with the version it started with until its commands have ended, and the next message then starts the new version.
  On Windows, an update of a Claude Code installed with npm still ends them, and the note now says that the update did, not that the provider signed out.
- **The window no longer stops when a very long sub-agent result opens:** the first part shows at once and the rest follows below it, while your selection and your place stay, and Copy always copies the whole result (#2291).
- **Put any row of the Explorer where you want it:** a teammate can go anywhere among its unit's teammates, and a unit anywhere among the units, also when some of them are under another teammate or unit (#2292).
  Before, such a row moved only beside those under the same teammate or unit, and nothing said why.
  Whom a teammate reports to doesn't change.
  A row dragged quickly past the end of its list lands at the end, a row stays inside its own list, and the Explorer scrolls while you hold a row at its top or bottom edge.
  Starting a drag near the end of the Explorer no longer makes it jump, which put the row in the wrong place.
  The other rows stay as they are while you drag one, and a chat started meanwhile shows once you let go.
  No tooltip opens while you drag.
  While you drag an organization, a unit or a project, only its own row follows the pointer, so you see where it goes.
- **Chats open at once after the start:** a chat opened right after TeamRun's start no longer waits up to 5 seconds for its messages while TeamRun reads which folders every chat worked in (#2299).
- **Network paths a tool names:** on Windows, TeamRun no longer looks at a file on a network share that a tool names, unless the share also holds one of the chat's folders (#2301).
  The reply then says that its list of changes isn't complete.
- **Even space under a line of other chats' messages:** your message now stands as far below such a line as always, also when a reply read another message of yours just before (#2307).
- **The scrollbar reaches a chat's first message:** dragging the scrollbar to the top of a chat with very long replies now shows its first message (#2317).
  Before, the view stopped a little below it, and you had to scroll further.
- **Cleaner rows after a restart:** the rows at the end of a chat, such as a failed reply from another chat and tasks that were stopped, now stand as one even list (#2320).
  A failed reply without a text starts with "From" too, like every other line from another chat.
  A reply's name, department and time stay on one line, and a long name ends with "…" in a narrow chat.
  The note under it, such as why a chat wasn't woken, shows whole.
  The opened rows of finished tasks and messages stand as close as other lists' rows, and say their time only when it differs from the time in the line above.
- **Links within a documentation page:** a link to a section of the same page works, where it showed as its source text (#2332).
- **Less work to draw long texts:** the chat's styles no longer search a message's whole text each time something is added to it (#2333).
- **Whole names in narrow chats:** a name or department that ends with "…" in a row from another chat shows its full text in a tooltip (#2340).
- **The full text of cut names and paths:** more names, titles, folders and commands that don't fit in their place now show their full text when you point at them (#2346).
  A teammate's details show a long name and place whole, on more lines.
- **A mapped drive counts as the share it leads to, on Windows:** when a teammate's tool names a file on a drive that leads to another network share than the chat's folder, TeamRun leaves the file alone, as it does for the share's own path, and says that the reply's list of changes isn't complete (#2349).
  Before, a share that didn't answer could hold TeamRun up.
- **A running reply whose text shows as it's written takes less work:** TeamRun no longer measures a message's name line again each time the message grows, so the page is laid out about a quarter less often in a short reply (#2371).
- **Files on some cloud drives are recognized sooner on Windows:** with many PowerShell modules installed, TeamRun could wait up to 30 seconds and then give up when it asked Windows what kind of drive a file is on (#2372).
  It no longer searches those modules.
- **Even lines after Stop agents:** the lines that say **Waits for Resume** above the message box now stand as far apart as the rows of every other list (#2381).
- **Smoother while a long reply is written:** with "Show only a reply's last text" off, new words no longer make the window read the whole text above them again, so it draws more than one and a half times as often under a very long text (#2399).
- **A large image an agent made no longer goes missing:** when TeamRun had been running for long, an image of several megabytes could be left out without a word (#2401).
  If an image file can't be read, TeamRun's log now says what kind of error it was.
- **An install or an update no longer fails when the server closes a connection just before it answers:** TeamRun then asks once more, instead of saying at once that it couldn't reach the releases (#2405).
- **Codex asks you again in Default mode:** from Codex 0.180.0 on, Codex could answer its own requests in a chat, such as for internet access or an edit outside the project, instead of asking you (#2436).
  TeamRun now leaves them to you, also when your own Codex settings name another reviewer for the whole chat.
- **Computer use on a slow Mac:** a teammate's request to control an app no longer fails while macOS is slow to start the input process; its card comes later instead of not at all (#2446).
- **A steady list in a fast scroll:** rows no longer jump after a slow moment while you scroll up fast, and a jump to a list's end shows its last row (#2446).
- **A smoother window with Settings open:** while a table of Settings is open, such as the one of what each provider can do, other changes in the window no longer make it work through every cell of the table again (#2446).

## 0.0.37

### Added

- **About and Exit in the menus:** on Windows and Linux, **Help › About TeamRun** opens Settings on About, which tells the version (#2090).
  File ends with **Exit** on Windows, and with **Quit** on Linux, where its key is Ctrl+Q.
- **Documentation from Help:** **Help › TeamRun documentation** opens TeamRun's documentation in your browser (#2090).

### Changed

- **A slow disk no longer stops the app:** saving waits for the disk beside the app's work, so TeamRun keeps answering while the disk is busy (#1593).
  What you send, answer, approve or change still shows as done only once it's on the disk; after a power cut a running reply may miss its last moments.
- **A disk that fails loses nothing you send:** TeamRun waits for the disk, tells you when that takes long, and goes on by itself (#1593).
  While your message waits, Stop takes it back into the message box.
- **A queued message that can't be sent on a full disk** keeps waiting and goes out by itself once the disk works, no longer tried without a pause (#1593).
  It stays in sight above the message box until it's in the chat, also after you stopped it.
- **A message you send while a teammate works gets its answer right away:** the teammate answers it in a short message of its own before its next step, and then goes on with the work (#2075).
  It does so with Claude Code, Codex, Grok, Pi and fx, which take a message during a running reply.
  With Claude Code and Pi it answers with a tool of TeamRun's, so the answer reaches you word for word, and never only in its thinking.
  With **Show only a reply's last text** on, that answer stays under your message, while the reply runs and after it ends.
- **A calmer Background tasks panel:** running tasks come first, and **Finished** below them starts folded with its count and opens to the newest ten (#2119).
  Each task is one plain line with its name, its time and **Stop**, and once it ends a sign in Stop's place says whether it worked, failed or was stopped.
  Open a task for its command and its output, which starts at its end and follows new lines.
  The rows you point at stay in place while tasks start and end.
  **Delete finished tasks** asks before it deletes them and keeps a task that ends meanwhile, and the new setting **Show finished tasks**, under Settings › TeamRun › Chat details, hides them and keeps their output.
- **Choose a scratch item with a click anywhere in its row:** in the Scratch folder dialog, the whole row ticks or clears its box, not only the box itself (#2143).
- **One short folder menu:** a chat's folder menu is one list: its main folder, its extra folders and its scratch folder, each with its buttons at its end (#2155).
  Choose the main folder or an extra folder to show it in Finder, File Explorer or your file manager, or the scratch folder to see what is in it.
  Paths in your home folder start with "~".
  TeamRun now asks before it detaches or removes a folder, and deletes nothing in it.
- **Background tasks** now share one count in the chat, such as "2 tasks finished", whether TeamRun or the provider started them (#2178).
  The row still says how many failed and counts sub-agents and reminders separately.
- **No Layout button on macOS:** the top bar no longer shows it there, since the View menu lists every dock and panel, with a check on each open one (#2231).
  On Windows and Linux the button stays.
- **Background tasks:** pointing at a task whose name is cut off now shows its full name instead of its command (#2246).
  A name that fits shows no tooltip, and the command stays in the opened row.
- **Answered requests join the collapsed messages:** in a teammate's Organization chat, permission requests and questions that you answered for its reports go into the line of collapsed messages around them, counted by their answers, such as **2 requests allowed, 1 denied** (#2268).
  Open the line to see each request at its place in time.
  A request that still waits stays outside, with its buttons.
- **No repeated chat name:** where a row names a teammate, it no longer shows the default title of that teammate's own Organization chat beside it; in a request's row the teammate's name opens the chat (#2268).

### Fixed

- **Less memory in a window with many busy chats:** once the long outputs of finished steps in all open chats pass 32 MB, the window lets go of those that are off the screen, and reads one back when you open its step (#1326).
  A step you left open keeps its output, and so does every chat in which you have text selected.
- **`teamrun search` says when a text is too long:** it now asks for a shorter part of the text, instead of saying that no chat has it (#2027).
- **Times in usage limit notes:** the note under a reply that stopped at a usage limit, and the list of accounts TeamRun tried, now show when each resets in your own time format, with the date when it's another day (#2044).
  The notification of such a reply does too.
  Notes from before this version keep their 24-hour times.
- **Times in the chat's own lines:** the lines that say a teammate's context was reset, its session was compacted, its settings were set for the chat, or it waits for your answer now show the time in your own time format too (#2044).
  They showed AM and PM even when you chose 24 hours.
- **Steer** now shows the teammate's name again below your message (#2074).
  Each part of the reply has its own time, arrow and Copy button.
  On a narrow line, the token count shortens first.
  Point at a shortened status to read it in full.
- **Less memory in busy chats:** once a step has finished, the window no longer keeps the output it showed while the step ran (#2083).
- **Closing a chat's tab frees its memory at once:** the window no longer keeps the chat's messages until another chat has loaded, or for good when it was the last one open (#2083).
- **What a teammate reads of a chat:** a message you send into a running reply now stands where it came in, with the reply's texts before and after it, and not after the whole reply (#2159).
  A reply's separate texts are separate paragraphs, and `list-messages` shows each message's time.
- **Messages sent into a reply that reaches its usage limit:** the provider that goes on with the reply now gets them too (#2159).
- **Stop a whole chat:** Stopping a chat now also stops the helpers that work on after their reply has ended, and when a provider refuses, that reply's own Stop still works (#2165).
  `teamrun cancel` and the teammates' tool now name what they stopped, replies, helpers or both, and say that none was working only when none was.
- **A double-click keeps a teammate's tab open:** a double-click on a teammate in the Explorer now keeps the chat's tab open, as on a chat (#2169).
  A double-click on a blue dot, on a question from another chat above the message box, and on a chat in the list of replies a restart cut does the same.
  Ctrl+Enter, or Cmd+Enter on macOS, does it from the keyboard.
- **Helpers after a Stop:** A helper of an ended reply now always shows what is true: its own end, also when that comes after a Stop, and running again once it starts another turn (#2172).
  Such a turn can ask for permission and be stopped like any other, and when a helper's last state couldn't be saved, the next Stop saves it.
- **A chat's Browser page stays usable after the chat moves:** when a chat moves to a project while its page is open, its teammates can go on in that page, and open and close it as before.
  Until that page is closed, it keeps the sign-ins and allowed sites it was opened with; the chat's next page uses the new project's (#2176).
- **Panels after a sent message:** a page or panel a teammate opens right after you send your message now opens, instead of being refused because you were typing (#2182).
  A key you press after sending still holds it back for two seconds, and so does text in the message box.
- **A reply or command ends with its program:** a program that leaves another one running behind it, such as a server or a download, no longer keeps its reply, command or check waiting until that one ends too (#2186).
  Everything the program itself wrote before it ended is still shown.
- **Space around pictures in a reply:** the next row now also starts at the usual distance below a picture that ends a list written without blank lines, and rows of pictures that can't be read stand as far apart as rows of other pictures a reply wrote (#2189).
- **Move to background right after a Codex command starts:** TeamRun now waits until Codex keeps the command running on its own, instead of sometimes ending it (#2195).
  A Codex that has no list of its running commands still can't tell TeamRun, so there a very early move can end the command.
- **A double-click on a chat's name keeps its tab open:** a double-click on a chat's name in a line, such as **from First** above a message from another chat, or on a link to a chat in a text, now keeps that chat's tab open (#2199).
  The second click no longer presses anything in the chat that has just opened.
  Ctrl+Enter, or Cmd+Enter on macOS, does it from the keyboard.
- **A waiting message that couldn't be sent:** its menu with **Edit**, **Send now** and **Remove** now always shows, without pointing at the message (#2208).
  The reason stands under the message at the right, where **Waiting** stands.
- **One right edge in a narrow chat:** the messages you sent, the replies, the waiting messages and the message box now end at the same edge at every width (#2242).
  In a narrow chat, messages and replies get up to 40 px more room.
- **A flood of output holds up nothing else on Windows:** while a program wrote its output faster than TeamRun could read it, other replies and Stop took longer, and in the worst case waited until it ended; now they go on (#2250).
- **Delete finished tasks tells you when it fails:** when the background tasks of a chat can't be deleted, for example because the disk is full, they stay in the list and the reason shows above them (#2257).
  Before, they left the list and were back after a restart.
- **Taking back access that Computer Use remembers:** TeamRun says it's done only once the change is saved, so the access can't come back when the computer stops a moment later (#2265).
  If it can't be saved, such as on a full disk, Noldova Desktop still shows its notification.
- **A stop ends only what TeamRun started:** when a command of an added ACP agent had ended and left a program running, TeamRun could take a later program that got the same process id for one of its own, and end what that one had started; now it goes by the moment the command itself ended (#2275).

## 0.0.36

### Added

- **Providers update by themselves:** TeamRun installs a provider's new version once it has been the newest one for a day, and a notification says which provider it updated (#1112).
  Codex waits until nothing uses it, and replies already running go on.
  When an update fails, a notification says why, the version you had stays in use, and TeamRun tries again later.
  Choose **Ask** in Settings › TeamRun › **Update providers** to be asked first.
- **Long and background commands for local models:** a Local models teammate's command is no longer stopped after 2 minutes: it goes on in the background, and the model is told when it ends (#1761).
  The model can start a command in the background, read its output and stop it, and you can follow it, stop it or move a running one there.
- **Questions from local models:** a Local models teammate can ask you questions in a card, with options to choose from and room for your own answer (#1764).
- **Urgent messages between teammates:** a teammate can mark a message to another chat as urgent, to stop or correct work that runs there (#1894).
  It goes into the running reply, which shows it where the teammate read it, with **Urgent** beside the sender's name.
  When the reply can't take it, it's the next message after yours.
- **Teammates can read the settings a chat uses:** the lists of chats and teammates that teammates and the command line read now say which provider, model, effort, speed, context window and mode each teammate's next reply in a chat uses, and which of them are set for that chat only (#2045).
  When the last reply really ran with another model or effort, the list names those too.
  A teammate also reads the settings its own reply runs with, with `teamrun_own_settings` or `own-settings`, so it signs issues, pull requests and commits correctly.
  `list-teammates --json` now gives only the first line of a teammate's role, as its text does.
- **Manage teammates in a chat's + menu:** **Add chat member** ends with **Manage teammates**, so with no teammates yet it leads to where you make one (#2086).
- **It's harder for sites to follow you from one to the next:** TeamRun's browser blocks other sites' cookies, tells other sites only which site you came from, and asks every site not to sell or share your data (#2173).
  It's on by default, and Settings' Browser page and the shield in the address field turn it off, everywhere or for one site; a page that's already open follows a change in Settings once you reload it.
  One more filter list, AdGuard's, blocks trackers that hide behind a name of the site's own.
- **Your own browser tabs open any public site:** a site's links, forms and sign-ins no longer stop at a site you haven't opened before (#2173).
  A teammate still opens only the sites the workspace allows.
- **Signing in to a site with another account works:** when you press such a button, the provider's page opens as a small window that can answer the site (#2173).

### Changed

- **Shorter tabs for Organization chats:** the tab of a teammate's Organization chat has the Organization view's icon and only the teammate's name (#1437).
  Its tooltip says where the teammate sits: the organization, each unit and the teammate.
- **The end of a long reply holds TeamRun up less:** storing its long output compactly now happens beside the app's work, after the reply is saved (#1593).
- **More of your own Claude Code settings:** a chat with Claude Code now keeps 32 more of the `CLAUDE_CODE_*` variables you set, such as `CLAUDE_CODE_AUTO_BACKGROUND_TIMEOUT_MS` and `CLAUDE_CODE_SUBAGENT_EFFORT` (#1833).
- **A chat's own pull requests in the Work view:** their group now shows a chat sign instead of an avatar with the title's first letter, so it no longer looks like a teammate's (#1838).
- **A smaller app:** TeamRun no longer ships the Anthropic SDK, 7.5 MB that nothing in it used (#1978).
- **A calmer Scratch folder dialog:** with many items it no longer takes the window's whole height; its list scrolls under its own header, and the path and the buttons stay in view (#2122).
  It has no lines or frames anymore, and the row under the pointer and the chosen rows have a background.
  Folder paths there and in the chat's folder menu are in the same font as the text around them.

### Fixed

- **Search respects spaces around words:** searching for `" AI "` in chat titles and messages finds "AI" at the start or end of a line and between spaces, and excludes "main" and "(AI)" (#1382).
- If you close **Edit teammate** while the model list is loading, the dialog no longer keeps a closed chat in memory until the list arrives (#1521).
- **Pictures keep their place in a chat:** a picture you attached, one a teammate generated, linked or wrote, and a screenshot of a page now have their full place as soon as a chat opens, so the text below no longer moves down when they appear (#1700).
  Pictures saved before this version still take their place once they are read.
- **Auto mode on your own model server:** a chat on a Claude Code provider with a **Server address** now checks its calls with that server's model, also when you set `CLAUDE_CODE_AUTO_MODE_MODEL` (#1833).
- **Permission requests in chat** now say when TeamRun denied a request because of the permission mode (#1845).
  The card explains whether the mode changed or already ruled out the action.
  A stopped reply no longer looks like a personal denial.
  Earlier answers keep their original wording.
- **Stop with a message waiting:** when a background command of a Grok teammate ends after you stop its reply, the teammate now answers your waiting message first, and no longer writes a reply nobody asked for (#1941).
- **A step that can't be read keeps its saved data:** when a finished reply was saved again, as when its plan was approved, a step TeamRun couldn't read lost what was still stored of it (#1955).
- **Local models' commands on Windows start at once:** they no longer wait up to half a minute when many PowerShell modules are installed (#1980).
- **Unsaved text when a window stops responding:** closing the window or quitting now asks before text in the message box that isn't saved yet is lost (#1985).
  **Keep open** keeps the window and your text, and **Close anyway** closes without it.
- **A drive that doesn't answer no longer holds TeamRun:** opening a chat with pictures on a network drive that is gone made the whole app wait; now only those pictures say that they could not be loaded (#1992).
- **Computer use on a slow Mac:** a teammate's request to control an app no longer fails because the Mac takes longer than 15 seconds to start controlling it, as long as the start keeps moving (#2001).
  Each step of the start now has 15 seconds of its own, and when one takes longer, the message names it.
- **Local models' commands from any PowerShell module are fast on Windows:** once TeamRun has had PowerShell look through the installed modules, about 40 seconds after the first command, they no longer take up to half a minute each (#2003).
- **Pi's sign-ins survive a quit at any moment:** TeamRun no longer writes Pi's sign-in file in place, so closing TeamRun, or a crash, can't leave the file empty or cut short (#2013).
  Quitting now also waits until TeamRun's own entry is out of that file.
- **An added agent installs again after a removal that was cut short:** if TeamRun stopped while it removed an agent, adding the agent again could leave it with missing files (#2014).
  Now it's installed whole.
- **A leftover download folder no longer stops an install:** when a folder that an earlier install of a provider's tool left couldn't be deleted, every later install of that tool could fail (#2014).
  Now the install goes on, and the folder is tried again next time.
- **A Claude teammate's reminder now comes when it's due, also after a long pause or a restart:** a reminder that a teammate set for itself was lost when it was due after its chat had been quiet for 30 minutes, or while TeamRun was closed (#2020).
  TeamRun now keeps these reminders and opens Claude Code again three minutes before the next one.
  It also shows each reminder's time as it shows every other time in the chat.
  One that came due while TeamRun was closed or the computer slept starts its reply afterwards, once, and says the time it was due.
  When you stopped the teammate's reply or turned its provider off, the chat shows a one-time reminder and why it started no reply.
- **A chat on a damaged part of the database opens:** it shows every message that can be read, and "TeamRun can't read this message." in the place of the others, instead of none of them (#2021).
- **A message you sent stays visible when its reply can't start:** the chat shows it and the reply's error, also when the reply itself can't be saved (#2021).
- **A step whose saved data is partly gone says so:** it says "Some of this step's saved data is missing." and no longer that TeamRun kept it (#2021).
- **A damaged database is called that:** TeamRun says "TeamRun's database is damaged." and no longer "database disk image is malformed" (#2021).
- **Slow commands on Windows:** a teammate's command in a Command Prompt terminal starts at once instead of after 3 seconds, and one in a Windows PowerShell terminal without shell integration no longer searches every module first (#2033).
- **A terminal's log:** quitting waits until the log of a teammate's terminal has its last output (#2033).
- **Opened steps stay in place while a chat scrolls:** when a running reply's second step joins the one you opened, the words you read no longer jump by a few messages if the chat scrolls at that moment (#2047).
- **Space under a reply in an opened group:** with "Show only a reply's last text" on, a reply under an opened "1 message from …" row keeps its space to your next message, to another teammate's reply and to the end of the chat, as it does when the group is closed (#2050).
- **Scroll bar of waiting messages:** the scroll bar beside the messages waiting above the message box now starts at the top of their list and ends just above the last message's status, such as "Waiting"; before, it was too short at both ends (#2053).
  Waiting messages also stay in line with the message box while the list scrolls.
- **Jump to latest stays by the message box:** the round button that takes you to the newest message always stands just above the message box, also while messages wait there, and no longer moves up into the middle of the chat (#2054).
  Its circle now shows over any message, at rest and with the pointer on it.
- **Starting without your database no longer deletes files:** when the database was missing or an older copy was put back, TeamRun removed the work folders, attachments, scratch folders and pages of every chat it no longer knew (#2055).
  A start now finishes only the deletes you asked for, and leaves every other file where it is.
- **Empty chat page:** the page now shows TeamRun's linked diamonds in both light and dark themes (#2059).
- **Reply progress** now has equal space on both sides of the green dot at every text size (#2062).
  When work ends, the middle dots have matching spacing and the words stay in place.
- **Messages sent while an update is prepared aren't lost:** such a message waits and is answered after the restart, or at once when the update is given up (#2071).
  A reply that the update ends keeps what it had done and says so in plain words.
- **A teammate can close its chat's Browser page:** closing it failed every time (#2073).
  Now a teammate closes its page once it no longer needs it, and its next step in the Browser opens it again.
- **Chats read in the order they were answered:** a message that waited while a later one was answered now stands with its reply below that answer (#2076).
  Before, it kept its old place, so a message you steered into its reply could stand above your earlier question.
- **A message sent into a running reply is answered once:** a teammate no longer gets it again with its next turn, and answers it a second time, when another message was already waiting (#2078).
- **A finished thought opens whole:** opening a thought's step in the Activity panel after its reply has ended now shows its whole text at once, instead of typing it out again letter by letter (#2081).
- **Less memory for chats with long replies:** the window no longer keeps an old copy of a chat's last replies, with all their steps, beside the current one (#2083).
- **One Start menu entry on Windows:** TeamRun now has a single entry, right in the Start menu instead of in a folder, and uninstalling removes it (#2084).
  An update moves the earlier entry.
- **A new chat with no provider yet:** it no longer asks for a Codex provider you never chose.
  It says that a chat needs a provider, names the ones TeamRun finds on your computer, such as Claude Code or Grok, and takes the first one you add (#2085).
- **A signed-out provider doesn't get your message:** the message box keeps the message until the provider is signed in, instead of sending it to an error (#2087).
  When a sign-in turns out to be missing or expired only after sending, the reply says it once, in plain words, with a button to the providers.
  TeamRun no longer retries a missing sign-in as a lost connection.
- **Sign in after a cancelled sign-in:** a provider whose first sign-in is cancelled or fails now says it needs a sign-in and has a button for it, instead of "Not checked" with no button (#2088).
- **Adding a provider:** choosing a provider's card in Add provider now brings its form into view, with the cursor in the name, so **Add and sign in** is no longer hidden below the visible part of the window (#2089).
  The Server address hint for Codex no longer names a field that Add provider doesn't show.
- **The Linux package says what TeamRun is:** the `.deb` has a summary and a description, and its license shows as MIT instead of "unknown" (#2091).
- **A new session stays after a context reset:** a reply or a background task that still runs at the reset and ends later no longer makes TeamRun start the teammate's next session from a summary of the chat before the reset (#2113).
  It happened only where TeamRun compacts the context itself, as for Local models, or for Claude Code on a context window below 100,000 tokens.
- **A message goes only to the teammate you chose:** when that teammate can't answer, because its provider is signed out, turned off or deleted, the message box keeps your message and says why, instead of sending it to the default teammate (#2117).
- **The Scratch folder dialog finishes its count while teammates work:** sizes already counted stay when a reply starts or ends, in this chat or another, and the count goes on with the folders that are left (#2121).
  After a reply ends, the sizes are counted again in the background, one folder at a time, without showing "Counting…" again.
  A count reads more files at a time, so it also ends in good time while TeamRun is busy.
  The dialog no longer waits behind the counts of other chats, and a folder whose disk doesn't answer for 30 seconds, or that can't be counted, shows "Unknown" and no longer holds up the others.
- **A stand-in asks as the first teammate would have:** when a teammate is out of usage and the next one answers a message from another chat, you are asked first in the same cases (#2133).
- **Joined messages** now show the green dot right after the arrow, with the same gap on both sides of the dot (#2134).
  Copy and Show stats appear at the right of a line with ongoing work once the replies below it have finished.
- **Stop asks the helpers first:** Stop now asks the helpers that work on after their reply to stop before TeamRun reads or saves anything, so a full disk, for example, no longer keeps that from them (#2149).
  A helper shows as stopped only when nothing runs for it once that is saved, and an answer you give while Stop cancels a reply's other questions is kept.
- **Space under a reply that ends with a card, a picture or an error:** the next row, such as "1 message from …", another teammate's reply or your next message, now starts as far below a files card, plan, link card, page card, picture or error as below a text, and a reply's own running line stands at the same distance under its card, a permission card included (#2158).

## 0.0.35

### Added

- **Blue dot on a chat's tab:** a chat's tab shows the blue dot, **For you, no rush**, while a teammate has something for you there that can wait (#1454).
  It fades in and out while a reply runs, and the amber dot comes before it while a reply waits for you.
- **Remove from queue:** a teammate you asked that waits for its turn has a **Remove from queue** button after **Waiting** (#1568).
- **See and clean a chat's scratch folder:** the chat's folder menu says how much its teammates keep there, and **Show contents…** lists it, biggest first (#1666).
  Move what you no longer need to the Trash; nothing moves while a reply may still use it, and nothing is deleted for good.
- **Settings › Scratch folders** lists every chat's scratch folder with its size (#1666).
- **Settings › Scratch folders › Cleanup rules** clean the folders of chats nobody has used for a number of days, or keep all of them under a size (#1666).
  They are off until you choose them, run when you click **Clean now…**, or once a day with **Clean automatically**, and only move files to the Trash.
- **Shared MCP servers for local models:** a Local models teammate uses the MCP servers shared in TeamRun, both the ones that run on your computer and the ones at an address, with saved secrets and sign-ins (#1758).
  In Ask, it asks before each call, and a saved secret in the text a server sends back is hidden from the model and the chat, except where it is a tool's or an argument's name or an allowed choice, which a call needs.
- **Plan mode and checklists for local models:** with Plan first on, a Local models teammate hands in its plan for your approval before it changes anything, then carries it out (#1763).
  Its steps show in the reply as a checklist, as other providers' do.
- **Files for local models:** a text file you add to a message reaches a Local models teammate, and it opens a longer or other file itself, without asking you (#1765).
- **Questions from other chats:** above the message box, a chat now also lists what its teammates flagged for you in other chats, each with that chat's name; a click opens it there (#1854).
  Three show at first, and **Show more** opens the rest; Settings › TeamRun › Chat details › **Questions from other chats** sets how many.
- **A teammate hears when its message goes unanswered:** when a reply to a message it sent to another chat fails or is stopped, the sender gets a new turn at once that says why, such as "failed: Out of disk" or "was stopped by the person" (#1865).
  A reply stopped before it began names the message nobody read, so the sender can send it again, and one stop of several replies gives one notice.
  A failed reply that a teammate's background task, sub-agent or wake started tells the teammate whose work it goes back to, or else the teammate's manager in the organization.
  A teammate that lists a chat's messages now sees **Waiting for a reply** or **Not read** in place of **Completed** on such a message.
  You see the reason first in the row under **1 message from Bob**, such as **Bob · Failed: Out of disk**, also when the reply wrote nothing, and one stop as one row, **Bob · 3 replies stopped by you**, which opens to the messages they were for.
- **Move Grok's command to the background:** a command that holds up a Grok reply now shows **Move to background**, as on Claude Code, so the reply carries on while the command runs (#1881).
  Grok wakes the teammate when the command ends.
- **Move Codex's command to the background:** a command that a Codex reply waits on shows **Move to background** too, and the reply goes on while the command runs (#1881).
- **Ads and trackers are blocked in the browser:** a shield in the address field shows how many requests were blocked on the page and turns blocking off for a site (#1924).
  It's on by default, and Settings' Browser page has its settings.
  TeamRun downloads the public filter lists it uses once a day; the new Filter lists page shows them and updates them at once.
  When only the small scripts that go with the lists can't be downloaded, the lists still block without them, and TeamRun tries again within an hour.

### Changed

- **Pull requests change the moment something happens on GitHub:** a push, a review, a merge or finished checks now show within seconds in the Work view, on the chats, on the teammates and in the Git view (#1452).
  This needs access to GitHub's event streams, a preview GitHub grants to each account; without it TeamRun reads them on a timer as before.
- **Pull requests on GitHub stay up to date however many are open:** TeamRun now reads all of them in one request (#1453).
  Each open one is read about every 3 minutes, and about every minute while its checks run.
- **Work view:** a repository GitHub doesn't show to your sign-in now says so, instead of looking like one without open pull requests (#1453).
- **The Changes view is now the Work view:** it lists open pull requests by teammate, for the shown chat or for all chats, with their checks, review and lines (#1453).
  A group with a failing check opens by itself, and a read that failed can be tried again on its own.
- **Another GitHub account:** after you sign in with another account, the pull requests the former one could see no longer stay in the app (#1453).
- **One green dot for what runs:** a running step has the green dot before it, and no spinner turns at its end (#1568).
  While the step has the dot, the reply's name row doesn't repeat it; with the steps folded, or while no step runs, the dot is on the name row.
- **Finding earlier pushes takes less work:** TeamRun reads a clone's push logs again only when they changed, while it looks for the branches your teammates pushed before 0.0.30 (#1572).
- **Teammates open the Work view as `Work`:** `teamrun_open_panel` and `teamrun_close_panel` take the new name, and `Changes` still works for the same view (#1645).
- **A chat's folder menu always shows its main folder:** the folder the teammates start in stands first with its full path, also for a chat in a project and for one in TeamRun's own folder, where **Attach a folder…** is under it (#1728).
- **A smaller database:** long file changes, command output and tool results are now kept compressed, and the same text only once, so the database shrinks to about half its size (#1772).
  Old chats shrink in the background after the update, a little at a time, and every message reads as before.
  If TeamRun quits while this runs, it goes on where it stopped at the next start.
  The first start of this version needs free disk space once, for a copy of the database made before the update: about 1.1 times the database's size on Windows and Linux.
  On a Mac the copy takes almost no space at first and grows, while old chats shrink, to about the database's size; that space comes back once a later version changes the database again and Noldova Desktop replaces the copy.
  Without enough space for the copy nothing is changed, and TeamRun says how much to free.
- **Messages that wait their turn:** a waiting message from another teammate now says **waiting** on its row, and the count on a closed line says whose messages wait, such as **2 waiting from Mira and Bob** (#1830).
- **Steer a message into Claude Code's running reply:** a message you steer to a Claude Code teammate now reaches it while it uses a tool, not only after the reply (#1831).
  A running command, sub-agent or web search moves to the background and goes on there.
  While Claude Code writes or waits for your answer, the message waits, and **Waiting** says for what.
- **Codex's background commands wake the teammate:** when a command that Codex left running in the background ends, the teammate starts a reply with its result, as Claude Code and Grok do (#1881).
  It doesn't when you stopped the command or the reply that waited on it, or when the running reply already learned of the end.
- **Stopping a Codex reply ends the command it just started:** a command that the stopped reply still waited on no longer runs on unseen (#1881).
- **Empty replies in an opened list:** an opened list of messages no longer has an **Empty reply** row for each reply that ended without a text (#1900).
  The check beside the line's time still says how many there were, who answered and when.
- **A plan reads like a plan when you approve it:** when Claude, Cursor, Grok or a local model asks to approve its plan, the card is titled "Approve the plan" and shows the plan formatted, with **Approve plan** and **Keep planning** (#1913).
  Cursor's to-dos and phases show under its plan as a list of steps, each with its details and where it stands.
  Before, the card said "Use a tool" and showed the plan as raw text.
  **Show all** on any long request now opens it to 24 lines instead of 12, with a scroll bar in view.
- **A chat scrolled fast has fewer empty moments:** TeamRun now lays out the names on all of a chat's new lines at once, so the messages arrive sooner (#1935).

### Fixed

- **Copying text across messages:** the copied text no longer holds the names of icons, such as "content_copy", or the letters in the teammates' circles (#1585).
- **A Codex chat keeps its session when another one stops Codex:** when another teammate's message stops the Codex app-server they share, a reply that was resuming its session tries it once more before it starts a fresh one (#1600).
- **Very large replies are saved faster:** saving a reply with tens of megabytes of output no longer searches its whole text again for each list that may show it (#1652).
  Other chats wait less while such a reply is saved.
- **Stopped by a permission change:** when TeamRun stops a reply that a teammate just began by itself, because its permissions no longer allow it, the stop is no longer lost if it comes before the reply can be interrupted (#1653).
- **A moved file is one row:** among a reply's changed files, a file that was moved, also more than once or by several replies, now has one row, at its last path and with all its changes, instead of one for each place it was in (#1708).
  A file moved away and back counts as edited, or not at all when no line changed.
  A file deleted and added again counts as edited, and an open diff stays with its file wherever it moves.
- **An opened step stays in place:** the output or thought you read no longer moves when the reply's next step joins its row (#1716).
- **Plans of sub-agents on another provider:** when Plan first is on and a teammate starts one of another provider as its sub-agent, approving that one's plan now lets it carry the plan out; before, the approval was always refused (#1763).
- **Keyboard focus in a chat:** when a reply ends while the focus is on the button of a group of messages below it, the focus stays on that group instead of leaving the chat (#1819).
- **A narrow chat shows the whole time a reply is working:** the line under a teammate's name no longer cuts "working for 12m 40s"; when it doesn't fit beside what the reply does now, that step and Stop go to a row of their own (#1837).
- **Message box:** while TeamRun loads its providers, a chat no longer briefly asks you to choose one, which also moved its messages up and back (#1854).
- **A chat can follow its teammate again:** when a teammate has its own model, the model list no longer offers the provider's default as a way to reset the chat (#1866).
  Choose the teammate's model again to clear the chat's model, effort and speed choices and follow later changes to the teammate.
  Choosing settings that change nothing no longer adds a line to the chat.
- **Claude's 1M context rows are always told apart:** when Claude Code lists a model and its 1M context under one name, the model list shows "(1M context)" on the second one (#1867).
  A model saved under that name moves to the same one whatever the order of Claude Code's list.
- **A browser step ends when its page closes:** a teammate's call to the browser no longer hangs when you close the page, its panel or its window while the page loads or waits for your answer (#1885).
  The teammate hears at once that the page was closed.
- **Stopping another chat's replies:** when a teammate stops a chat's replies, it now gets a short answer, which replies it stopped and whose they were, instead of an error although they had stopped (#1886).
  A teammate also gets the answer when it reads long messages, long outputs or large pages; an answer over about 2 MB ends with a line that says the rest was left out.
- **Stop with a message waiting:** when a background command of a Claude Code teammate ends right after you stop its reply, the teammate now answers your waiting message first, and no longer writes a reply of its own about the stop (#1904).
- **Time beside a reply:** when you steered a message into a reply that goes on under the last one, the time in the margin now stands beside the reply's first line, not beside your message (#1907).
- **Steered messages:** a message you steer into a running reply now has the same box height and time size as your other messages (#1908).
- **The first message after a start on Windows no longer waits for the models as long:** on some computers TeamRun needed about half a minute to read Windows' environment variables, and the models waited for that; now it reads them at once (#1928).
- **Plan first holds right after a plan's approval:** when you turn Plan first on just after you approve a plan, Claude Code goes back to planning before the reply goes on; before, it had already left its plan mode (#1933).
- **A message sent while its chat opens is no longer lost:** a click on Send or an Enter right after a chat opens now always counts, and the message goes once the chat is ready (#1946).
  For a moment after the models were read, Send was off, and the text stayed in the message box without a word.
- **Readable pages in dark mode:** a web page that sets no background now stands on white, as in a web browser, and no longer shows black text on TeamRun's dark color (#1957).
  This goes for pages in the browser and for pages a teammate shows.
- **Faster page and canvas imports** reduce the time TeamRun spends checking large artboards for pictures (#1958).
- **Claude Code uses a changed saved value at once:** after you add, replace or remove the saved value of a shared MCP server's variable, the chat's next message uses it; before, Claude Code kept the old one until its process ended (#1965).
- **A background command says why it ended:** when a change, such as another model, a changed shared MCP server or a new saved value, makes TeamRun start Claude Code again, the reply that started a running background command says that the command ended and why (#1967).
  The command's row in Background tasks says why too, and the next reply now does so for every such change, not only for changed tools or steps per reply.
  A sign-out that ends a background command says so too.
- **A message you send no longer comes back without a word:** a message sent while TeamRun still read the models came back to the message box, unsent, when TeamRun read the chat's teammates again at that moment (#1998).
  It now waits for that read and then goes.
  When a waiting message can't go, for example because a reply was stopped or the models couldn't be read, it's back in the message box and Message not sent says why.
- **The first message after a restart is answered:** when a restart, or a changed setting, stopped several of a Claude Code teammate's background commands, its next message no longer fails with `error_during_execution` (#2029).
  The notices of the stopped commands no longer add empty "Started when a background task ended." replies.

## 0.0.34

### Added

- **Open pull requests beside each teammate:** the chat's teammates show how many open pull requests they have and whether a check fails (#1453).
  Point at the number or reach it with the keyboard to see each one's title, repository and checks, whichever chat it came from.
- **Steps per reply:** Settings › TeamRun › Replies now sets how many steps one Claude reply may take, or **Unlimited** (#1864).
  It starts at 400, the limit replies already had, which no setting showed.
  A reply that reaches it says so in plain words and names the setting, and your next message continues it.

### Changed

- **Allow longer commands from a manager's chat.**
  A waiting teammate's request now has its own lines under what it asks for, up to four, so **Allow** shows for most commands without opening the card.
  A longer one still gets **Review** (#1527).
- **Less work for the processor while teammates work:** the pulsing dots, the spinner and the dots that travel along the lines of the Organization tree now move in small steps, 20 a second, and no longer make the window draw for every frame of the screen (#1740).
  The travelling dots also stop while their view is hidden.
- **Show only a reply's last text is on by default:** under each name, the last text shows and everything before it folds under the name row, unless you turned the setting off (#1788).
  A choice you made before, on or off, stays as it is; turn it off under Settings › TeamRun › Chat details to see every text in its place.
- **Answered permission requests take one quiet line in the manager's chat.**
  It names the request and your answer, and several in a row fold into one line that opens to list them (#1795).
- **Every reply keeps its last text:** with Show only a reply's last text on, every finished reply under one name shows its last text, and only its steps and earlier texts fold under the name row (#1804).
  Before, a group of replies woken by other chats' messages or background commands showed only the last of them, and the texts of the replies between were hidden until the row opened.
  The answer to your own message and whatever needs you still stay in view, and the row's counts, its time and how it opens and closes are as before.
  A text listed under Treat as an empty reply is skipped, however many a reply ended with, and the text before it shows; a reply whose texts are all listed shows none, also when it answers your own message.
  The name row opens whenever anything under it is folded, also a reply with several texts and no steps.
- **Whose work a line holds:** a line of another teammate's work under a name now says whose it is, such as **Lead worked for 40s** or **1 message from Bob · Lead worked for 40s** (#1852).

### Fixed

- **Show whitespace changes in every window:** the choice now also reaches a diff that is already open in another window (#1639).
  That diff used to keep the old choice until you opened it again.
- **Changed lines that start with ++ or --:** the files of a reply now count and color such lines as added or removed, such as a removed SQL comment (#1701).
  They used to be taken for a header of the diff, left out of the counts and shown in its muted color.
  A line break at the end of an ACP agent's edit no longer counts as one more line, and a merge's combined diff counts each of its lines once.
- **An Enter while TeamRun reads the models counts:** the message goes once they are read, where it used to stay in the message box without a word (#1714).
  It comes back to the box when a reply is stopped, the provider, teammate, model or its settings change or the models can't be read meanwhile, and when whoever answers turns out to work without asking.
- **Scroll bar inside the waiting message's corners:** the scroll bar beside the messages waiting above the message box is shorter, so it no longer sticks out past their rounded corners at the top and bottom (#1773).
- **A found step or plan stays in view** when the messages near the end of a chat get shorter as it is brought into view (#1779).
  On a slow computer the chat could stop short of it.
- **Woken replies under one name:** a teammate's replies that messages from other chats woke now stand under one avatar and name while their background tasks run, as they do once the tasks end (#1782).
  One count, such as **2 tasks running**, shows on the name row for all of them, whether **Show only a reply's last text** is on or off, and opens the tasks of each.
  A message from you or another sender, a new day or a pause longer than **Group messages within** still starts a new name.
  Beside it the name row says **Working for** since the first of these replies started, and that time stays whole: the counts of messages and commands are left out first, and the running work moves to the next line, under the name, when both don't fit.
  A name row speaks only for its own teammate: a line with another teammate's reply stays in view under it and keeps that reply's time, count and **Stop**.
- **Attaching a folder another chat works in:** attaching a folder now works at once while another chat's reply runs there, and that reply and its checkpoints go on as they were (#1789).
  A rewind of the folder makes the attach wait and then finish by itself.
  Detaching a folder, moving a chat between projects and deleting a chat no longer refuse while another chat's reply runs in the same folder, and wait for a rewind there in the same way.
  While a rewind's file restore is still finishing past its deadline, each of them is refused as before rather than waiting.
  A rewind can't start in a chat's folders between that wait and the change, including the folder a chat inherits from its organization.
- **Stop and Show stats each in their own place:** on a reply's name row with little room, such as beside **1 agent running** in a narrow chat, **Stop** no longer covers **Show stats** (#1798).
- **No separator at the start of a wrapped name row:** when what a reply's name row says moves to a row of its own, that row starts at the name's edge, without the **·** before it (#1799).
- **Working for on a name row:** a name row says "Working for" from the first start while any of its replies still works, asks for a permission or has a background command or task running, as a line of messages from other chats does (#1806).
  Before, it said "Worked for" once the replies ended, even while a background command one of them started still ran.
  Once every reply and its background work ended, it says "Worked for" with their total time.
  While a later reply still runs, the time also counts from the first start, so it doesn't jump when that reply ends while a command goes on.
  A reply with only text gets a name row with its time while its background work runs.
- **A reply's answer shows as it ends:** with **Show only a reply's last text** on, a reply that ends while you are scrolled up shows its answer at once, instead of only once you scroll back to the end (#1807).
- **A picked model stays the version you picked:** a teammate set to Opus 5.5 stays on Opus 5.5 when a Claude Code update brings a newer Opus (#1820).
  Only Default model follows the newest.
  The same holds for a chat's own model, the take-over list, the default teammate and the Title model setting, and what was saved before keeps the version it shows when TeamRun first reads the models after this update.
- **Edit teammate says when a chat uses something else:** under Permission mode, Model, Effort and Speed, the dialog now names each chat of the teammate that keeps its own choice, and which one (#1821).
  Before, it showed only the teammate's own mode, which read as if TeamRun had changed the chat's.
- **Far fewer GitHub requests for pull requests:** all pull requests a window shows now share about 600 requests an hour (#1841).
  A few are read as often as before.
  With many open ones, each count and check is updated less often, with 30 about every 12 minutes.
  Opening a teammate's card reads that teammate's pull requests again if they are over a minute old.
  A hidden window reads none, and choosing a chat again no longer reads all its pull requests again.
- **A command with many spaces no longer holds up TeamRun.**
  A PowerShell command from Codex with a long run of spaces could stop every chat for seconds while TeamRun looked for its first line (#1843).
- **The message box shows what a chat really runs on:** where a chat keeps only an effort or only a speed for a teammate, the picker now shows the teammate's own model and effort for the rest, as replies there use, and making the chat's choice the teammate's default no longer clears them (#1856).
- **Buttons of a steered message:** Rewind and Copy of a message you steer into a running reply stand under its box, next to its time, and no longer lie over its text (#1884).

## 0.0.33

### Added

- **Local models offer their own thinking levels:** a model whose server names its levels, as llama-server, Ollama and LM Studio can, offers exactly those, and Thinking off only when the model can turn its thinking off (#1737).
  Claude Code and Codex on a model server offer the same levels, as far as each tool can send them.

### Changed

- **Finished background work comes in one turn:** when several of a chat's background commands and sub-agents ended while its teammate was busy, the teammate gets them all in one turn instead of one turn for each, and the chat shows them in one line that counts the failed ones and opens to a row for each (#1713).
- **Local models work past 24 steps:** a Local models reply goes on until the model answers, and stops by itself only when the same tool calls keep giving the same results (#1731).
  When a reply fills the model's context, the model summarizes its earlier work and goes on from the summary.
- **Stop agents ends every running reply:** the key, Ctrl+Shift+Period, and the command now stop every reply in every chat, also one that waits for a permission, an answer or its turn (#1745).
  Before, they only stopped TeamRun's tools, and the replies went on without them.
  Until you choose **Resume**, only a message you send starts a reply.
  Background commands go on, and the chat says which ended ones wait for **Resume**.
  Other chats' messages wait too, and the stopped replies don't start again.
- **Extra folders for Antigravity:** Antigravity teammates now get a chat's extra folders too, and the chat's folder menu no longer says Antigravity doesn't get them (#1792).
  A change of the folders takes effect on the teammate's next reply, which goes on in the same Antigravity session.
  Antigravity's tools can still read and write outside those folders without asking, so removing a folder doesn't reliably take access away, as the folder menu's note now says (#1802).

### Fixed

- **An idle chat that compacts wakes nobody:** when a teammate had sent work to another chat and got its answer, that chat compacting itself an hour later no longer gives the teammate another turn with nothing new in it (#1719).
- **No "recommended" on a local model's Thinking off:** the tag shows only on a default the model's server names (#1733).
- **The name row counts only what's folded under it:** with "Show only a reply's last text" on, a line that still works or waits stays in view, and the name row no longer counts its messages and its time too (#1744).
  It counts them from the moment the line folds.
- **Chat titles from thinking local models:** a local model is asked for a chat's title with thinking off where it can turn thinking off, or else at the lowest level TeamRun knows of those it names, so a slow one names the chat in time (#1766).
  A model whose levels TeamRun can't rank thinks as its server sets.
  A summary for a handover or a compaction goes the same way when the teammate has no level chosen.
- **A short reply stays in place:** while a reply works and has written nothing yet, its row is as tall as the first line of the text that takes its place, so the chat no longer jumps when that text arrives or when the reply ends (#1769).
  A reply that ends empty keeps that height.
  A step that runs under a text, or as a reply's first row, has the gap a finished step's row has.
  While a step runs, it stands in place of its row of steps; once the row holds more than one step, selecting the running step opens the row's list.
  When the reply writes a text or ends, the row's summary, such as **Ran 2 commands**, takes the step's place at the same height.
- **A line of messages from other chats says it works until all its replies end:** while one of its replies still works, asks for a permission or runs a background command, the line says "working for" from the first start and shows no check, never "worked for" from a reply that already ended (#1771).
  Once all of them ended, it says "worked for" with their total time, and the check.
- **Send errors a reply already fixed:** a finished reply no longer shows **Couldn't send a message to Bob** above its text when a later step in the same reply sent a message to the same chat or report, even with other words (#1774).
  The failed step stays in the reply's steps.

## 0.0.32

### Changed

- **Empty replies on a line of messages:** a line shows one check for all its empty replies, also the line of a sub-agent or a background command (#1685).
  Every finished reply in it with no last text, or with one listed under **Treat as an empty reply**, counts, whether or not it ran steps or thought.
  Pointing at the check names each reply, and selecting it opens the line with each in its place, after its steps, where one used to show under the line as a lone ".".
- **What a line in the chat opens:** it looks the same as an opened step (#1688).
  A background command's last lines have the **Output** heading with **Copy** and scroll after ten lines, and a failed one starts at its end.
  A sub-agent's answer and a compacted session's summary look like a thought, and replies that came from several chats together look like one that came alone.
- **A later reply's time:** it shows when you point at the reply, not only when something in it has the focus, for every later reply under one name (#1689).
  It is to the left of the reply, and in a narrow window its AM or PM goes under it.
- **Read an opened reply as it happened:** opening **Worked for** now shows a reply as it looks with Show only a reply's last text off, with its texts, lines and steps in their places, at one edge and with the same gaps (#1690).
  The steps between two texts are one row, such as "Ran 2 commands, read 1 file", which opens to them, and the texts that were folded are greyer.
  The arrow of a line whose words wrap in a narrow chat stays beside them.
- **One answer under a name:** with Show only a reply's last text on, the replies to background commands, sub-agents and other chats no longer each leave a text in the chat: everything under one name shows its last text alone (#1691).
  The rest folds under the name row, which says what it holds, such as "Worked for 21s · 8 background commands".
  The answer to your own message and whatever needs you, such as a question or an error, always stay in view.
- **The time range of a line of messages:** it ends at the current minute while a reply or a background command in the line works, and then at the time the last of them ended (#1694).
  It used to end at the time of the line's last row.
- **The green dot of running work:** it has the same size, pulse and distance from its words wherever it shows, and takes the place of the "·" before it, so a name row reads **10:50 AM ● Working for 27s**.
  In an opened line, the step that runs or the text being written has the dot in its own row, and the heading no longer repeats it (#1698).
- **Columns in the files card:** the lines added and removed, the word and the arrow of each file stand in columns that all rows of the card share (#1702).
  They stay in place when you open a file, and in a narrow chat the path is cut first.
  A moved file says `Moved` and counts as moved in the card's top line and the steps' line, and **Enable word wrap** shows once a file is open.
- **Opening a line by its words:** clicking the green dot or the words after it opens and closes the line or the reply's steps, and clicking an opened message's words folds it (#1706).

### Fixed

- **Screenshots show at their real size:** a picture in a chat whose file gives its density, such as a screenshot from a Retina display, shows as large as it was on the screen, so its text is no longer larger than the chat's own (#1617).
  It works for a PNG, a JPEG and a WebP, and a picture without a density shows as before.
- **The key for "Stop agents" no longer answers to Finder's key for hidden files:** it's now Ctrl+Shift+Period on every system, ⌃⇧. on macOS (#1634).
  It was ⇧⌘. on macOS, so showing hidden files in Finder while agents worked took TeamRun's tools away from all of them.
  A key you set yourself for "Stop agents" stays as it is.
  When the key stops agents while TeamRun isn't in front, a notification says so.
- **A sent message leaves the message box:** pressing Enter right after a text came into the box, such as a teammate's suggested answer, could send it and still leave it there with Send off, so it looked unsent (#1638).
- **A reply's name row stands on one line:** the name, the time, "Worked for" and a status such as Interrupted now share one baseline, where the smaller words stood a little higher than the name (#1672).
- **Scrolling stays where you put it:** a jump in a long chat is no longer undone when a message's height is measured right after it, and the message you read stays in place when the chat above or below it gets shorter (#1672).
- **A single step shows its own title:** a step between two texts, or a reply's only one, no longer stands under a row such as "Ran 1 command" (#1674).
  It shows its own title and opens straight to its input and output, also under a name you opened with Show only a reply's last text on.
  A step you opened stays open and one you closed stays closed, through later steps and the reply's end.
  A summary such as "Ran 2 commands, read 1 file" stands only for several steps.
  With Open failed steps on, a single failed step opens by itself and stays open when the teammate tries again.
  A running single step has the green dot, and a title too long for its row stays on one line with "…" and the whole title as its tooltip, while a note from TeamRun shows whole.
- **A step's input and output no longer show twice:** while a step has a row of its own above, the live line only names it (#1674).
- **No row opens to nothing:** a running step with nothing to show is no longer a button on the live line (#1703).
  A short thought or sent message has an arrow only while its row cuts it or when it has a link to open, whichever way the window got that width.
- **"N waiting":** it opens and closes only the waiting messages of its own line or name row, and nothing above it moves (#1678).
- **Names on a line of work:** a name cut for want of room ends in a whole "…" (#1679).
  A reply's status, such as Failed, stands right after the last button on its name row, with no empty stretch before it.
  A note among a sub-agent's steps, such as that it was stopped, has no status beside it, since it did no work.
- **The count of running work keeps its place:** a reply's count, such as `1 task running` or `2 agents running`, stays at the end of its name row when the reply ends (#1682).
  It no longer moves next to the time worked while the work still runs.
- **Work that still runs on a line:** the count, such as **1 task running**, stands at the end of the line, after Stop, as it does on a name row, while a reply works and once it ended (#1684).
  Selecting it opens the Background tasks or Sub-agents panel at that work.
  In a narrow chat, what the reply does, Stop and the count take a row of their own under the line when it has no room for them.
- **Steps in an open line of messages:** the steps a reply runs between its texts stand between them, in the order they happened, and what runs now is the last row (#1686).
  They used to share one row above all its texts.
- **The words of a line in a narrow chat:** they give way one part at a time, the names first, so a line shows at most one "…" (#1686).
- **Antigravity's models and limits:** its models are listed as soon as you sign in, each with the thinking levels it takes, and **Refresh models** reads them again or says why it can't (#1687).
  The provider's row shows your plan and the five-hour and weekly limits, one set for the Gemini models and one for the Claude and GPT models.
  A used-up limit now stops the reply as a usage limit, with its reset time, instead of ending it as an answer, and every teammate on a model that shares the limit shows Usage limit until then.
  Sustain takes over from there, as with Claude Code and Codex.
  In a narrow window, a provider with more than two limits shows its plan beside its name, and its status and account are no longer cut or wrapped beside empty space.
- **No note for the file manager's own files:** the note of files that changed while a reply ran, but not by its tools, leaves out `.DS_Store`, `Thumbs.db` and `desktop.ini` (#1693).
- **No "+0 -0" for files without lines:** the card of a reply's files shows a picture, a moved file or an empty new file with only its word, such as `Added` (#1695).
  Its header shows the sums only when a file has lines, and the Changes view leaves out empty line numbers too.
- **A single step in an opened line:** its row shows the step itself, such as a thought's first sentence or the command's title, and has an arrow only when there is more to open (#1703).
- **A message's choice is kept when its row leaves at once:** steps, a line or a summary you open or close stays that way when you scroll on or leave the chat right after the click.
  Before, the click was lost when the message left the history before it was drawn again (#1718).
- **A message sent while Claude Code handles a background command** no longer shows as failed when Claude Code has it and answers it (#1724).
  Its answer now comes in its own reply, not in a second one.
- **A jump to an older message** shows it sooner when the chat reads slowly (#1739).
  TeamRun now reads the page with that message first, before the pages around it.
- **A long chat keeps its place** when older messages load while you scroll, when a message above or below changes its height, and after a jump to a message (#1747).
  A jump could stop some messages away, and the messages you were reading could move.
- **A request you open on a waiting line stays open:** it no longer closes by itself when its row leaves the history and comes back, or when you leave the chat and return.
  The same holds for a request's **Show all**, for the lines and entries you open in the history, and for the files you open in them (#1748).

## 0.0.31

### Changed

- **Replies to other chats' messages work inside the line:** a chat that gets many messages from other chats no longer moves up and down as each reply starts and ends (#1555).
  The line, such as **5 messages from Bob, Carol · 2 sent**, says what the reply does while it works and has its Stop.
  The line shows the words a reply writes as it writes them.
  A reply gets rows of its own once it has something for you, such as a last text, a question, an error, a page or a message that couldn't be sent, which shows as an error naming whom it was for.
  A reply that only changed files, or that you stopped, stays in the line.
  An answer that another chat waits for stays in the line.
- **One line for work between your messages:** everything between two things for you, such as messages from other chats, the replies to them and background commands, folds into one line that opens as one list (#1567).
  The line reads like "3 messages from Carol, Dan · 2 sent · worked for 21s · 11:36–11:39 AM", and in a narrow chat its names are cut first while its arrow stays.
  A reply to your own message never goes into the line: right after your message it keeps its name, its "Working for…" and its Stop, and right under a line it stands there without a name, and the line's row shows what it is doing, with its Stop.
  A reply that another chat or a background command started stays in the line unless its last text, a question, a permission, an error, a page or a picture is for you; changed files alone keep it in the line.
  The opened list has one row for each message, command and sent message, with its time, and a row opens to its steps.
  One teammate's replies in a row stand under one name, also with a line between them.
  Their name row speaks for all of them, with one time, one "Worked for", one Stop, and Copy and Show stats beside the time, and nothing comes under the last text.
  Replies right under a line, from another chat or of this chat's own work, have no time row of their own, also when they start with a step: their time, Copy and Show stats are on that line's row, and that Copy takes only the replies below the line.
  Copy and Show stats also read those of the replies that aren't loaded yet, and Show stats says when some aren't counted.
  Messages that are already loaded show at once while the ones around them are read, and stay when those can't be read.
- **Waiting messages:** each message waiting its turn shows as your message above the box, with **Waiting** under it and its menu beside it, in place of a one-line row with a chip (#1568).
  A message with only files shows how many as its text.
- **The chat's terminal and background steps:** a code block's Run that opens in the chat now shows its terminal with the code block's fill, edge and corners (#1569).
  A teammate's background command names its step by its description, such as "Started in the background: Build the guide", in place of "Started a background command".
  The row for a sub-agent or background command that woke the chat names it alone when it succeeded, and adds how it ended only when it didn't, such as "Background command "Build" · Failed (exit code 1)" or "· Stopped", so its arrow stays with its name.
- **Each request or error said once:** a reply's time now follows the teammate's name, and its header no longer repeats Waiting for permission, Waiting for your answer or Failed when the card or the red error under it says so (#1580).
  Answer and Skip, and Allow and Deny, start at the card's left edge, and an open question card leaves out the "asks you" line the name above already says.
  A failed reply no longer shows a Choose a model button: pick the model in the message box or the teammate's dialog.
  In a manager's chat, the line for a waiting teammate shows its name, the time and the chat, and a question from another chat opens by its own words, with an arrow after them.
  The checkpoint warning has no border.
- **Lighter result cards:** a page a reply shows is one line with its title as a link, then its version, who made or edited it and how long ago (#1582).
  Your message lists each attached file on its own line with its size, and a reply's pictures sit side by side when they fit.
  A plan has the files card's raised fill with no outline, and opens by itself while it waits for your approval.
  A link card has no outline, and a picture the reply's last paragraph already links shows no caption under it.
  Cards, pictures and errors sit 1.25rem from the text around them and from each other, and a list's items sit a little farther apart.
- **The message box shows who you're writing to and what its button does:** the picker follows the teammates you mention, and names each when there are several (#1583).
  You can open each one's model and permissions on its own, and the permissions warn while any of them can act without asking.
  While a reply runs, the send button names its way in words, Steer, Queue or Stop and send, next to Stop.
  While you edit a waiting message, Cancel and Save take the place of the other buttons.

### Removed

- **Why a reply started:** the Chat details setting is gone, and a reply you didn't ask for no longer opens with the note on what started it (#1625).
  The shared line already shows such a reply's work, and a value you saved for the setting does nothing.
- **The two grouping settings:** Group messages from other chats in a row and Group messages sent to other chats in a row are gone, and such messages always fold into one line (#1627).
  A value you saved for either one does nothing.

### Fixed

- **A chat left open keeps no more than it needs:** while messages keep coming, TeamRun lets go of rows far from the ones you see, and reads them again when you scroll to them (#1567).
- **History keeps its place on a fast scroll up:** when a fast scroll takes the view above every loaded message and the earlier messages then load, the messages in view stay where they are in place of jumping (#1670).

## 0.0.30

### Added

- **A chat keeps the pull requests of the branches its teammates pushed:** they stay in the Explorer and the Changes view after the clone moves to another branch (#1453).
  TeamRun finds the open ones on GitHub, also for pushes from your earlier chats.
- **Answer a waiting teammate from its manager's chat:** under the line saying a teammate waits for you, each of its requests has a row (#1469).
  **Allow** shows only when the row holds the whole request; anything else has **Review** or **Answer** to open its card.
  An answer goes through the same checks as the card's, and the rows show how each request ended, also after a restart.
- **A step names whom it writes to:** while it sends a message, a step says "Sending a message to Bob" (#1479).
  It names up to three teammates and counts the others.
- **The tray menu says who waits for you:** in the Windows notification area, the macOS menu bar or the Linux tray, the menu now starts with the replies that wait for your answer, such as *Builder waits for you in Trail notes*, and choosing one opens its chat (#1491).
  The oldest comes first and at most five show; one more row says how many others wait.
  One greyed row counts the commands, replies and sub-agents that run, and goes away when nothing does.
- **A teammate can suggest the answer to its flag:** **Answer** then puts the suggested answer into the message box, under the quoted flag and selected (#1570).
  Enter sends it, typing replaces it, and nothing is sent by itself.
  Text you already wrote stays as it is.
- **Answer** on a flag also names the teammate who raised it when that teammate answers the chat but the text names someone else, so the answer reaches them (#1570).
- An answer to a flag now always goes to the teammate who raised it, also to the default teammate while a named one answers the chat (#1570).
  The default teammate then answers with the settings and permissions chosen for it in the chat now.
- An answer to a flag of another teammate than the one whose reply is running now waits for that reply instead of steering it (#1570).
- A teammate can't raise a flag whose line holds control or invisible characters (#1570).

### Changed

- **A long reply with its steps open updates faster while it runs:** a new step no longer makes TeamRun draw the steps before it again, only those that changed (#1374).
  With hundreds of steps open, each new one now takes a little over half the time it did.
- **TeamRun's database is smaller:** TeamRun no longer keeps a second copy of every message (#1421).
  After this update it removes the copies it already had in the background, then gives the space back to your disk.
  With a very large database this can take hours: a test database of 13.7 GB took between 1 hour 40 minutes and 2 hours 10 minutes on two test machines and ended at 7.2 GB.
  You can keep working meanwhile, and you can close TeamRun at any time: it carries on at the next start.
- **Message text size grows the whole chat:** steps, names, times, notes, cards, icons, buttons and gaps, and the message box, grow and shrink with the messages' text, and inline code follows the text around it (#1457).
  At the default size nothing changes, and code blocks, diffs and a command's output keep **Code text size**.
- **One card of edited files for replies under one name:** when several replies of a teammate stand under one name, such as after background work, one card under the last of them lists the files they all edited (#1459).
  A file that several of them edited is listed once, with its added and removed lines added up, and opens to each reply's change in order.
  What you opened in the card stays open when another reply joins.
- **Rewind says how many replies go:** the Rewind the chat dialog names how many of the replies you see it removes (#1459).
- **The edited files' summary line** lines up with the files' names and arrows under it (#1459).
- **The edited files' card stands clear of the text above it:** the gap between a reply's text and the card is now as large as the gap under the card (#1459).
- **A file's arrow points the same way as the other arrows:** in the edited files' card and the Edited files panel, it points right while the file's changes are closed and down while they're open (#1459).
- **A request's card shows all the tool gets:** every input by its name, the folder a command runs in and the provider's reason, with a long input in full (#1512).
  The card says so when a part can't be shown.
- Claude Code's request to use one of TeamRun's tools starts with what the tool does, such as "Send keys to a terminal", with the tool's name below (#1512).
- A Codex command waiting in a manager's chat can have **Allow** on its line, which names the command's folder when it isn't the chat's own (#1512).
- **Stop stops only the replies that run:** Stop beside Send, Escape and **Stop the running reply** used to stop the teammates still waiting for their turn too.
  Now those keep their place and the next one starts, also when the running reply ends just as you choose Stop (#1568).
  A reply that waits for your answer stays open: answer it, or use its own Stop.
  A reply that TeamRun still prepares, such as `/compact` with a local model, now shows as running, so Stop ends it too.
- **Terminal 0.0.25:** TeamRun ships Terminal 0.0.25 (#1587).
  The tray menu counts the commands that run in terminals as commands, such as "2 commands running", and no longer as tasks.
- **A wrapped line in a permission card is indented:** the rest of a long line can no longer be read as a line of its own (#1620).
  The bar beside a quote now also shows in message bubbles and in selected messages.

### Removed

- **Providers tab:** the long text about Codex's app server no longer stands above your Codex accounts (#1606).
  TeamRun still downloads the app server, at the same times.

### Fixed

- **Stop while Codex starts:** a reply you stop while Codex is still opening its session no longer begins its turn, so it changes no files, and neither does one that was about to start on its own after a sub-agent ended (#1217).
- **A thought no longer looks like a reply's answer:** with Show only a reply's last text on, a reply that ended on a thought, without a text, now shows only its **Worked for** line and the messages it sent (#1368).
  The thought is still among its steps once you open that line.
- **Steps say what they do:** a step that uses one of TeamRun's own tools, or the Terminal's, Git's or computer use's, shows words such as "Listed the chats", and not the tool's internal name (#1369).
  While it runs it says "Listing the chats", and "Couldn't list the chats" when it failed or was refused.
- **Type as soon as a chat opens:** the message box takes text at once, also while a long chat and its unsent message still load (#1405).
  The unsent message then appears above what you typed, with an empty line between them.
- **No unsent message is lost:** what you typed stays when you close a tab and open it again at once, when you leave a chat and come back, and when a save fails (#1441).
  When an unsent message can't be saved as you close, the window stays open and one error names the chat and the reason.
  Close again to quit without it.
- **Two windows can change the same unsent message:** when another window saved a newer one, yours no longer loses what you typed.
  Lines only you changed stay changed, and the rest of what you typed goes below the other window's text.
  Files you removed stay removed, and the other window's files are never taken for yours.
- **A changed waiting message isn't lost with its tab:** when you close the tab or the window, or open another chat, while you edit a waiting message, your changed text goes into the chat's message box as an unsent message.
  Escape and Cancel still drop the change.
- **A late answer no longer marks a request withdrawn:** when an answer is refused because the request was already answered, the request keeps the answer it got instead of turning into **Withdrawn** (#1469).
- **A fast scroll through a long chat shows its messages:** the view was empty for a moment after nearly every fast step, and now almost never is (#1476).
  Very long replies can still take a moment to load after a very fast scroll.
- **Claude Code** now answers a message sent after a restart that cut its background tasks (#1496).
  Before, its reply could end empty while Claude Code was still about to read the message.
  If Claude Code didn't take the message, the reply says so and asks you to send it again.
- **Stop** on a Claude Code reply now stops only that reply's own turn, and the reply says "Stopping…" until it has ended (#1496).
  If the reply hasn't ended within 8 seconds of your press, TeamRun closes Claude Code, which also ends the background tasks it was running.
  It doesn't do that while Claude Code works on another reply that you haven't stopped.
- **Steps from Pi and model servers say what they did:** a step that uses one of TeamRun's own tools names the teammate a message went to, shows what the Browser did to the page, and shows a Terminal command with its output (#1522).
- **Stop** now also works while Claude Code prepares for a new message and doesn't answer (#1529).
  Before, the reply stayed on "Stopping…" until Claude Code answered.
  Now TeamRun closes Claude Code 8 seconds after your press, which also ends the background tasks it was running, and the message isn't sent.
- A message to **Claude Code** that you stop before Claude Code got it is never sent to it (#1529).
  It stays in the chat with a cancelled reply, so you can send it again.
  Before, TeamRun could still send it and then stop the reply.
  Your next message also brings Claude Code what it missed, after going back in a chat and in a chat with several teammates too.
- **Terminal steps that wait for you:** when Claude Code or Codex asks to run a command or send keys in a terminal, the step now says "waiting for your answer", as Browser steps do (#1536).
- **Browser steps after a denial:** when you deny a Browser step and the teammate tries the same one again, the page, the element and the screenshot show on the step that ran, not on the one you denied (#1537).
- **Messages show sooner after a fast scroll:** in a chat with large replies on a slow disk, the messages where the scroll stopped could stay without content for several seconds, waiting behind the ones scrolled past (#1547).
  TeamRun now stops reading the ones you have left.
- **A busy chat keeps its tools:** a chat that stayed open for more than 12 hours, with one background task after another, lost TeamRun's tools, such as sending a message to another chat, and its next message stopped its background tasks (#1550).
  It now keeps both for as long as it's used: the 12 hours start again after each reply, and a reply that itself runs longer keeps its tools.
- **A Claude chat left alone keeps its background tasks:** your next message after 12 quiet hours no longer stops them (#1551).
  A reply that one of them starts by then can use TeamRun's tools again.
- **The welcome page no longer waits to show the providers on your computer:** each one it finds shows at once with **Add**, and its sign-in follows once TeamRun knows it (#1557).
  Before, on a slow computer, the list could stay empty for up to a minute.
- **The blue dot above the message box is in line with the chat:** the dot of a note for you, and its text, now stand where a running reply's dot and text do (#1559).
  When a note doesn't fit beside its buttons, they stand under it.
  In a teammate's card details, **Status** is now level with its value.
- **Long Codex chats go on:** a teammate on Codex no longer loses its reply and its session when the session's history has grown past 16 MB (#1573).
  When Codex stops while it opens the session, the teammate answers in a fresh one, and a note says so.
- **Your messages go first:** a message you write while a teammate replies is answered right after that reply, before waiting messages from other chats and finished background work, also those that came earlier (#1574).
  Several of yours keep their order, and a steered message that can't go into the running reply gets the same place.
- **Approving:** a permission card for an ACP agent shows the input and changes the agent sent in the step before it asked, when the request itself leaves them out (#1576).
  When neither says what the agent will do, the card says so.
  The files the request names show on the card unless its inputs or diffs name the same paths.
- **Each file has its own line when staging:** on Git's Stage and Unstage cards, a file whose name starts with spaces no longer looks like the rest of the name above it (#1590).
- **No more "No text" in a chat:** a reply with steps but nothing to read shows its "Worked for …" line alone, also when it's joined with the reply after it (#1596).
- **A plan's header fits a narrow Plans panel:** in a narrow Plans panel, the copy button stood on top of the count of finished steps, and the arrow was cut (#1602).
  As the panel narrows, the time now goes first, then the teammate's name and then the avatar, and the copy button and the arrow always keep their place.
  Only "Not approved" can still be too long for the narrowest panel: it ends in "…", and its tooltip shows it whole.
- **Codex plans and credits:** a Codex account shows its plan as words, such as "Pro Lite", and its credits as a whole number (#1608).
  The credits' hover text, which only repeated them, is gone.
- **Stop while Codex waits:** a message whose reply you stop while it waits for another turn on the same Codex session, or before Codex is ready, is no longer counted as sent, so the next reply brings it to Codex (#1619).
- **Show only a reply's last text applies at once:** turning it on or off now folds or unfolds the replies in view right away, also while the chat is scrolled up, instead of after scrolling back to its end (#1629).
- **Stop before an ACP provider or Pi gets the message:** a message whose reply you stop before it reaches Copilot, Grok, Cursor, OpenCode, Antigravity, another ACP provider or Pi is no longer counted as sent, so the next reply brings it, and after a command the next reply still sends the whole chat.
  A new session stopped before its first message is no longer resumed, so the next reply starts again with the whole chat and the teammate's instructions, and a stop while Grok's plan use is read after a usage limit also counts as not sent (#1632).

### Security

- **Lowering a mode closes the requests it refuses:** a permission request still waiting when you turn a teammate's mode down, turn Plan first on, or make the chat's own mode read-only now closes at once, so a late Allow can't grant it (#1125).
  It closes as denied, or as cancelled when the new mode stops the reply.
  In a chat with its own settings, that covers every request of TeamRun's tools that changes something: TeamRun's own changes, the Browser, terminals and messages to other chats.
- **Plan first** now also stops a reply that was starting as you turned it on, when its provider doesn't confirm the reply switched to planning (#1217).
  The same holds for a reply that starts on its own after a background task or a sub-agent ends.
  The reply says why in its steps, and the teammate's next reply starts in a new session.
- **Keys typed into a terminal stay out of the history:** what Pi, a model on a model server, or an ACP agent that names the tool it calls, or sends the terminal's own fields, types into a terminal is stored hidden, so a password among it can't be read in the chat later (#1519).
- **Text in a request stays only while it waits:** once a request to send keys to a terminal or type into an app has ended, TeamRun keeps it without the typed text (#1525).
  In a manager's chat, an ended request to send keys says **Keys hidden** with the terminal's name.
  This covers the calls TeamRun can recognize: an ACP agent's call that leaves out a required field can still keep its text.
  Requests stored before this version stay as they are.
- **Text typed on the computer stays out of the history:** what a teammate types into an app, on its own or among several steps at once, is stored hidden, so a password among it can't be read in the chat later (#1526).
- **More typed text from ACP agents stays out of the history:** text a teammate types into a page, a terminal or an app is now also stored hidden when its ACP agent doesn't name the tool but shows the call's whole input unchanged (#1528).

## 0.0.29

### Added

- **The rest of the texts TeamRun adds, on Settings › Instructions:** the wakes, handover and compaction texts, the Organization view's role line, the messages TeamRun sends as you, the lines around a message, and the providers' own role wrapper and wake prompts, with TeamRun's refusals, are rows of the page, editable or locked (#1139).
  An edit reaches each teammate from its next turn, and with no edits every text stays as it was.
- **Flags for you:** a teammate can put one line in front of you, for something to decide or look at that can wait while it works on (#1396).
  A blue dot, **For you, no rush**, marks the teammate and the chat, and the line shows above the message box with **Answer** and **Done**.
  A teammate that can't work, or is at its usage limit, now shows a red ring, and its card says why it can't work.
- **Messages to other chats fold into one line:** two or more messages a reply sends in a row show as one line, such as "3 messages to Bob, Alice", which opens to each (#1432).
  A reply that only sends messages to other chats now joins the group of messages it answers, whose line also says how many were sent.
  A reply with something to read, and one that runs, waits for you or failed, always stays in view.
  Group messages sent to other chats in a row, under Settings › TeamRun › Chat details, turns the new line off.

### Changed

- **Replies under one name share one footer:** several replies in a row from the same teammate read as one message, as far apart as two paragraphs, with one **Copy** and one **Show stats** under the last (#1363).
  **Copy** takes all their texts, and **Show stats** shows their totals and a line for each reply.
- **From a reply to its running tasks:** the count in a reply's header, such as `1 task running`, is now a button that opens Background tasks, scrolls to the reply's newest running task and marks the reply's tasks for a moment (#1398).
  With agents running too, as in `1 task, 2 agents running`, the agents part opens Sub-agents.
  The count and the header's other labels, such as **Waiting for permission**, are now as small as the time beside them.
- **Opened messages are easier to read:** the lines of an opened message from another chat, and of an opened **To** or **Reply to** message, stand further apart, as in a reply (#1423).
  The text size and the folded lines stay as they were.
- **A group counts what it folds:** its line no longer counts the message that stays in view under it, folded or open (#1432).
- **A chat's system lines are quieter:** steps, "From" and "To" lines, notes and times are now a lighter gray than the text written for you (#1438).
  A note that says why a reply stopped or waits, such as at a usage limit, keeps its color.
  A chat's name in such a line has the same gray, and turns blue when you point at it or reach it with the keyboard.
  The line that said how long a reply's background work went on is gone; the time is in the reply's Show stats, under Time in background.
- **A sent message shows once:** a message a teammate sends to another chat shows only as its **To** line, not also as a step "Used mcp__teamrun__teamrun_send_message" (#1464).
  While it sends, the step says "Sending a message", and one that failed or was refused stays, as "Couldn't send a message", with its error.

### Fixed

- **A Codex chat's wake always has its sub-agent's result:** when a background sub-agent ends after the reply, the turn TeamRun starts now quotes the sub-agent's result, so it no longer goes on without it when Codex hands it over late (#1376).
- **Pi isn't shown as signed out when it's slow:** when Pi fails or doesn't answer the sign-in check in time, its provider shows an error with the reason (#1379).
  It no longer says that Pi has no model, and Pi's teammates can still reply.
- **A slow model list no longer keeps a closed chat in memory:** when you close a chat while a provider is still listing its models, the window no longer holds that chat's messages until the list arrives (#1387).
- **A large generated picture with a long prompt loads:** a picture whose data and prompt were both too long to send whole now loads in the chat, or offers Retry (#1400).
  Before, the chat showed only that it couldn't load the picture.
- **TeamRun stays quick while long replies run:** saving a running reply writes only the step that changed, not the whole reply each time (#1405).
  With many chats replying at once, TeamRun now spends far less time on saves and writes far less to the disk.
- **No tooltip over an open task:** a task opened in Background tasks no longer shows its whole command again in a tooltip, which could cover much of the window (#1413).
- **An answer can't freeze TeamRun:** when you answered a question while its reply still ran, and other messages were sent in that chat at the same moment, TeamRun could stop answering until you restarted it (#1416).
- **A steered message can't freeze TeamRun:** when a full disk kept TeamRun from handing a steered message to the running reply, it tried again without a pause and stopped answering (#1419).
  The message now stays in the queue and is sent when the reply ends.
- **A waiting message can't get lost:** a full disk or a stop at the wrong moment could lose a message that was just being sent or steered (#1419).
  It now stays in the queue until it's in the chat, and when TeamRun can't tell whether the reply got a steered message, the message says so and waits for you.
- **Replies start at once while the database shrinks:** after an update, replies could wait up to two minutes at "Saving a checkpoint…" while TeamRun shrank a large database, and some started without a checkpoint (#1420).
  Shrinking now takes short steps with a rest after each, so the app keeps its pace.
  It takes longer in total, and goes on after a restart.
- **An open group follows the setting:** opening a group of messages from other chats shows each one folded or open, as Messages from other chats says (#1422).
  Before, it opened every message in the group with its whole text, also with the setting on Folded.
  One you opened or folded yourself stays that way when you close the group and open it again.
- **The first button under a reply keeps its distance from "Worked for":** the same 0.5rem gap now comes before Copy, Show stats or any other first button, where it touched the text before (#1425).
- **A reply a background task starts shows its steps and its time as they happen:** such a reply no longer waits for another reply in the chat to end before it shows anything, then says it worked for 0 seconds (#1428).
  Work shorter than a second shows as 1 second.
- **An open text on Settings › Instructions sits on one even band:** the open row and its text now share one color that reaches past both ends of the table, the pointer on them or not (#1430).
  When each text is sent is now muted beside its name, and the editor names your system's own keys for Save.
  An open text's preview now shows its Markdown formatted, where it showed the plain characters before, and "default changed" stays on the status's line.
  Most names now fit on one line, and a row's name, when it's sent and its status share one baseline.
- **One deeply nested step no longer locks its chat:** a tool call whose input nested more than about 60 levels deep made its chat impossible to open, and could keep TeamRun from starting (#1433).
  TeamRun now keeps the first 48 levels and says in the step that it left the rest out, and chats already locked this way open again.
  A saved step or message that TeamRun can't read for another reason shows a note in its place, and the rest of the chat stays.
  Such a message no longer stops TeamRun from starting, the chat from answering, or a rewind.
  An approval card whose request nests too deeply to show whole says so above the request's text.
  Pi now asks before such a tool call instead of refusing it without a word.
- **A page that only opens slowly isn't called stopped:** TeamRun now waits until a page or canvas has loaded, at most 10 seconds, before it checks that the page answers (#1436).
  A page or canvas that stopped responding shows again by itself once it answers.
- **Computer use on a slow Mac:** a teammate's request to control an app no longer fails because listing the Mac's apps takes longer than 10 seconds (#1446).
  The apps are now read in several small steps.
- **The working line stays under the newest text:** with Show only a reply's last text on, several replies under one name show **Working for** and the running step under every text written before, not under the first reply (#1450).
  Once the last reply ends, **Worked for** stays with it, above its text, and opens the steps of them all.
- **A name inside a sentence starts no one in another chat:** when a teammate sends a message to another chat, only the teammates it addresses, at the start of the message or of a line, answer there (#1458).
  A name in the middle of a sentence used to start that teammate and add it to the chat.
  Who answers your own messages stays the same.
- **A Claude chat no longer keeps its folder in use on Windows after it ends:** Claude Code could leave a search for running editors behind, so deleting or renaming the folder right away could fail (#1462).
  TeamRun now starts Claude Code without the tips that began this search, which it never showed.
- **A deep file's counts in a narrow Git view:** in the tree layout, a file several folders deep keeps its line counts and status letter whole, inside its row (#1466).
  They used to run past the row's end and were cut.
  The same holds in a diff's files and in a pull request's files.
- **Far jumps in long chats fill at once:** dragging the scrollbar far through a chat of large or many-step replies shows the rows there in a fraction of a second instead of after up to 15 seconds (#1476).
  Each block of rows is one request, with the long text of a reply's steps loaded when a step is opened.
  Reads for places already left stop instead of holding up the place in view.
- **A line staged alone lands where the file has it:** staging one new line of a reworked block in the Git view puts it before, after or in the place of the old line it came from, as the diff shows them side by side (#1487).
  It used to go after the block's old lines, even when the file has it before them.
  Where the line's place isn't sure, nothing is staged and the message says why.
  Unstaging follows the same rule.
- **A later reply's time is no longer cut in a narrow window:** under one name, the time of a second or later reply, shown while something in it has the focus, was cut at the chat's left edge where the space beside the text was too narrow (#1489).
  It's now whole on one line after **Copy** and **Show stats**, also with a longer time format, such as one with seconds.
- **Computer use on Mac** now gives the first request its full 10 seconds even when the input process starts slowly (#1498).
  TeamRun starts the process when it activates computer use and allows up to 15 seconds for startup.

## 0.0.28

### Added

- **The open file is marked in the Git view:** the row of the file whose diff is the tab in front is marked, whichever way you opened the diff (#1352).
  A file that's in both Changes and Staged is marked only in the group whose diff you see, and the mark follows the file when you stage or unstage it.

### Changed

- **A file's diff opens only in its tab:** the Git view's file rows no longer have the button that opened the diff inside the list (#1342).
  Choose the file to open its diff.
- **Empty texts stay out of the chat:** a finished reply to a message from another chat or to a background task no longer shows a last text that **Treat as an empty reply** lists, whatever else the reply did (#1359).
  A reply to your own message always keeps its text.
  With **Show only a reply's last text** on, a reply that ends on a step or a listed text still shows the last text it wrote before.
  A reply that only thought now becomes a check on the message's line too, and a finished background task whose reply says nothing leaves no row.
  A From line now stands as far under a folded To line, and under its group's line, as a reply stands under its From line.
- **Shorter tooltips on the Git view's row buttons:** they say only Stage, Unstage or Discard changes, without the file's path (#1365).
  While a row shows its buttons, its line counts are hidden whole instead of being cut.

### Fixed

- **The database stops growing with every change:** TeamRun keeps only the latest copy of a changed message or other item for sync, instead of a whole copy each time it changed, which grew a busy install's database by gigabytes a day (#1105).
  The first start after the update deletes the older copies, and the file shrinks in the background once the window has opened, in one rewrite, about 8 seconds for 2 GB on our test Mac and longer on a slower disk, when more than half of it is free, at most 2 GB is left and the disk has room, otherwise in small steps that don't pause TeamRun.
  A start that ends before the file shrank leaves the rest to the next one.
- **Less to read with a long history:** TeamRun starts, opens a teammate's profile and deletes a chat without reading every message, approval or page saved before, and `teamrun search` finds messages through the search index instead of reading each one (#1302).
  The first start after the update makes the indexes this needs, 10 to 40 seconds for a 10 GB database on our test Macs.
- **Long command outputs take less memory:** when the text of a Codex teammate's command step already contains the command's output, and the output is 256 characters or longer, the window holds it once instead of twice (#1326).
- **Long replies stay light while they run:** sorting a reply's steps no longer takes longer with each new step, and leaves much less temporary data behind, so a long reply keeps updating more often (#1326).
- **A manager's chat says who waits for you:** when a teammate's reply waits for your answer, its manager's Organization chat shows a line that names the teammate and opens the chat, instead of "No text" (#1331).
  Once the request is answered or withdrawn, the line says that the teammate waited.
- **Even space around a note line:** a note right after a reply, such as a hand-off for usage, stands as close to the reply's text as one paragraph to the next, above the reply's footer (#1331).
  A reply after a line of its own, such as a new session or a teammate's new model, stands as far below it as below another reply.
- **No update held up by a closed session:** once TeamRun closes a Claude or Codex session, nothing starts its 30-minute wait again (#1340).
  Before, such a wait could keep TeamRun's stopped runtime running, and an update could then fail because the runtime didn't exit in time.
- **Pictures from a chat's other folders show in its replies:** a reply shows a picture saved in the chat's scratch folder or one of its extra folders, not only in its main folder (#1349).
  For a picture anywhere else, the reply names the file and says that it's outside the chat's folders, instead of showing only its description.
  Teammates are told which folders a picture can be in.
- **A working reply always says so:** while any reply of a message runs, its status dot, "Working for" and Stop stay together on one line (#1358).
  Before, a background task that ended with nothing to say could hide the line of the reply still at work and leave Stop alone on an empty one.
  Replies that share one line now share its Stop too: it stops all of them that run.
- **The last line's buttons show whole:** the check and the arrow on a chat's last line are no longer cut off above the message box (#1360).
- **Staging one change puts it in its place:** Stage change and Unstage change in a diff no longer put the change's lines in the wrong order when it sits among lines that moved, such as code indented a level deeper (#1365).
- **The rest of a long message loads:** the part of a long message, tool output, picture or diff that the chat left out now loads in the installed app (#1393).
  Before, loading it always failed there, and the chat offered no Retry and wrote no reason to the log.

### Security

- **hono 4.13.16, @hono/node-server 2.1.6 and fast-uri 3.1.9:** TeamRun now installs these versions, which fix eleven published flaws in three packages that come with its MCP server (#1353).
  TeamRun doesn't use the parts of them that the flaws are in.

## 0.0.27

### Added

- **Empty replies become a check:** a finished reply to a message from another chat that says nothing becomes a check on that message's line (#1282).
  So does an empty reply to a finished sub-agent or background command, on that task's line.
  Point at the check to see who answered, when and how long it took, and select it to read the reply.
  A reply with no text always counts; add others, such as a single period, under Settings › TeamRun › Treat as an empty reply.
- **Messages from other chats fold into one line:** two or more in a row show as one line with how many there are, who sent them and when, which opens to all of them (#1283).
  Settings › TeamRun › Group messages from other chats in a row turns it off.

### Changed

- **No Worked for line on a reply without steps:** a finished reply that ran no steps no longer shows a Worked for line that opens to nothing (#1284).
  Its time stays in the reply's stats in the footer.
- **One header for a run of replies to other chats:** a teammate that answers several messages from other chats in a row shows its avatar and name once (#1288).
  Each reply sits closer to the message it answers, and the times of all messages from other chats line up.
- **A reply's steps stand back from its text:** the rows of a reply's open steps have the size of the chat's other muted lines, such as "Working for" (#1321).
  The step running now sits like the next row of the list, and it keeps its place when it ends.
- **Background commands start without a card in the modes that ask for nothing:** in an unrestricted mode, such as Claude's Bypass permissions or Codex's Full Access, a teammate's `teamrun_run_in_background` starts at once (#1335).
  Every other mode still shows the high-risk card, and a read-only mode still refuses the command.
  When the mode changes to one that asks before the command has started, the command doesn't start.

### Fixed

- **A page shows the pictures next to it:** an image a page names by a path from its file, in an `img` or a CSS `url()`, now shows (#1266).
  TeamRun keeps it in the page from the chat's folders when the page is shown, and refuses one that is missing or outside them, naming it.
  A teammate who reads the page gets a short text for each picture, and an edit that leaves that text keeps the picture.
- **Scrolling back through a large chat is faster:** each step back reads only about as much of the chat as it shows (#1308).
  Before, each step read up to 50 messages in full, however large, to show the one or two that fit.

## 0.0.26

### Added

- **A teammate as a sub-agent:** a teammate can hand part of its work to another teammate of the chat, on that teammate's own provider, model and role, and get its answer back as a helper's (#23).
  It never runs in a mode above the one that started it: when its own mode is higher, TeamRun runs it in a lower one, and its row and its approvals say it was capped.
  Turning Plan first on during the reply stops it unless it only reads, along with any background command it started, even one that outlives it, and its approvals offer only one-time answers unless it runs unrestricted.
  A plain helper is capped the same way, at the mode the reply started in, on the provider the reply really runs on after a Sustain move.
  Plan first also stops a running teammate that plans first on its own provider when the reply's provider can't plan.
  A background command it started that won't stop is noted on the reply, stays tracked until it ends, and turning Plan first on again tries once more.
  It can't start TeamRun sub-agents of its own.
  One that runs in a read-only mode starts with no shared MCP servers and with its provider's own servers off.
- **Pi on an API key:** a Pi provider can run on an Anthropic or OpenAI key from Settings, API keys instead of its own sign-in for that vendor (#1017).
  Pi gets the key from TeamRun's key helper through an entry in the Pi folder's `auth.json` that holds no key.
  The helper reads the provider's key afresh each time, so once the key is changed or cleared, or the provider is disabled, moved or removed, it gives Pi nothing more.
  TeamRun removes the entry when Pi stops, and at once on such a change, which also stops a sign-in check still running; at start it removes any entry a crash left.
  TeamRun never replaces your own Pi sign-in or a key helper of your own: when the Pi folder already has one for the key's vendor, the provider says to sign out of it with `pi auth logout` first.
  An `auth.json` TeamRun can't read at that moment is left as it is, and the check or reply fails.
- **Codex on an OpenAI API key:** a Codex provider can run on an OpenAI key from Settings, API keys instead of its ChatGPT sign-in (#1017).
  Codex gets the key only over its own input and keeps it in memory, never in its environment, on its command line or in a file, so the commands, hooks and MCP servers it starts never see it.
  A key has no plan, so the provider shows no plan usage, and Sign out signs out its own ChatGPT sign-in and leaves the key.
  A turn whose key OpenAI refuses fails at once, naming the key, instead of after Codex's retries, and the Server address hint says an empty address uses the sign-in or the key.
  Codex's own settings can't send the key to another address or keep it on disk, a provider whose key can't be read starts nothing instead of using the ChatGPT sign-in, errors never show Codex's own text, and turning a provider off, removing its key or deleting it stops its Codex at once.

### Changed

- **API key vendors:** Settings, API keys now takes only Anthropic and OpenAI keys, the vendors a provider type runs on (#1017).
  A Google key added earlier is kept and listed as not used, and can be removed.
- **Plan first stops a reply's helpers:** turning Plan first on during a reply now stops each of its helpers that could change files, running or queued, and withdraws the approvals they have open (#1082).
  A helper that only reads, such as an explorer, carries on, and each stopped helper's row says why.
  A helper still setting up when Plan first is turned on reads it again right before it launches, as a reply does, and stops without starting.
- **Sub-agents after an approved plan:** once you approve a reply's plan and its provider confirms that the reply left its plan mode, the sub-agents it starts after that run in the reply's own mode again, rather than read-only until the reply ends (#1083).
  When the provider refuses that switch or doesn't confirm it in time, they keep running read-only.
- **Runnable hints on the command line:** `list-messages` ends each shortened text with the exact `teamrun teamrun read-content` or `read-cut` command that reads the rest, in place of an internal id (#1149).
  A clipped tool output, such as a long command output, now gets a hint of its own, with its detail and path.
  On Windows the command quotes the path for PowerShell, writing a single quote inside it twice; elsewhere it quotes it for a POSIX shell.
- **A reply shows only the pictures it chose to show:** under a reply, only the images it wrote with its own file tools show, at most 4, besides those its text links (#1261).
  Images that a branch switch, a build or a script changed stay in the reply's changed-files list.
- **Noldova Desktop 0.0.53:** TeamRun ships Noldova Desktop 0.0.53, up from 0.0.51 (#1269).
  When tabs sit in the window's title bar on macOS, the new-tab button and the other tab row buttons take clicks, and the window still drags by the row's empty space.
  A web page's tab shows its icon when the page serves it from another host, and after a navigation cut off the first request for it.
- **ui-components 0.0.83:** TeamRun ships ui-components 0.0.83, up from 0.0.82 (#1273).
  A chat that follows its latest message rests exactly at its end.
  A narrow running tool call keeps room for its title until its icon folds.
- **A context window the provider names no limit for takes any size:** a Codex teammate, or a local model whose server reports no length, now takes any custom context window, such as 400K or 900K, instead of stopping at 128K (#1281).
  Claude Code takes any size from 100K until a reply has reported the model's window, instead of stopping at 1M.
  The provider decides what it takes; if it refuses a size, the reply shows its own error.
  The smallest size is now named exactly, such as 2.048K, so typing it works.
  A custom window stays when TeamRun reads the provider's models again, such as after a restart.
- **Background tasks named by what they're for:** the Background tasks panel names each task by its description, as the teammate gave it or as its step in the reply is titled, with its command when you point at the task and when you open it (#1285).
  A task with no description is named by its command, as before.
  Moving a command to the background scrolls the panel to it.
- **Claude Code and Pi start faster with an API key:** TeamRun now loads only what it needs to check Claude Code's managed settings and to hand over the key, instead of most of the app each time (#1294).
- **Git 0.0.50:** TeamRun ships git 0.0.50, up from 0.0.47 (#1259, #1309).
  A diff tab's header shows the file's whole path from the repository's top, with its folders muted; choosing a folder or the file shows it in the system's file manager.
  The Git panel's rows no longer show a tooltip, which opened over the next row and took its click.
  Staging or unstaging a file with the pointer no longer scrolls the Git pane.
  Staging in a large repository is faster, and a row that was clicked and left no longer looks hovered.

### Fixed

- **Copy on an empty reply:** a reply that has no text, such as one that failed before it wrote anything, no longer shows Copy, which copied nothing; its stats button takes Copy's place, as on a reply still being written (#1096).
- **Background commands ask first:** a teammate's `teamrun_run_in_background` now shows a high-risk card naming the command, its folder and what it's for before each start, in every mode, unrestricted ones included, and starts nothing that was denied, stopped, or whose folder or mode changed while the card waited; the card's wait doesn't count against the tool call's time, and in an unrestricted mode it says why it still asks (#1117).
  Noldova Desktop resolves the folder once more right before the shell spawns, so a folder swapped for a link at the last moment starts nothing either.
- **Sustain keeps a teammate's mode on another provider:** a teammate moved to another kind of provider when its usage runs out now runs in that provider's mode with the same authority or less, never more, so a Codex teammate in Read Only no longer runs in Claude's Accept edits; a provider with no mode that fits is skipped, and a usage hand-off can take the turn when no other entry is left; an added ACP agent, whose modes don't say what they allow, is taken only for a teammate whose own mode allows everything.
  The mode is checked again right before the provider starts the turn, before a finished background task wakes the provider and again before TeamRun follows it up, before a message is steered into it, when you allow one of its asks and again as the answer reaches the provider, when a tool asks for permission or it sends to another chat, and as soon as you lower the teammate's mode, so lowering a teammate's mode after a turn was prepared stops it from running in the old one, and a teammate whose own mode only reads, or that plans first before its plan is approved, gets no permission; approving its plan is checked by the mode it goes on in, and again right before the provider leaves its plan mode, for a helper it starts as for itself (#1118).
- **A task Grok wakes a chat with follows the chat's mode and Plan first:** the reply it starts runs in the chat's mode at that moment and plans first when Plan first is on, and TeamRun waits for Grok to confirm that mode before any tool runs.
  If Grok was started to approve its own tools and the chat now asks for less, Grok can't switch, or Plan first is turned on while it switches, TeamRun stops the reply before it runs a tool and says why, and your next message starts Grok again in the chat's current mode (#1121).
  When the chat's mode only reads and Grok's session offers TeamRun no way to check its tools, the woken reply is stopped the same way.
- **A failed reply says why and offers a way on:** a reply that fails again in the session the teammate's last reply failed in says so, and **Start a new session** under it starts the teammate's next reply in a new session (#1148).
  Grok's answer that its usage balance is exhausted now ends the reply as a usage limit, with the plan's reset when Grok gives it.
  `list-messages` shows a failed reply's error after its text.
  A failed reply's error carries the provider's error code, and the log names the code without the provider's text.
  A reply stopped at a usage limit keeps the provider's words after the stopped line.
  **Start a new session** resets only the session that failed and goes away once a later reply or a reset follows it.
- **A mode lowered during a check is caught at its use:** lowering a teammate's mode while a message is being steered into its turn, or while TeamRun reads the mode for one of its tool's asks, now checks the turn again before the steer goes in or the ask is answered, so neither goes through on the mode it had before (#1198).
- **Edited files** skips files in a repository cloned into the chat's folder during a reply, leaving room for the reply's own edits (#1223).
- **Pages show their styles and fonts from the CDNs:** a page now loads stylesheets and fonts from cdnjs, jsDelivr and unpkg, as its instructions say (#1229).
  Before, such a page showed unstyled.
- **Codex wakes that fail at their end stop waiting:** a Codex wake whose turn fails while it finishes, such as when the wake of another sub-agent that ended during it can't start, now ends as failed, and its thread is released once it has been idle long enough (#1231).
  The cause goes to the log instead of being lost, and so does each further failure at that turn's end.
- **Relative links in a chat's extra folders:** a reply's relative link to a file or an image now opens and shows when the file is in one of the chat's extra folders, not only in its main folder (#1240).
  TeamRun looks in the main folder first, then in each extra folder in order, and never follows a symbolic link out of the folder it is in.
  Open and Show in folder use the file TeamRun finds at that moment, and when a file is found nowhere, the message names each path in the chat's folders that TeamRun looked at.
- **A chat that jumped:** with Messages from other chats set to Open, a chat no longer jumps up and down, or shakes its scrollbar, as it opens, scrolls or switches the setting; it stays at its end, and a chat ending on a folded From line rests at its end instead of a few pixels short (#1254).
- **Cut diffs say why they stop:** when the rest of a long diff can't be loaded, its card says "Couldn't load the rest of some diffs." with Retry, instead of blaming the diff's size (#1267).
  TeamRun logs the failed read on both ends, with its method, path and error, never its content.
  A long diff loads its rest faster, reading the stored reply once instead of once per part.

### Security

- **Plan first** turned on while a reply waits to start, such as on a shared account's card, now holds for that reply: it starts planning, without shared servers, instead of in the mode it read before it waited (#1119).
  One turned on in the last moment before the provider is called starts nothing and leaves a note to send it again.
- **Plan first stops work that can't switch to planning:** turning Plan first on while a reply runs no longer leaves it able to change files (#1120).
  That holds when its provider refuses or misses the switch to planning, or can't switch a running reply.
  TeamRun stops that reply, says why under it, and starts the teammate's next reply in a new session.
- **A Claude Code wake TeamRun refuses can no longer call a tool first (#1123):** a session Claude Code wakes on its own kept running the woken turn after TeamRun refused it, and could still call a connected server's tool before it exited.
  Every Claude Code tool call now first asks TeamRun, in every permission mode, whether a turn it runs owns the call; a call from a wake TeamRun has not opened waits until the wake is set up and Claude Code has confirmed its mode, and is denied when TeamRun refuses the wake, its setup fails or the decision takes longer than 45 seconds, and a refused wake now stops the session's process at once.
- **Long terminal output hides a Claude key it cuts through:** a Claude Code step that runs a command in a TeamRun terminal now hides an API key in its output before cutting the output to its last part, so a key that crossed the cut no longer shows its end in the step (#1171).
  A tool result whose text only reads as a key once TeamRun decodes it hides that key too.
- **A handed teammate's asks follow its own Plan first:** with Plan first on, a teammate handed work by another reply can no longer have an ask approved while it still owes its own plan, even when the reply that handed it the work has its plan approved (#1264).
  TeamRun denies such an ask, as it does in that teammate's own reply, until its plan is approved.
- **cross-spawn 7.1.2:** TeamRun now installs cross-spawn 7.1.2, which fixes three published flaws in how it starts batch files on Windows, one of them critical (#1306).
  TeamRun starts your MCP servers through its own launcher, not through cross-spawn.

## 0.0.25

### Added

- **A file's menu on its chip everywhere:** right-click a file's chip in the **Activity** panel, or in the row that says what came back when work wakes the chat, for **Open** and the system's folder item, as in a reply's text (#1067).
  A chip in replies that came back from another chat names and opens the file in that chat's folder.
  **Open** finds a file whose link has an encoded space, such as `My%20Plan.md`, or is a local `file:` link.
- **Settings › Instructions** lists the texts TeamRun adds to what each teammate receives, with when each is sent and whether it's Default, Edited or Locked (#1097).
  Open a text to read it, **Edit** it for every teammate from their next turn, **Reset** one, or **Reset all edits**; a text keeps the variables TeamRun fills in, such as `{scratch folder}`.
  When a new version changes the default of a text you edited, its row says **default changed** and shows your text beside the new default, to keep yours or take the new one.
- **Unit colours:** each unit type has a colour, and a unit takes its type's colour unless you give it its own in the unit editor's new **Color** row; its first swatch, named for the type, such as **Team's color**, takes it away again (#1156).
  A new type starts on the standard colour your types use least, and you can still choose another or **None**.
  Types that had no colour each get a standard one when you update, so your chart tells them apart.
  A type with a colour and no icon shows a plain shape in its colour.
  Teammates can set or clear a unit's own colour with `teamrun_update_unit`.
  Messages moving in the organization now take the colour of the unit they come from first, and of the one they go to only when the sender has none.
  A message still being written is drawn at full strength, so its dots stand out from the chart in every colour, light or dark.

### Changed

- **Tidier organization cards:** a teammate's status dot lines up with its activity row, and the chat's name stays on one line, ending in `…` when it doesn't fit (#1155).
  The last message shows as plain text, without Markdown marks, code fences or list markers.
  A folder that isn't a Git repository reads **No Git repository**.
  The files line folds into a count and the first two names, such as `20 files · NOTE.md, 1080.md, +18`, and with more than two files it opens to list them all.
- **Worked for at a reply's top:** with Show only a reply's last text on, a finished reply keeps its **Worked for** line at its top, where its **Working** line was, so its steps open right under the line you click, above its last text (#1190).
  The reply's footer keeps only its actions.
  With it off, a working reply's live step now sits right under its last steps line, and its **Working for** line comes after it, last before the actions, where **Worked for** lands once it ends.
  A reply with no text and a single step names that step, such as "Claude Code compacted its context.", instead of "No text".
- **A reply from another chat** shows as one small muted line, such as **From Bob · Operations ›**, with its time and no avatar, instead of a full message row (#1191).
  It opens to the reply in the same muted text as an opened **To** line, and follows **Messages from other chats**.
  A search hit inside it opens it first.
- **Opening a reply's Plan card** shows the plan in place and no longer opens the Plans view in the side dock (#1219).
- **Noldova Desktop 0.0.51:** TeamRun ships Noldova Desktop 0.0.51, up from 0.0.49 (#1212, #1220).
  A program TeamRun starts, such as a teammate's command, checks once more right before it starts whether it was cancelled or an update is being prepared.
  A start cancelled at that moment no longer starts the program and then stops it.
- **A calmer chat on ui-components 0.0.82:** TeamRun ships ui-components 0.0.82, up from 0.0.76 (#1086, #1209, #1225).
  Messages use line height 1.5, with one even gap between a message's name, its text and its muted lines.
  Icons are drawn lighter.
  A running tool call shows its spinner alone, and nothing in its header moves when it opens.
  Pill tabs are a little narrower.
  Dragging a long chat's scrollbar to the end no longer moves the rows when you let go.
  The message box reads "Describe the work…", and the send button's tooltip says Enter sends and Shift+Enter adds a line.
- **Git 0.0.47:** TeamRun ships git 0.0.47, up from 0.0.46 (#1233).
  A new or deleted file's diff shows its one side from the first frame, instead of two panes for a moment.
  A pull request's checks show a spinner while running and a hollow circle while queued, with each state named beside its glyph.
  A file row in the Git panel shows its name as a tooltip only while it's cut short.
  The Git panels' right edge lines up with the content under the dock's tabs.

### Fixed

- **Background work after a reply:** a reply whose Claude Code agents go on in the background after it ends now counts them in its header beside its running tasks, such as `1 task, 2 agents running` (#1107).
  Once they end, a line says how long the work went on after the reply.
  A reply no longer reads Completed while its agents still add steps.
  Its live step stays in place, can be opened, and says it's waiting while it waits.
  TeamRun's own sub-agents still running after the reply count in the same chip.
- **Checkpoint watchers stop with their folder's last chat:** deleting a project's last chat, moving it out, or detaching a folder no other chat uses now stops that folder's file watcher instead of leaving it running until TeamRun quits (#1116).
  The folder's checkpoints stay.
- **A teammate's send goes only where you allowed it:** a teammate's message to another chat is sent only while everything the card showed when you allowed it stays the same (#1124).
  That is the chat, its folder, who it starts, the provider, account and mode each of them runs on, and the message.
  The card names each provider as the Providers page does, each mode by its name with Plan first, and the folder where its links lead.
  If any of that changes before the send, a new card asks you again.
- **Long messages from other chats** show loading progress under each preview when opened (#1160).
  If loading fails, choose **Retry** to read beyond the preview.
- **A dropped Grok turn no longer wakes the sender early:** when a Grok background task's promised prompt doesn't come in time, TeamRun now stops waiting only for that task, so a sender still waiting on another task's follow-up turn is woken after that turn, not before it (#1163).
- **Moving a command to the background** reports a missing note to the manager if the reply disappears before TeamRun can save it (#1167).
- **Claude Code background tasks** keep their output in the chat that started them, even when another chat uses the same task ID (#1172).
- **A stopped reply keeps its last word:** stopping a Claude Code reply that uses an API key now keeps the last word of the text received so far (#1173).
- **Codex after a message-size failure:** the next message to a Codex teammate whose app-server outgrew the message size limit starts a new app-server, instead of failing with "The Codex app-server is not running" until the app restarts (#1236).
- **Codex on a model server:** a Codex teammate whose account uses a model server runs its turns, instead of failing every turn with "The Codex profile has its own "teamrun-server" provider…" when Codex lists that provider's unset settings, as Codex 0.177 does (#1247).
  TeamRun still refuses a turn when the profile gives that provider a key, headers or another setting that could reach the server.

### Security

- **API keys stay out of reach of Claude Code's commands on Linux and macOS:** a Claude Code provider that signs in with an API key now gets it once, through a pipe, when Claude Code starts, so a command or hook Claude Code runs can no longer ask for it again (#837).
  Windows, and Claude Code before the version that reads the key this way, keep the key helper, and the provider says so, with how to update outside Windows.
  Either way the person's own Claude Code settings can no longer send the key to another server, and Claude Code's error output and failed replies show the key as hidden.
  When an administrator's Claude Code policy runs a policy helper, TeamRun doesn't hand over the key and says to use the profile's own sign-in or ask the administrator.
- **A cleared mode holds for wakes:** a wake reply whose chat or teammate is back on the provider's default mode now runs in that default, Accept edits for Claude Code and Default for Codex (#1122).
  Before, it ran in the Bypass permissions or Full Access its session held while a background task ran.
  When Claude Code won't leave a mode other than Plan, TeamRun stops the wake and ends that Claude Code at once, even when it ignores the stop, and sends it nothing more.
  A message to that chat restarts Claude Code in its own mode and resumes the conversation.
  A message sent while that Claude Code is still ending waits for it to end and starts a new one.
  When ending it also ends background tasks, such as a dev server, the message's note says so.
- **A background wake no longer runs on servers or an account its chat may no longer use:** when a sub-agent or shell task ends and wakes a Claude Code or Codex chat, TeamRun first checks that chat's live session against what a new launch would get (#1123).
  If the chat turned read-only while the session still has MCP servers, or the chat moved to another account, key or profile, or turned its own servers off, the wake stops before any tool runs and says why.
  The session is retired, so the chat's next message starts the teammate again with only what it may use now.
- **Compaction summaries hide every stored Claude key:** when a Claude Code session moves to another provider, TeamRun now hides every Anthropic API key it keeps in the session's last compaction summary, not only the provider's current key (#1170).
  A summary that quotes a key the session used before its provider moved to another key or to its own sign-in no longer carries that key into the next session.
  When a key can't be read from the secret store, TeamRun moves the session without its summary.
- **A removed Claude key stays hidden:** when an Anthropic API key is removed in Settings, TeamRun now keeps only its length and two digests of the whole key, never the key or any piece of it, and still hides that key wherever Claude Code shows it in full, such as in a session's compaction summary, after a restart too (#1184).
  A piece of a removed key that a text cuts off at its end or start isn't hidden, since hiding a piece would mean keeping digests of the key's pieces, and those would let someone rebuild the key.
  When the secret store can't give the key's value, such as while it's locked, TeamRun refuses to remove the key, keeping it and its providers, so that it never stops hiding it.
  A key shorter than 20 characters keeps no digests, since short ones could be searched back to the key, and isn't hidden once removed.
  The digests are kept for good, on this computer only, and aren't shared with your other devices.
  When the same key is added again, its cut-off pieces are hidden again too.
- **Claude Code hides every stored key in its replies:** a Claude Code reply now hides every Anthropic API key TeamRun keeps, not only the key its provider runs on, even on the provider's own sign-in, so a key it reads from a file shows as hidden (#1199).
  A key added while a chat is open is hidden in the chat's next reply and in a reply a background task's end starts; a provider with a server address hides the stored keys too, and a sign-in check hides them in what it saves about the account or the failure.
  When TeamRun can't read a stored key, the reply fails with a note naming the key and asking to check it in Settings instead of running without hiding it.

## 0.0.24

### Added

- **Move a command to the background:** on Claude Code, a command that holds up a reply shows Move to background under its step, as Ctrl+B does in Claude Code (#1103).
  The reply carries on, the command shows in Background tasks, and the teammate is woken when it ends.
  A manager moves its direct report's command the same way with the `teamrun_move_command_to_background` tool, and the reply names who moved it.
- **Codex's persistent effort comes with a warning:** the effort menus show a note under Codex's Persistent level saying it can run for hours and uses much more of your plan, and while such a turn waits, the chat shows how long it may wait (#1114).

### Changed

- **Denser trees:** the Explorer's organizations, teammates, projects and chats are 1.5rem high and 0.125rem apart, about 15% more rows in the same height (#1063).
  New chat, Open folder, Open browser and the Explorer's section headers keep their height and spacing.
- **Replies to another chat** fold into a Reply to line when TeamRun sends the answer back to the teammate who asked (#1080).
  Open the line to read the answer or select the chat name to go there.
- **Noldova Desktop 0.0.49:** TeamRun ships Noldova Desktop 0.0.49, up from 0.0.46 (#1091, #1089, #1165).
  It loads its fonts while the window is idle after launch, so the first big chat opened afterwards lays out faster on Windows.
  TeamRun's database keeps only its last update backup and its last migration backup, instead of the last three of each, and removes the older ones once TeamRun has started.
- **Git 0.0.46 and checkpoints 0.0.21:** TeamRun ships git 0.0.46, up from 0.0.44, and checkpoints 0.0.21, up from 0.0.20 (#1129).
  A link to a GitHub Actions run, one of its jobs, or a commit shows as a chip, and its card shows the run's workflow, conclusion, duration, branch and commit, or the commit's message, author and lines changed.
  In the Git view, a commit made right after staging waits for the newest status instead of going out on the one from before the stage.
  The diff document shows its change count only once its first comparison has landed, instead of "0 changes" for a file that has changes.
- **Reply steps** show what a teammate is doing in words, such as “Read index.ts” (#1140).
  Open a step to see the command and its output.
  Failed Pi and local model tool calls now show **Failed** and follow **Open failed steps**.

### Fixed

- **Failed background tasks follow Open failed steps:** with Open failed steps off, a failed task in Background tasks stays folded, with Failed on its line, until you open it, as a reply's failed step does (#1101).
  With it on, the task opens by itself.
- **Woken after background work:** a teammate who asked to be woken when another chat's replies end is no longer woken while a reply there still has a sub-agent or background task running (#1130).
  It's woken once that work, and the turn the other chat's teammate takes for it, have ended, with that turn's text, and only once, even when the agents end at different times.
- **Space above the message box:** the last row of a chat or of an Organization chat, a running reply's Stop or a finished reply's footer with Copy, now sits 1rem above the message box instead of nearly touching it (#1145).
- **Messages from other chats** fold again to their sender's line, such as **Bob · Operations ›**, under the Messages from other chats setting, Folded by default, as they did before the chat's new look (#1150).
  This covers a message a teammate sends from another chat and an answer that comes back from one; select the place to go to that chat.
  An opened **To**, **Reply to** or incoming message shows its text in the line's muted color and smaller size, one paragraph gap below its line.
  The place link on a **To**, **Reply to**, sender, **No reply from** or wake line shifts its color on hover instead of underlining.

### Security

- **An added ACP agent's commands wait for you:** a command an added ACP agent runs in TeamRun's terminal now asks on its own **Run a command** card, with **Run once** and **Don't run**, unless a permission card you approved named that command in that folder (#1126).
  The card shows the command with each argument's boundaries, its folder and every environment variable the agent sets for it.
  A command that sets its own variables, or has an argument with a space or a quote, always asks.
- **Reset token stops the old token's waiting messages:** a message an outside session sent with the old token that TeamRun hadn't yet passed to its teammate is now refused once you choose **Reset token**, so no teammate starts and no new chat opens for it (#1127).

## 0.0.23

### Added

- **Drag a canvas to pan it:** drag a canvas tab's background, margins or an artboard's title, or hold Space and drag anywhere, artboards included, to move around the canvas, by mouse or pen; the middle button pans too (#832).
  Space works while the canvas has focus, not an artboard: once you click inside an artboard, Space goes to it, and a click on the background or a title gives Space back to the canvas.
  The cursor shows a hand where a drag would pan and a closed hand while it drags.
- **TeamRun compacts sessions their tool never compacts:** Claude Code on a model server whose context length is under 100,000 tokens, which Claude Code never compacts on its own, is compacted by TeamRun near that length, as a Local models session is (#852).
  Where TeamRun can't rewrite the tool's session, the next turn starts a new session from TeamRun's summary, with the latest messages whole, and the chat's line says so.
- **Cards for files in a chat's folder:** a reply's link to a file in the chat's folder, or in a folder added to the chat, shows as a chip with the file's folder and name, and its card shows on hover, with when the file last changed and its first lines (#967).
  A reply that's only such a link shows the card under it, and the card opens the file in its app; the folder's name on the card shows the folder in the file manager, with a tooltip naming it as the system does: Show in Finder on macOS, Show in File Explorer on Windows, Open containing folder on Linux.
  Right-clicking a file's chip in a reply's text or steps, or the file's name or the folder's name on its card, opens a menu of Open and that same item.
  The app reads at most the file's first 4 KB, two files at a time, and never follows a symbolic link; a link to a file outside the chat's folders stays a plain file link.
- **Pull requests in the Explorer and a Changes view:** a chat's row in the Explorer and the Organization tree shows an icon for each state of the pull requests the chat opened or worked on, with a count above one, and resting the pointer on it shows each pull request's card (#1004).
  The new Changes view on the right lists the shown chat's pull requests with their checks, review and lines added and removed, opens one on a click, and shows each repository's uncommitted lines.
  The view at the bottom that lists a chat's edited files is now named Edited files.
  Teammates open it with `teamrun_open_panel` and `EditedFiles`, while `Changes` now opens the new Changes view.

- **Group messages within:** Settings › TeamRun › Chat details › Group messages within sets how many minutes apart a sender's messages may be and still share one avatar and name, 10 by default; at 0 every message shows its own (#946).
- **Show a message's footer:** Settings › TeamRun › Chat details › Show a message's footer shows every message's footer line always, in place of only on hover and focus (#946).

### Changed

- **Chat messages line up with the composer:** message text now spans the same column as the composer, and on a wide window each sender's avatar sits in the margin to its left (#946).
  A message's name line sits 0.5rem above its text, and its paragraphs, list items and code blocks are 0.5rem apart.
  A follow-up message shows no time of its own; its date and time stay in its tooltip.
- **A message's tools sit in a footer line under it:** how long a reply worked, Copy, the stats button and Stop sit on one line under the message's text, shown on hover and focus, and that line is the gap before the next message, so nothing moves when it shows (#946).
- **Your own messages stay on the right:** your messages keep their bubble at the right side with no avatar or name, with Rewind to here and Copy in a footer line under the bubble (#946).
- **Messages from other chats look like any teammate's message:** a message another chat's teammate sends, and each reply a chat's wake brings back, shows open under that teammate's avatar and name, with where it came from, a "reply" tag on a reply, and a button that opens that chat; a wake that brings back several replies shows each under its own teammate, a failed or interrupted one with its state and a line saying so (#946).
- **Messages group within 10 minutes:** a sender's message joins their previous one under one avatar and name only when it comes within 10 minutes of it, up from 5 (#946).
- **A teammate's status dot in place of the working spinners:** a chat's tab, its "Working for…" line, its row in Projects and Chats, a running sub-agent in the Sub-agents panel and an Organization card's running line show the teammate's status dot instead of a spinner (#1013).
  The dot pulses green while the teammate works, and in a chat's tab, its "Working for…" line and on the Organization card it turns a still amber while a reply waits for your approval.
  A chat's tab also says it waits for your answer while a reply waits for your approval.
- **Noldova Desktop 0.0.46:** TeamRun ships Noldova Desktop 0.0.46, ui-components 0.0.76, Checkpoints 0.0.20, Browser 0.0.11 and Git 0.0.44 (#1029, #1058, #1071, #1088).

### Fixed

- **One card for a message that's only a link:** pointing at or tabbing to the chip of a message that's only a link to a pull request, an issue or a file no longer opens a second copy of the card already shown under the message (#967).
- **Waiting messages from the command line:** adding or editing a waiting message from the command line answers with its long text clipped, as a send does (#1003).
  A send whose answer is still too large now fails as too large, not as an internal error.
- **Local models start without a PowerShell module search:** on Windows, the check for a leftover model server no longer searches the PowerShell modules installed on the computer, which took 12 to 15 seconds with large module sets (#1027).
  It gives up after 15 seconds.

- **Local models' commands stop with everything they started:** a local model's server and the commands it runs now start through Noldova Desktop, so stopping a turn or a command that runs too long ends the command's whole process tree, and a model server TeamRun left after a crash ends when Desktop starts again (#1092).

### Security

- **A sub-agent can't start sub-agents of its own:** a sub-agent's turn runs with its provider's own tools that start agents turned off, on Claude, Codex, Grok, OpenCode and Copilot (#1077).
  On Antigravity, Cursor and an ACP agent you added, which can't turn their own sub-agents off for one turn, TeamRun now refuses to start a sub-agent and says why.

## 0.0.22

### Added

- **Canvas zoom and focus:** the canvas tab zooms in and out, to 25%, 50%, 100% or 200%, fits the whole canvas to the tab, and focuses one artboard at a time, from its toolbar and keys (#13).
- **A teammate's model and effort for one chat:** Model and effort in a member's menu sets the model, effort and speed that teammate uses in this chat, from those its provider offers, and Use own model and effort clears them (#244).
  The history says who set what, and a teammate can set its own, or ask you to set another's, with the `teamrun_set_chat_settings` tool.
- **Local model servers as providers:** add a Local models provider with a model server's address, such as Ollama or LM Studio on this computer or your network, and its teammates chat with that server's models (#525).
  TeamRun checks that the server answers, lists its models with the context each runs, shows a server that stops answering in Providers, and warns when an `http://` address on the network sends chats unencrypted.
- **Claude Code and Codex on a model server:** give a Claude Code or Codex provider the address of a model server without a key, such as Ollama or LM Studio, and its teammates run Claude Code or Codex on that server's models; leave it empty to keep your own sign-in (#525).
- **Prevent sleeping:** while any teammate is replying, including while a reply waits for you to answer a permission card, TeamRun keeps the computer from going to sleep on its own, and lets it sleep again as soon as the last reply ends (#850).
  It's on by default; turn it off with Prevent sleeping under Replies in TeamRun's settings.
  Closing the lid, or putting the computer to sleep yourself, still puts it to sleep.
- **TeamRun compacts local sessions:** a Local models teammate's session is compacted by TeamRun when its context nears the model's context length, and on `/compact` (#852).
  TeamRun asks the model for a summary of the chat so far, keeps it with the latest turns, and shows a line with the summary where the compaction happened.
- **Link cards:** a message that is only a link to a GitHub pull request or issue shows the item's card under it once the item is read (#947).
  The card shows the item's state, place, title and author, and its changes or comments.
  Cards appear in a chat with a folder and in a chat without one, under your own messages and under replies, and their links open as the chat's other links do.
  Cards for CI runs and commits come with a later Git release, with no change in TeamRun.

### Changed

- **Plainer permission details:** a permission card shows a detail its module marks bare, such as a commit's message or its list of files, as the value alone,
  without its label, and then sets each detail apart from the next with an empty line.
  Each line of a bare message starts with a bar, so a message line never reads as one of the files.
  Other details keep their labels, and so do a bare detail with a blank value and a secret, which stays hidden (#11).
- **Forgetting a project:** forgetting a project also deletes its checkpoints, which nothing could use once its chats are gone, and the confirmation says how many it holds (#24).
- **Real line numbers for Claude Code's edits:** a Claude Code edit in a reply's edited files shows each change under its hunk's header with its real
  line numbers, read from the edit's own result, where it used to show the old and new text alone (#25).
- **GitHub's shared MCP server with several accounts:** a turn signs in with the GitHub account that reaches the repository in its working folder, read from that folder's `origin` on github.com, instead of always the first account (#258).
  A turn with no working folder, a folder outside a repository, or an origin on another host keeps the first account, as before.
  The first time a chat would sign in with an account other than the first, TeamRun asks the person, naming the account and the repository, and remembers the answer for that chat.
  It asks even when the first account is signed out, and turns of a chat that need the account at once share one question.
  A refused account gets the first account.
- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.43, ui-components 0.0.73 and Angular 22.3.3: a module can keep the computer from idle sleep, which Prevent sleeping uses, a tab chosen for the first time keeps the tab left in sight until its own content renders, a tab held or hidden that way is hidden from assistive technology too, a web view's page already at an address reports its state when it binds, and on Windows a program that exited no longer keeps its record until its part stops (#850, #917).
- **Terminal:** a terminal draws at 12 pixels by default, as the code editor does, and `terminal_run` gives a shell that is still starting up to 29 seconds (#850).
- **Hand-offs to a less restricted teammate ask first:** when a teammate hands off to one whose mode allows more than its own, such as from Plan or Manual to Accept edits or Bypass permissions, the handed-off reply asks you before it starts and names both modes (#877).
  A mode TeamRun doesn't know, such as a registry ACP agent's, counts as unrestricted, and a reply that continues on a fallback provider in a mode that allows more asks again.
  A teammate whose plan isn't approved yet counts as Plan, and when several teammates' hand-offs, or a usage hand-off, start one reply, it compares against the one that allows least.
  If you deny it, that reply ends without a turn; a hand-off to a mode that allows the same or less starts as before.
- **Long chats open sooner:** opening a chat reads its messages first, and the Sub-agents badge and the Git view's folders read only that chat's replies with sub-agents or file changes, so a chat of thousands of replies shows its first rows a third to two thirds of a second sooner (#934).
- **Organization chats name the teammate's place:** a message from a teammate's own Organization chat, and one sent to the teammate there, names where the teammate sits in the organization, such as "FLAKES · Operations" and "To FLAKES · Operations", rather than repeating the chat's title, "Organization · FLAKES" (#943).
  A teammate in no department shows its organization's name, the label still opens that chat, and messages from or to any other chat keep the chat's title.
- **Grouped chat messages:** a chat message's avatar sits in a gutter beside its text, with the sender's name, place and time on one line above the text (#946).
  Messages in a row from the same sender, on the same day and at most 5 minutes apart, share one avatar and name line, and each shows its time in the gutter on hover.
- **Link chips without a folder:** a chat with no folder now shows link chips too, for links that name their repository, such as `owner/repo#12` (#947).
- **Git:** TeamRun ships Git 0.0.40, which reads link references outside any repository; Git's "Add repositories" scan and its file watching keep out of the home folder's protected folders on macOS (#947).
- **Components:** TeamRun ships the components kit 0.0.73, whose link reference card has a look for under a message and keeps its place's and author's names whole (#947).
- **Messages from another chat ask too:** a message a teammate sends to another chat asks you before it starts a teammate there in a mode that allows more than the sender's, with the same card as a hand-off (#957).
  A chat's default teammate is checked the same way, as the sender or as the teammate a message starts.
  Messages you send start replies as before.
- **Claude Code's cards say why they ask:** when Claude Code gives a reason for an ask, in any permission mode, its card shows a "Why you're asked" line with it, such as Claude Code's own safety check, which asks even in Bypass permissions, or an ask rule in your Claude Code settings (#961).
  The reason comes from Claude Code, with terminal formatting removed and hidden characters escaped.
- **Git and checkpoints keep out of the home folder:** TeamRun ships Git 0.0.40 and Checkpoints 0.0.19 (#963).
  Git's Add repositories no longer walks into the home folder's protected folders, such as Desktop, Documents and Downloads on
  macOS, and Git never watches a worktree that is the home folder or holds it.
  Checkpoints doesn't cover the home folder itself or a folder above it, and a reply in such a project says so in its note instead
  of saying that taking a checkpoint failed; a rewind that would restore it says the same.
  A rewind's preview of a whole project walks only the paths that differ, where the folder's watch vouches for the rest, so it comes
  much sooner in a large folder.
  A teammate's commit card now shows the message and the files without their labels, the message behind a bar, while the other
  details keep their labels.
  A terminal command's permission request shows every invisible character as its code point, not only a hand-picked few.
- **Antigravity runs as Google's Antigravity CLI:** TeamRun now runs Google's Antigravity CLI as `agy acp`, as Google ships it, in place of Antigravity's earlier ACP server, and works with 1.5.28 or newer (#997).
  Your own `agy` comes first when it is new enough; otherwise Install downloads the CLI from Google's update feed, checked against the SHA-512 Google lists, and TeamRun no longer re-signs anything on Intel Macs or changes the program on any platform.
  Antigravity's modes are now Default, Accept edits, Auto and Plan, the CLI's own, and YOLO, so Plan mode works, and its model offers the thinking levels Low, Medium, High and Extra.
  Its questions show as TeamRun's question cards, and its sub-agents show as rows with their steps under them.
  TeamRun never reads Antigravity's sign-in, which the CLI keeps in the computer's keychain: it asks the CLI whether it is signed in, and identifies itself to the CLI as TeamRun.
  That one sign-in is shared by every Antigravity profile and your own `agy`, so TeamRun now takes one Antigravity provider per computer, and its Sign out says it signs your own `agy` out too.
- **Terminal 0.0.24:** TeamRun ships Terminal 0.0.24 (#1007).
  After an emoji, a terminal command's permission request keeps only the text and emoji presentation selectors, so a keycap still shows as itself.
  Any other variation selector there, or a repeated one, shows as its code point.
  After a CJK ideograph every variation selector still stays.

### Fixed

- **More hidden characters show on asks:** a permission card now shows as a code point every default-ignorable and format character Unicode lists, the Hangul fillers, lone surrogates, and variation selectors except U+FE0E or U+FE0F after an emoji and any of them after an ideograph, so text a teammate asks about can't hide them (#780).
  An emoji's presentation selector, as in a keycap, and an ideograph's variation selector stay as they are.
- **A wrong Anthropic key fails at once:** a Claude reply whose API key Anthropic refuses now fails on Claude Code's first retry with a message that names the key, never its value, and points to Settings, API keys, instead of hanging for minutes while Claude Code retries (#853).
  On the provider's own sign-in such a retry shows as a retry, since Claude Code may be refreshing an expired token, and a refused sign-in says so once Claude Code gives up; a Claude result that reports an error no longer counts as completed.
- **Retries show on the reply:** while Claude Code retries a request after a rate limit, an overloaded service or a lost connection, the reply's status reads "Retrying (2 of 10)… HTTP 429: rate limit" until it goes on, so it never looks hung (#853).
- **Compacting Antigravity and fx:** `/compact` compacts an Antigravity or fx session that lists it, in place of being refused (#859).
  Settings › TeamRun › Abilities says both compact, as their current versions do.
  fx says so in its own reply, which no longer adds a warning that the context may not be compacted.
- **Attaching a folder from a running turn:** `teamrun_attach_chat_folder` no longer asks you to allow an attach that TeamRun then refuses (#861).
  While a reply runs in that chat, or a turn runs in that folder or its repository, including the teammate's own, it is refused before you're asked, with the reason.
- **Chats of a deleted unit or a removed teammate:** after you delete a unit or take a teammate out of an organization, the chats placed there show at once under the unit's parent or back under Chats or their project, no longer missing from every list until something else reloads them (#862).
- **Unsent messages:** a reply no longer shows a message it tried to send to another chat as sent when the send was denied, failed or hadn't finished; only the step shows (#863).
- **Messages to a teammate's own chat:** a message a teammate sends to its own chat shows open under its name, no longer folded as one from another chat with a link to the chat already open (#864).
- **Reset session holds:** after Reset session or `/reset`, a teammate no longer gets back what it remembered from before the reset (#865, #866, #868, #867).
  A turn that was running when the reset landed and then moved to another account at a usage limit starts afresh and keeps no session.
  The default teammate no longer resumes its old session after one turn on another provider or account.
  The composer drops the context meter and the model and effort of the session from before the reset at once.
  In an organization's panel that sends to several teammates, `/reset` is refused with a note, and your text stays.
- **Working line of a woken reply:** a reply that a background task's end woke now reads "Working for" while it runs, and "Worked for" with a fixed time once it ends (#892).
  Before, the line read "Worked for" with a spinner and a growing time once the message it continues had ended.
- **Every member of a wide unit is joined to it:** when a unit's members wrap into more rows on the organization chart, each row now has its own line, and a rail on the left joins the rows to the unit (#939).
  Before, only the first row had lines, and the members below it looked detached.
- **Teammate models a provider doesn't offer:** creating or changing a teammate now refuses a model or effort its provider lists no such name for, and the refusal names the models it offers (#945).
  `teamrun_list_providers` lists each enabled provider's models with their efforts, so an agent can choose a name the provider takes.
  A reply that fails because an ACP agent such as GitHub Copilot quit now says what the agent last wrote, such as its refusal of an effort the model lacks, and a provider failure with no message says it gave no reason.
- **Organization chats follow a teammate's new name:** renaming a teammate renames its Organization chats to `Organization · <new name>`, and chats left with an earlier name take the current one when TeamRun updates (#964).
  A title you gave the chat yourself stays.

### Security

- **Permission cards show what runs:** a provider's command cut short on a permission card now ends with "…", and the card shows the whole command (#869).
  A Claude Code tool's card and a Codex MCP tool's card show the input's values, not only their names, each cut with a mark.
  Browser's `browser_type` and Terminal's `terminal_write` show their input's names alone, so no part of a typed password shows.
- **Hidden characters show on permission cards:** a provider's summary, a sub-agent's name and the chat title on a permission card show unseen and direction-changing characters as escapes, so they can't hide or reorder what a card says (#870).
- **Secrets a tool call carries are stored masked:** an approval's served call no longer keeps a value its permission request marks as a secret, so `teamrun_list_approvals` and the stored approval show `••••••••` in its place (#874).
  The text a Browser step types is stored masked from its first report on and shown only once its call's record says the field isn't a password, so a reply that ends first keeps it masked, and a `terminal_write` that Terminal refused because the terminal waited for a password, or that was sent while the terminal's last report said it waited for one, shows `••••••••` in place of its keys.
  The keys a `terminal_write` sends are masked until its result comes, and SQLite overwrites deleted and replaced content in TeamRun's database with zeros.
- **Messages from the command line:** a `teamrun send` without a teammate's sender token is marked as from the command line, not as yours (#990).
  Teammates are told no one checked who sent it, and before it starts a teammate in a mode that allows more than read-only, TeamRun asks you with the hand-off card.

## 0.0.21

### Added

- **Canvas tab:** a canvas a teammate makes opens in its own tab, with each artboard of its first page shown in place on a stage, each one sandboxed as a page is, and it reloads as the teammate changes it (#13).
- **API keys:** Settings, API keys keeps API keys by vendor in the system's secret store, shown only masked, and a Claude Code provider can sign in with one of its vendor's keys, handed only to its own processes through a key helper on request, never in their environment, so the commands, hooks and MCP servers Claude Code starts don't inherit it (#524).
  Providers shows the key a provider runs on, and its sign-in check says when the key can't be read.

### Changed

- **Explorer spacing:** in the Explorer, the first section header stands under New chat, Open folder and Open browser with the same space as one chat under another, so every row and header is evenly spaced (#35).
- **Very large replies:** a reply too large to send at once now arrives with its latest steps, so its answer shows as soon as its chat opens (#802).
  "Reading this reply's earlier steps…" stays above the answer until the earlier steps arrive, and the command line and the reply panels read them too.
- **Folders a teammate opens or moves a chat into:** a teammate opening a project or moving a chat to a project now asks you first, as attaching or adding a chat's folder does, and the card names the folder (#871).
  The card for a teammate's message to another chat names the folder that chat's replies run in.
- **Moving a teammate to another provider always asks:** `teamrun_update_teammate` asks at high risk when it moves a teammate to another provider, as `teamrun_delete_teammate` does, so the person sees the card even in a mode that asks for nothing (#909).
  Every other update, including one that names the teammate's own provider, still asks at medium risk.

### Fixed

- **Terminal steps named as their tabs:** an agent's `Run in` and `Sent keys to` steps name the terminal by its name, or its shell's name, as the terminal's tab does, where on Windows they could read the console's title, such as `Administrator: C:\Program Files\PowerShell\7\pwsh.exe` (#37).
- **Usage hand-offs need readable limits:** saving only a teammate's usage hand-offs is now refused when its own account's limits can't be read, as a change of its account, model or Sustain already was (#52).
  Before, the list was stored.
- **One ask no longer holds a chat's other replies:** while a teammate's reply waits for your answer, the replies of other teammates queued behind it in that chat start instead of waiting (#851).
  The waiting reply says "Later replies went ahead while this one waited for your answer.", and that teammate's own later replies still wait for it.
  In an organization, when a report's reply waits for you, its manager's Organization chat names the chat that waits.
- **A teammate update keeps its permission mode:** `teamrun_update_teammate` that names the teammate's own provider no longer puts its permission mode back to the provider's default (#872).
  A move to another provider still does, and its permission card now says so with "Permission mode: back to the default".
- **macOS folder prompts:** Grok, OpenCode, Muse, fx and the ACP catalog agents no longer start in the home folder, so macOS stops asking whether TeamRun may access Desktop, Documents or Downloads (#878).
  A model list, a sign-in check or a probe session now starts in an empty folder TeamRun keeps in its data folder, and a chat turn starts in the chat's folder.
  A model list's levels are read there too.
  A path a message links to outside the chat's folder, or through a symbolic link, is checked only when it's clicked, not when the message is shown.
- **A unit's Delete names the unit:** in the organization chart's editor, a unit's Delete button and its confirmation read "Delete DEVS", the unit's own name, where they read the unit type's name, such as "Delete Departments" (#904).
- **A lead's place shows its units without a leader:** `teamrun_organization_place` lists the units under a teammate, with each unit's type and leader, or none, and names the unit without a leader each direct report comes through, as the chart's Reports to does (#905).
  Before, a report in a unit without a leader looked like any other direct report, and the unit didn't show at all.
- **Removing a teammate from a chat:** a teammate can remove another, idle teammate from its own chat while its own reply runs (#916).
  Removing a teammate whose own reply runs or waits in the chat is still refused, and the refusal names that reply.

### Security

- **TeamRun's tools in Pi:** Pi's shell, the commands it runs and your own Pi MCP servers no longer find the token for TeamRun's tools in their environment (#873).
  So they can't call those tools past Pi's approval.
- **Antigravity's environment:** Antigravity no longer gets variables such as `DB_PASS`, `MYSQL_PWD`, `SESSION_COOKIE`, `API_JWT` or another provider's settings from your environment (#875).
  It now leaves out everything an added ACP agent does, as well as its own Google settings.
- **A teammate's list shows only its own organizations:** `teamrun_list_teammates` lists each teammate's unit and manager only in the organizations the calling teammate is placed in, as `teamrun_read_organization` already did, so a teammate outside an organization no longer learns its people and managers (#876).
  The command line's `list-teammates`, the person's, still lists every organization.

## 0.0.20

### Added

- **Chat on the command line:** the command line's `chat <chatId>` sends each line you type, as `send` does, and prints the reply's text as it streams; an empty line or the end of the input ends it, and Ctrl+C stops the working reply (#21).
- **Reset a teammate's session:** `/reset` in the composer, or Reset session in a member's menu or the default teammate's avatar menu, starts that teammate's session in the chat afresh, and the history marks it with a divider (#245).
  A teammate resets its own session, or asks you to reset another's, with the `teamrun_reset_session` tool.
- **Long outputs for teammates and the command line:** `teamrun_read_content` and `teamrun.readContent` read a string cut short in a message, such as a long command output, in parts from any offset, and `teamrun_read_cut` reads a list cut from a detail as `teamrun.readCut` does.
  `teamrun_list_messages`, `teamrun.listMessages` and `teamrun.readCut` name the command that reads each part they show cut short (#634).
- **Claude memory:** Settings › TeamRun › Teammates and providers chooses where Claude Code keeps a teammate's memory, which Claude Code otherwise keeps in each Claude provider's folder, so a teammate moved to another provider didn't find it (#736).
  Follow the teammate, the default, keeps each teammate's memory in its own folder in TeamRun's data folder whichever provider runs it; The usual folder keeps it in `~/.claude`, shared with your own Claude Code.
  The first time a teammate's memory for a project goes to a place, the memory the providers' folders and the other place hold for it is copied in, and nothing is moved or deleted.
- **Providers:** a Not installed provider's row offers Install, the same install as Add provider's, with its progress on the kind's heading, and then Sign in when the provider isn't signed in (#737).
- **Chat folders from a chat:** a teammate attaches a chat's main folder with `teamrun_attach_chat_folder`, and adds or removes its extra folders with `teamrun_add_chat_folder` and `teamrun_remove_chat_folder`, each after you allow it, so a lead can set up a new teammate's folders before its first message; with `teammate_id` they change a direct report's Organization chat, opening it when it doesn't exist yet.
  The card shows the folder the change attaches, with `..` worked out and links followed, and a folder that isn't a full path, doesn't exist or can't be read is refused with that reason before you're asked.
  A folder added by a link or a `..` path is removed by that same path.
  `teamrun_list_chats` names each chat's main and extra folders (#740, #757).
- **Messages sent to other chats:** a message a teammate sends to another chat, or hands to a report, now shows in its reply after the step that sent it, as a line such as *To Bob* *in Release* ›, with the chat's name opening that chat.
  Messages from other chats folds or opens it like a received message, and one you opened or folded keeps that state while its chat is open; the send step stays among the reply's steps (#776).

### Changed

- **Abilities per platform:** Settings › TeamRun › Abilities shows a provider's own answer for a platform under the shared one, naming the platform, as `macOS: Can't` for more than one Cursor or Muse provider, and Add provider offers a second one of them only where it works (#28).
- **Organization:** a chat placed under a teammate or a department shows under it in the Organizations tree, newest first, and no longer in Chats, its project or Pinned; it opens from its row there, and its menu has no Pin (#298).
- **Hidden characters on permission cards:** a permission card shows a tab, a bidirectional control such as U+202E and any other control or invisible formatting character in a detail's value escaped, as `\t` or `\u{202E}`, so a command or commit message reads as it runs (#388).
- **Reading a long output to its end:** each part of a long output is read from the value TeamRun took once, rather than from the whole stored message again, so a 100 MB output reads to its end in a few seconds (#635).
- **A teammate that asks for nothing runs its own terminal:** in a mode that asks for nothing, a teammate now runs commands and sends keys in a terminal it opened, inside its chat's folder, without asking you, as it already runs its provider's own shell (Terminal 0.0.20, #738).
  Any other High-risk request still asks, and so does one remembered for the chat, one that offers no Allow once and a High-risk one that lets you take over from the teammate, each with a "Why you're asked" line that says what the mode doesn't cover.
- **Unlimited hand-offs:** Settings › TeamRun › Teammate hand-offs offers Unlimited besides a number, so a lead and its reports can pass work and questions back and forth with no depth limit; Teammate turns still stops teammates that keep sending each other work, and 0 still means a teammate starts no one (#743).
- **Messages from other chats:** a message a teammate sends from another chat and a reply that brings back work sent to another chat now look alike, under one line naming the teammates, the chat they come from as a link, and a chevron.
  The new Messages from other chats setting, under Settings › TeamRun › Chat details, shows both folded to that line, the default, or open, and one you opened or folded keeps that state while its chat is open; the line no longer reads "Received a message from" (#744).
- **Failed steps stay folded:** a reply's failed step no longer opens by itself; it folds like any other step, with its Failed status on its line, since a step often fails without a problem, such as a search that finds nothing.
  The new Open failed steps setting, under Settings › TeamRun › Chat details and off by default, opens them as before, in the replies already shown too, and a step you opened or folded keeps that state (#746).
- **ui-components:** TeamRun ships ui-components 0.0.70, which Noldova Desktop 0.0.40 needs; long lists now say when they have settled, which TeamRun's tests wait on (#755).
- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.40: Teammate hand-offs' Unlimited is its new Unlimited setting, a terminal moved to another dock keeps its place across chats, a program that exited cleanly on Windows no longer keeps its record until TeamRun stops, and an Escape right after a band control's menu closes leaves the band (#772).
- **Git:** TeamRun ships Git 0.0.37 (#808):
  - with tens of thousands of changes, the Git pane shows its lists before git has counted their lines, Stage and Unstage move the rows at once, and opening a file's diff reads only that file;
  - on Windows, Git's status reads use Git for Windows' file cache, so a large status shows sooner, unless a repository's own configuration turns the cache off;
  - the Staged and Changes groups fold from their headers, whose buttons act on the whole group: Unstage all on Staged, and Discard all and Stage all on Changes, where Discard all asks first with the counts and keeps a checkpoint to undo;
  - a long stage shows how many of its files git has added once it has run for a second, with Cancel, which stops it between runs of 2,500 files and keeps what was staged;
  - a commit the changes moved under says so and keeps its message;
  - the branch card keeps its chevron full size beside a long branch name, gains an Open history button, and shows Pull, Push and Publish as icon buttons with their names as tooltips; the undo list's button is named Recent actions.

### Fixed

- **Composer keys in Settings:** Settings › TeamRun › Composer names each key in your platform's own form, Cmd+Enter and Option+Enter on macOS and Ctrl+Enter and Alt+Enter elsewhere, instead of naming both (#34).
- **Code block runs:** after a chat moves, or a folder is attached or detached, the next Run of a reply's code block runs in the chat's current folder, not in the terminal an earlier Run left in its old one (#41).
- **ACP agents:** a permission card an ACP agent cancels while it waits, such as at its own timeout, goes away, as a cancelled question or plan does (#53).
  A terminal request with a field of the wrong kind is answered as invalid parameters, not as unsupported (#54), and a terminal whose folder is a link inside the chat's folder to a folder outside it is refused (#55).
- **Claude at shutdown:** a Claude chat that was still starting when TeamRun shut down could go on to start Claude Code, which then ran with nothing to stop it; such a chat now ends with the shutdown and starts nothing (#56).
- **ACP terminals:** a command an ACP agent runs in TeamRun's terminal no longer copies all its kept output on every chunk it prints, so a noisy build no longer slows TeamRun; the output kept and its cut are as before (#58).
- **Pi:** a Pi kept running between a chat's turns no longer holds on to each earlier turn until it exits, so a long chat with Pi no longer grows TeamRun's memory turn by turn (#59).
- **Codex and Pi:** a Codex app-server or Pi that writes a message over 16 MiB is stopped with that reason, as an ACP agent is, so it no longer grows TeamRun's memory without end, and Pi no longer copies all it has buffered on every chunk (#60).
- **Docs version:** the documentation site deployed for a release shows that release's version in its header, not the version before it (#335).
- **Docks across chats:** a chat's terminal moved to another dock is still there after you switch to another chat and back, and a dock you collapsed stays collapsed; a terminal tab you close doesn't come back (Terminal 0.0.20, #739).
- **Organization:** a message a lead with a unit of its own sends to one of its reports is drawn from the lead's card down to that report, not from your card around the outside of the chart (#741).
- **Organization:** a unit with no leader only groups people: a message to all leaders and your direct reports reaches its members when it sits right under you, a message to it reaches the leaders of the units inside it too, and your card counts them among your direct reports, as their role line already said.
- **A report's later reply reaches its lead:** a lead that passed work to a report is woken, with the reply's last text, when a later reply of that report ends that its own background task or sub-agent started, so a ready pull request or a question no longer waits unseen in the report's chat; each such wake counts toward Teammate turns, and a reply the report sends to its lead still arrives once (#749).
- **Large chats open quickly:** a chat with hundreds of long replies no longer waits several seconds for its Plan tab, which held the chat's history and its other tabs until it ended (#756).
- **Very large replies:** a chat whose latest replies each hold hundreds of long steps shows its messages at once; such a reply says "Reading the rest of this reply…" until its rest arrives, or says the rest couldn't be read and offers Retry; TeamRun now reads that rest a page at a time without loading the whole reply again for each page (#764).
- **Images under a reply:** a reply shows only the images it wrote, not the older ones its commands list, such as screenshots earlier replies left in the chat's folder; when TeamRun couldn't compare the folder after the reply, it shows the images the reply names that changed after its turn began, and says under the reply that it leaves out the others (#783).
- **GitHub chips everywhere a message shows:** a GitHub pull request or issue link, an `owner/repo#N` and a bare `#N` of the chat's repository show as chips in a message received from another chat, in a sub-agent's result and in a thought in the reply panel's Activity view, as they do in a reply's own text; links and files in that Activity view now open too (#792).
- **Long replies keep every step:** a reply too large to send at once no longer drops steps when a later step's update reaches the window before the rest of the reply is read (#829).
  The window reads on after the last step it holds in a row, until the gap is read.

## 0.0.19

### Added

- **Azure DevOps:** TeamRun ships Git's Azure DevOps module, so Settings › Accounts and hosts offers Azure DevOps, with a sign-in by Microsoft account or by personal access token, and a repository on Azure DevOps shows its branch's pull request and checks, the pull request's page and your work items (#714).

### Changed

- **Diffs:** TeamRun ships code-editor 0.0.8: a diff marks a changed line by its number's color and a stripe at the gutter's start, in place of a + or − sign, and a fold reads "Show n unchanged lines" (#699).
- **Git:** TeamRun ships Git 0.0.35.
  Its diff document is easier to read, with its change actions in the gutter, and its views outline the control the keyboard is on.
  It shows every change, not only the first 10,000, and stage, unstage and discard take any number of them.
  A folder row in Changes offers Discard and Stage, and in Staged Unstage, on hover and keyboard focus, for every file under the folder, and Discard asks first.
  The repository picker stays in place while a diff of one of its repositories is in front, so the view no longer jumps when you click a file; its open list gives each repository its full path, and the closed picker adds a muted hint after the branch when two repositories share a name (noldova-com/git#369, noldova-com/git#400, noldova-com/git#399, noldova-com/git#393, noldova-com/git#392, noldova-com/git#387).
- **Checkpoints:** TeamRun ships Checkpoints 0.0.17: a checkpoint or rewind of a folder fails when nothing in the folder answers within 60 seconds, so a folder on a hung network drive no longer holds its checkpoints and restores (noldova-com/checkpoints#179).
- **Menus:** TeamRun ships ui-components 0.0.69: a menu row with a description keeps its value, shortcut, check mark and arrow on the label's line.
- **Browser:** TeamRun ships browser 0.0.9: your own click on a link to a site the workspace doesn't allow opens that site, as in any browser, and the site joins the workspace; a middle, Ctrl or Cmd click opens it in a tab behind the page; a teammate's clicks stay limited to the workspace's sites, and a teammate's navigation refused at a redirect fails at once, naming the refused site, instead of waiting until its deadline (#702).
- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.39: a program TeamRun starts, such as a teammate's command, no longer waits for the disk to record it, which on Linux was most of a short command's time (#705).
- **Chat folders:** a chat's header has one folder button, with the main folder's name and "+n" while it has extra folders, and one menu that lists the main folder and each extra folder with its glyph, name and full path, so two folders of one name tell apart; the main folder's Replace and Detach and each extra folder's remove button are there too (#703).
- **Working line at a reply's end:** with Show only a reply's last text off, a running reply's "Working for" line and live step sit at the reply's end, under its newest text or step and just above its time and Stop row, so new texts and steps appear above them; a finished reply's "Worked for" line stays there too.
  Replies that a background task's end woke, joined to the reply they continue, share one line at the end of the last of them.
  With the setting on, the line stays at the reply's top, as before (#707).

### Fixed

- **Cut lists and fields read back:** a step's long list or many fields cut to fit the page now load back whole in the window when its card opens, as long outputs do (#658).
- **Git pane:** with no repository picked, a chat's Git pane opens on the repository its replies changed most recently, not on the first repository found in its folder, which can be a clone in a subfolder that the chat never changed; a repository you picked still wins, and a chat whose replies changed nothing opens as before (#700).

## 0.0.18

### Added

- **Projects list:** a chat whose attached folder is missing or doesn't answer shows its title muted and a crossed-out folder after it, with the folder in its tooltip, as a project whose folder is gone does, so you see it before you send (#38).

### Changed

- **Git pane:** a chat's Git pane looks at every repository the chat works in, with a picker: the chat's folder, its extra folders, and each folder whose files its replies changed, with the repositories inside such a folder; the repository you chose stays for each chat, after a restart too (#537).
- **Checkpoints:** TeamRun ships Checkpoints 0.0.16, with Git 0.0.32, which takes the same checkpoints protocol: a checkpoint after many changes in a large folder reads only what changed since the one before, and no file again once it settles, so saving a checkpoint takes less time (#664).
- **Plans view:** each plan folds to its header, with who wrote it, when, how many steps are done and Copy, from the header or by Enter or Space.
  A finished plan starts folded, and a running plan folds when it finishes, unless you opened it.
  While you read further up, a plan that finishes stays open until you're back at the end, so nothing moves under you.
  A plan you open or fold stays that way while the chat is open (#669).
- **How a reply folds:** a reply keeps every text it writes in its place, in the order written, and folds only its steps: each run of steps between two texts, or before the first or after the last, folds into a line of its own that names what the run did and opens to show just that run.
  Before, a finished reply folded every text written before its last step under "Worked for", so an answer written early in a reply was hidden.
  The "Worked for" line stays as the reply's status, with its time, spinner and live step, and no longer opens anything; a reply's wakes fold their runs in their own places too, and Copy copies the whole reply, in both modes.
  The new Show only a reply's last text setting, under Settings › TeamRun › Chat details and off by default, brings back the fold from before: a finished reply shows only its last text, and the rest folds under "Worked for".
  With it on, a working reply's newest text shows in its live step line, which each new text or step takes in turn, so the page doesn't jump as texts and steps alternate, and its answer shows once it ends (#661).
- **Leads hear back from their reports:** a teammate that hands work to one of its direct reports with `teamrun_message_report` is always woken with a new turn and the replies' last text once they, and their hand-offs in that chat, end; the tool no longer takes `wake_when_done`, and `teamrun_send_message` still wakes only when asked (#678).

### Fixed

- **Extra folders:** the folder button in a chat's header keeps showing a missing extra folder while the chat's record changes, such as when its title arrives, rather than losing the warning for a moment (#623).
- **Woken replies:** a reply a background task woke joins the reply it continues from its first frame, even while its own task still runs, so the page no longer jumps when that task ends; the group's header counts the running tasks of all its replies (#682).
- **Chat titles:** a chat's automatic title is in its first message's language, with no label such as "Titre de chat :", or the first characters stay (#624).
- **Folder too large to checkpoint:** the note that no checkpoint was taken names its reason in plain words and shows once per chat until the reason changes; a folder too large to checkpoint shows it as a card you can dismiss, with a link to turn on Follow .gitignore files while that setting is off (#512).
- **Deleting:** deleting a chat, messages, a project or an organization, or rewinding a chat, now removes their content from TeamRun's database, its change log and its search index, and gives the space back to the disk in the background, so the delete doesn't wait on it; before, deleted content stayed in the file and the file never shrank (#494).
  A rewind also removes every handover summary that covers a message it removes, and a later handover to that point summarizes the chat again (#507).
- **Listing a long chat:** listing a chat's messages through `teamrun.messageList` no longer fails on a chat too large for one frame: the list keeps messages from the oldest up to 1 MiB, at least one, and the caller reads on after the last one it got (#632).
- **Very large replies, approvals and waiting messages:** a reply of thousands of small steps, a write of a very large file waiting for approval, many open replies at once, reply panels of many such replies, and many or long messages waiting to be sent no longer stop a chat, a panel or the whole window from loading: a reply too large even with its long values cut is sent in parts that the window reads before it shows it, an approval shows the first 4 KB of each long value, and a waiting message cut to fit can be sent or removed but not edited (#639).
- **Steps with very many short fields:** a step, approval or waiting message whose details hold very many short fields and no long list, such as 100,000 keys, no longer goes past the page that keeps a chat loading: its fields are cut from the end, as long lists already are (#652).
- **Many large images:** a chat whose shown rows load more than 64 MiB of long texts and images, such as about 25 large screenshots, no longer loads them again and again without end; each loads once and stays while its row shows (#637).
- **Long texts and diffs:** a long reply text or error still loading, or failing to load, says how much of it shows, and a long plan says it shows only its first part, with Retry when it failed; a sub-agent's card loads its long result rather than showing it cut; Copy on a long text loads the rest and copies it whole, or copies nothing and says so when it can't; a long diff of a reply's files loads in full by itself; `teamrun.listMessages` says when a text is cut and how to read the rest; and a value that grew while it was loading loads again (#638).
- **Attachments:** at start-up, TeamRun no longer empties the folder of prepared attachments when it is reached through a link to a network share or a device, or one it can't read, as its other clean-ups of attachments already do (#64).
- **Attachments:** when the attachments folder in TeamRun's data folder is itself a link to a network share or a device, or one it can't read, TeamRun no longer removes or lists the files in it while cleaning up, and refuses to write a file into it, as it already did for the folders inside it; when such a link refuses a file you send or a draft's file, the composer or the notice says so and how to fix it, instead of saying that the file could not be read (#660).
- **Moving a chat with an attached folder:** deleting the chat while it moves into a project is now refused, as for any other chat, instead of removing its folder while the move copies it (#63).
- **Switching chats:** a chat counts as selected as soon as you select it, so the top bar's Browser button and the other commands for the shown chat act on it while its messages still load, not on the chat selected before (#684).

## 0.0.17

### Added

- **Large pastes:** a paste over 256 KB is attached to the message as a text file, `pasted.txt`, instead of filling the composer (#631).

### Fixed

- **Long chats:** every chat opens however large; a reply or event over the size Noldova Desktop carries shows a preview of each very long value, loads the rest in ranges, shows a long tool output up to 4 MB with a line saying how much of it is shown, and an event too large to send reloads the chat instead of vanishing (#631).

## 0.0.16

### Added

- **Compaction status:** while a teammate's provider compacts its context, automatically, through `/compact` or while idle, its reply says "Compacting context…" with its time, where it says "Thinking…", until the compaction ends, fails or is stopped; then the "compacted its context" step shows as before (#534).
- **Plans view:** Clear finished plans, in a header over the plans, clears the chat's approved plans and those whose reply ended, as Clear finished tasks does in the Background tasks view; a plan that waits for approval or still runs stays, the chat keeps every plan, the clear lasts across a restart, and a reply that writes a newer plan shows again (#535).
- **Extra folders:** a chat can have extra folders beside its main folder, such as a clone next to it, added from Add an extra folder… in the chat's menu or from the folder button in the chat's header, which counts them, names them in its tooltip, turns to the warning color while one is missing and removes one; teammates read and edit there as in the main folder, which stays the folder they start in, and the menu names each of the chat's providers that doesn't take extra folders, with the reason (#536).
- **Scratch folders:** each chat has a scratch folder in TeamRun's data folder, outside your folders, for the scripts, notes, probes and outputs a teammate makes for itself, so they stay out of your project (#573).
- **Chat details settings:** a new Chat details group in Settings has three switches: Live step, on by default, for a working reply's latest step; Why a reply started, off, for notes such as "Started when the background task … ended."; and Token counts, off, for the counts in a reply's footer, which its Stats panel lists either way (#521).
- **Teammates and organizations:** teammates can create, rename, move and delete organizations and their departments, place teammates in them and set whom they report to, each change asking you first and only in an organization the teammate belongs to; they can read such an organization whole, and read every teammate setting they can change, the context window included (#576).
- **Left menu order:** drag organizations, departments and teammates to a new place in the left menu, or move them with Move row up and Move row down (#572).
- **Organization view:** a Chat toggle in the header shows or hides the chat; with it hidden, the chart takes the whole width at the same zoom and place, and showing it again brings back the same recipient, draft and scroll position (#541).
- **Colored output:** a command step's card shows its command as its input and only the command's result as its output; a command that prints one file, such as `cat`, `head`, `tail`, `sed -n`, `type` or `Get-Content`, and a provider's file read show the output in the file's language's colors, with the line numbers of Claude's Read kept plain (#522).

### Changed

- **Default layout:** a fresh install and Reset the layout put Git on the left, as a tab beside Explorer, which stays first and shows, and start the bottom dock, with Activity and Changes, collapsed to their icons; the right dock keeps Background tasks and Pages above Plans and Sub-agents, and a layout you changed stays as you left it (#606).
- **Pages view:** page rows sit flat on the view as other lists' rows do, with the hover fill only while hovered or focused from the keyboard and the selected fill on the open page; a row's More button sits on its title's line, and the Pages tab no longer counts the chat's pages.
- **Plans view:** each plan card's copy button stays shown, in the muted text color and in the text color while hovered or focused from the keyboard, so the step counts of cards side by side line up; the teammate's avatar is 1.25rem, the copy icon's size (#516).
- **Quit and update with checkpoints:** TeamRun ships Checkpoints 0.0.15, whose checkpoints protocol Git takes too, so the app holds one copy of it; the question before quitting or updating also lists a checkpoint being saved, restored or deleted, and a store's housekeeping, such as "Saving a checkpoint of <folder>."; Stop cancels it as a cancel would, leaving no checkpoint from a stopped save.
- **Quit and update:** Noldova Desktop now asks before quitting or updating while work runs apart from a reply, naming each by its teammate: a background task, a sub-agent, or a wake still waiting for a command, a sub-agent, another chat's replies or its chat's folder; Stop ends the tasks and sub-agents, and Wait waits for them (#546).
- **Git:** TeamRun ships Git 0.0.31 with code-editor 0.0.6 (#530, #497, #592, #601, #627, #618):
  - the Git pane's changed files, a pull request's Files tab and a commit's files start as a tree; Folders and List stay in each layout menu;
  - clicking a changed file's name opens its diff as a document in the center, where you edit the working tree and stage, unstage or revert each change from the bar at its start; the row's expand button still shows the diff inline;
  - a branch's pull request checks are read again while they run, and the question before quitting or updating lists a Git write still running, such as "Git: Rebasing in site";
  - the conflict views' scrollbars meet their boxes' borders.
- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.38 (#552, #625):
  - on Windows, TeamRun started with "Run as administrator" opens its own window beside yours and keeps its own data, which starts with a copy of your settings;
  - on Windows, the tray hint and the refused stop key's notice leave the notification center when TeamRun quits;
  - on Windows, what a stopped program started gets the rest of the grace to exit before it is ended by force;
  - an Escape right after another one closed a menu gives the focus back to the field that opened it.
- **Terminal:** TeamRun ships terminal 0.0.19 (#583, #587, #610, #596):
  - fish is integrated, with its prompts, command marks, Tab list and folder changes, and on macOS and Linux the shell menu offers the shells the terminal integrates, bash, zsh, fish and pwsh;
  - a command running in a terminal is asked about before quitting or updating, rather than ended unasked.
- **Replies:** a teammate's reply names only the teammate and the reply's state in its header; the provider it ran on moves into the tooltip of the teammate's name and avatar, before the model and effort, such as "Codex · gpt-5 · high" (#543).
- **Woken replies:** a reply that a teammate's background task or sub-agent wakes shows as part of the teammate's message it continues, with no avatar or name again and a tighter gap above it (#518).
- **Working replies:** a reply's narration between its steps folds into its Working block while the reply runs, not only once it ends (#527).
- **Background tasks view:** each task is one compact row, with its state's glyph at its start, the command across the row and its time, short and muted, at its end, so a long command shows more of itself (#526).
- **Markdown:** the wake line, the Activity panel and question cards render Markdown as a reply does, with a chat's id as a link to the chat (#566).
- **Waiting messages:** why a message waits or failed shows in its chip's tooltip rather than on a line under it, and the list lines up with the reply's text (#574).
- **Edited files:** a reply's files card leaves out the files its commands only send their output to, such as `probes/timing.log` in `npm test > probes/timing.log`; the Changes panel still lists them (#529).
- **Plans view:** once a teammate plans again after a reply stopped with its plan unfinished, the view shows only the newer plan; the stopped one stays in the chat (#568).

### Fixed

- **Context window with Claude:** a teammate's chosen window now applies even when your Claude Code settings set `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, which before held every TeamRun chat with Claude to that size, and a reply that still gets less than was chosen ends with a note naming what caps it (#565).
- **Quit and start:** TeamRun now needs Noldova Desktop 0.0.36, which ends TeamRun's runtime and its child processes at quit even when a reply or a command hangs, and ends a hung runtime at the next start instead of failing with "A runtime held the data directory but was not reachable within 60 s"; on Windows, a runtime started from Git Bash finds `SystemRoot` again, so it finds Windows PowerShell and no longer logs "SystemRoot is not set" on every program start (#533).
- **Background tasks with Claude:** a task that ends just as its teammate's reply finishes, after the reply's last step, now wakes the teammate with its result, and tasks that end together wake it once with all their results; before, no reply started for it (#523).
- **Organization chats:** a new chat opened for a teammate from the Organization view has that teammate answer, rather than the default provider (#569).
- **Narrow Organization view:** the chat's composer stays whole inside the view; when the view is too short, the chat's recipients and history give up height first, then the chart (#563).
- **Composer bar:** the bar makes room for Stop as soon as a reply starts, and a folded label stays inside its picker rather than widening the chat (#555).
- **Long chats:** the newest reply keeps its place, and its plan's Approve plan, when the rows above it in a long chat load out of order (#440).

## 0.0.15

### Changed

- **Replies a background task started:** the note at their top names the task by its short description, such as "Started when the background task Run the probes ended.", stays on one line, and shows the whole command in a tooltip (#513).
- **Edited files:** a reply's list of the files it changed folds under its summary line, such as "Edited 11 files", closed until you open it with the chevron; the Changes panel still lists them open (#511).
- **Provider updates:** Claude Code, Codex, GitHub Copilot, OpenCode or Pi installed with npm shows a newer version from the npm registry with Update to it, OpenCode's within its major version 1, which runs npm's global install in the same place; any other provider's heading says how the copy you have is updated, with Homebrew, winget, npm or its own update command, or that it updates on its own only where it really does, and refreshing Your providers checks for newer versions too (#508).
- **Antigravity:** TeamRun installs and updates Antigravity's latest server, 1.3.0 or newer, taking its version and checksum from the ACP registry and the build only from Google's own release folder; when the registry can't be reached, the installed server keeps working and its heading says the check failed (#509).
- **Documentation site:** its header and footer marks, its favicon and touch icon come from `@noldova/brand`, as the app's icons do, in both themes, and its share image is drawn with them (#506).
- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.33, whose build takes TeamRun's icons straight from `@noldova/brand` 0.0.3 (#502):
  - on macOS, a start after a crash or a force quit no longer waits on macOS's alert asking to reopen the windows;
  - Escape on a control of a view's toolbar band gives the focus back in one press, even while its tooltip shows;
  - closing a tab puts the focus in the page of the tab that becomes active, where it last was.
- **Checkpoints and Git:** TeamRun ships checkpoints 0.0.14 and Git 0.0.25, which takes any checkpoints and terminal release in its range (#539):
  - a reply's capture of an unchanged folder walks only what changed since the last one, so in a large folder it takes a fraction of the time;
  - a file over 10 MiB that no reply touched no longer shows as "Changed while this reply ran, but not by its tools" under every reply;
  - checkpoints now follow the folder's `.gitignore` files by default, so ignored build output such as `node_modules` stays out of checkpoints and out of the 1 GiB limit; anyone who had Follow .gitignore files off and wants it off should turn it off again.
- **Terminal and Git:** TeamRun ships terminal 0.0.16 and Git 0.0.24 (#488):
  - Ctrl+V pastes in every shell on Windows, Git Bash and Command Prompt included, as in Windows Terminal;
  - Esc in a terminal restores its maximized dock while no full-screen program runs;
  - the first terminal on Windows starts sooner, and the Choose a shell button shows once the shells arrive;
  - the completion list lists again after Backspace shortens the word, and Enter goes to the shell while none of its choices fits.

### Fixed

- **Claude chats that compact:** a reply whose start compacts the chat's context no longer opens an empty second reply that stays Running and holds the next message; a reply that Claude Code leaves unanswered ends with a note saying so, and Stop ends it at once while Claude Code is idle (#531).

## 0.0.14

### Changed

- **Icons:** TeamRun's program, window, dock, About and tray icons come from the common Noldova brand, `@noldova/brand` 0.0.2 (#487).
  On Windows and Linux the tray shows the whole icon on its tile, with a white dot for unread replies and a white ring while a teammate runs, and on macOS the menu bar shows the icon's glyph as a template image, with a dot and a ring.
- **Modules:** TeamRun ships Noldova Desktop 0.0.32, terminal 0.0.14, Git 0.0.23, checkpoints 0.0.12 and the UI kit 0.0.57 (#457, #468, #470, #476, #482, #484):
  - Ctrl+Shift+' (Cmd+Shift+' on macOS) maximizes or restores the dock, from the View menu too, and Esc restores a maximized dock;
  - a dock that has never held a tab starts collapsed to its strip, and collapsing a dock that holds the focus gives the focus back to where it was before, never to the strip;
  - Ctrl+F6 and Ctrl+Shift+F6 bring the focus back to the element of a region that last had it, such as a list row, rather than the region's first element;
  - a list's selected row dims while the focus is outside the list, so two lists side by side show which one has it;
  - on macOS, TeamRun no longer quits for good when it relaunches from its install folder, and a busy Mac no longer waits 9 to 33 seconds before the window's parts start;
  - the terminal's new setting Restore terminals at start, on by default, keeps the last run's terminals out of the window when off, and a focused terminal leaves the window's own keys, such as search, commands, tabs and docks, to the window;
  - comparing a checkpoint with the folder keeps Git's fsmonitor daemon when it answers that anything may have changed, rather than starting a new one at each capture;
  - a WSL terminal suggests commands, folders, files and git branches from the distribution's own file system, gets the shell integration under bash or zsh, and comes back in the folder it started in;
  - a running Git undo can be cancelled from the Git view's banner until it starts to change the repository, and the Repository panel says which write is still running when a switch or rename is asked for during it.

- **Terminal and Git:** TeamRun ships terminal 0.0.12 and Git 0.0.20, which need Noldova Desktop 0.0.30 (#446):
  - a terminal pane no longer freezes its window while a command floods it with output, and a Windows pane that grows keeps the prompt on the cursor's row;
  - Tab lists a tool's own commands first after `npm`, `git`, `dotnet` and `docker`, script files first after `node`, and the nearest `node_modules/.bin` programs first after `npx`;
  - the pane's scrollbar scrolls under Windows' classic scrollbar;
  - Git refuses the undo of a stash apply or pop once a path it changed has changed since, and an undo whose checkpoint is gone, and each refusal names a next step;
  - Edit > Undo reports Git's refusal or failure of an undo as the Git view's Undo does, and a Git write asked for while another runs says which one is still running.

- **Git:** TeamRun ships Git 0.0.19 and checkpoints 0.0.11 (#449): comparing a checkpoint with the folder walks only the paths that changed since the newest whole capture, through Git's fsmonitor daemon, and comparing a checkpoint of given paths, such as a discard's, reads only those paths, so both take a fraction of the time in a large folder.

## 0.0.13

### Changed

- **Modules:** TeamRun ships Noldova Desktop 0.0.29, terminal 0.0.11, Git 0.0.18, checkpoints 0.0.10, the browser 0.0.8, computer use 0.0.3, the code editor 0.0.3 and the UI kit 0.0.54, on Angular 22.3.2 (#435):
  - each dock's tab row has a Maximize button, which hides the documents area and folds the other docks to their strips, and the layout is kept across reloads;
  - a tab shown again gets back the element last focused in it, and presses made as a tab reappears reach its page, and a click into a view as its tab shows again leaves the keyboard's focus in that view;
  - the window's page loads from Noldova Desktop's own scheme rather than from `file://`, so no other local page shares its origin;
  - a long scroll toward the start of a reply history keeps going where it was headed while the rows it brings in grow, and a reply growing at the end no longer reports a "ResizeObserver loop" error;
  - a moved tab no longer leaves a second tab of the same module blank, and a page whose view lost its renderer or failed its first load is closed rather than left hanging;
  - a click on a commit in Git's History opens a Commit document, and discards and restores of given paths run much faster on large checkpoints, and comparing two checkpoints or capturing a few paths in a large folder takes a fraction of the time it did;
  - a page's tab in the browser shows the site's favicon;
  - computer use on Windows no longer reads its own pointer input or long typing as the person's, and on macOS a drag always releases its button and modifiers;
  - the code editor's caret blinks, stays solid after a selection change and respects reduced motion, and a 1,000,000-line file opens without a pause;
  - terminal text lines up with its tab's label, and a tab dragged over a terminal drops where its guides show;
  - the default theme's terminal colours are new, in both modes and in the dark terminal set, with nearly every colour's text at 4.5:1 on the terminal's background;
  - a view's or document's own toolbar band sits on its tab page's background, the panel colour in a covering tab and the window colour in a docked one, rather than a darker strip across the top of a covering tab;
  - Ctrl+F6 and Ctrl+Shift+F6 (Cmd on macOS) move through the window's regions from anywhere, as F6 and Shift+F6 do outside a view that takes F6 itself, and Settings' keyboard shortcuts list shows every key a command holds;
  - a feed that follows its end, such as a reply history, rests with its last row's bottom less than a pixel from the view's bottom rather than cut by up to a pixel;
  - Git's actions report what they refused or what failed as notifications that stay until dismissed, and a push refused because the branch is behind offers Fetch and Force push;
  - a menu item whose command no module provides is left out of the menus, toolbars and tab rows rather than shown as a disabled row, and on a Mac installed from the `.pkg`, Restart to update asks for no password;
  - on Linux and macOS, stopping a program whose processes have all exited but were never reaped ends it at once rather than at its time limit, and a terminal whose program is left that way reads as running none;
  - in a dialog, Left and Right move between its actions, and in a diff, Up, Down, Home and End move between the files' headers, and a binary file's row no longer shows "+0 −0";
  - a smooth scroll toward a reply history's start moves its full distance, where a 100-pixel wheel step could move it 20 pixels, and a code block's highlighting no longer falls back to plain text after another block's pattern failed;
  - the browser rates an agent's click by what it lands on and does, such as a label's control or a form's submit, no longer shows a field's value in a confirmation card or a tool's result, and checks a typed address against Settings' local origins again;
  - computer use lets each session use only the apps it was granted itself, and on Windows reaches an app under a path with a letter such as "İ";
  - a focused code view draws no outline but under forced colours, and the code editor's search counts its matches in a 1,000,000-line file in under a second;
  - a commit author on a GitHub Enterprise server gets their picture from that server, and falls back to Gravatar only while Settings › Git › Show Gravatar pictures is on;
  - in a narrow Changes panel, a hunk's header ends in an ellipsis before its Stage or Unstage action rather than running under it, shows its whole text in a tooltip while it's cut, and stays in view while the code scrolls sideways;
  - Settings › About has a Licenses heading whose Show license files link opens the license files the app ships, and documents asked for while the saved layout loads open in the order they were asked for, so the last one ends in front (#377).
- **Layout:** TeamRun takes only Git's own view and History from the Git module, so Workspaces, Repository, the Commit view, the Dashboard, Across repositories, Clone and Initialize are gone from the layout, the menus, Search and the shortcuts; a fresh install and Reset the layout show Explorer alone on the left and Background tasks, Pages and Git on the right, and a layout saved with the removed tabs opens without them (#416).
- **Git:** TeamRun ships Git 0.0.15 and checkpoints 0.0.8 (#424):
  - a discard, or a stash apply or pop, waits at most 2 minutes for its checkpoint, and changes nothing past that, saying to try again;
  - undoing a discard, or a stash apply or pop, waits at most 2 minutes for its preview and 2 for its restore, rather than holding the Git view busy for good, and while a restore past that still puts files back, Git refuses every write to that repository, saying so;
  - an undo of a discard checks only the paths it puts back, so a branch or another file that changed since no longer refuses it, and the Git view says why an undo was refused;
  - a checkpoint of given paths, such as a discard's, reads only those paths, however large the rest of the folder is;
  - after a restore that recovered its folder, a later checkpoint keeps its empty folders, so they no longer show as deleted;
  - checkpoints bounds every wait on its own Git processes.

### Fixed

- **Chats:** a reply that waits for its plan's approval keeps offering Approve plan after you scroll up a long chat and back, instead of losing it when the rows above arrived out of order, which left the teammate waiting without asking you (#440).
- **Sustain:** a teammate that moved to a fallback account stays there while that account has usage left, instead of moving on, with a note that it had reached its usage limit, when another entry resets sooner or comes back ahead of it; a move off an account that is turned off or signed out says so, instead of that it reached its usage limit (#51).
- **Rewind:** when a rewind restored the files but then failed before removing its messages, for example while reading the chat's history, it says the files came back and the messages were kept, as it already did when removing them failed (#418).
- **Checkpoints:** a checkpoint, a reply's comparison, a rewind's restore and its preview each wait at most 2 minutes for the checkpoints module, and a moved or deleted chat's checkpoints 10 seconds, instead of holding the reply, the rewind or the move for good: a reply then goes on without its checkpoint or with partial changes, a rewind restores nothing and says why, and while a restore it stopped waiting for still runs the folder takes no replies or moves, and a chat's folder is kept and tried again at the next start (#418).
- **Rewind:** a reply a teammate started itself when a background task ended now takes a checkpoint and lists the files it changed, so a rewind past it can put the folder back, instead of having none (#418).
- **Rewind:** when Restore files would put back the whole folder, because a removed reply took no checkpoint or may not have listed every file it changed, the Rewind dialog says so under the box, and why, before the rewind runs, instead of undoing your own edits since then without a word (#426).
- **Changes:** a reply before which no checkpoint of the chat's folder could be taken says so, and that a rewind to it can't restore its files while one to an earlier reply restores the whole folder, instead of showing nothing (#418).
- **Welcome:** the chat Start chatting opens after Your first teammate now answers with that teammate, under its own name and avatar, instead of the default teammate on the same provider (#321).
- **Terminal:** a code block's Run starts its terminal at the size of the pane that shows it, so the command's lines wrap at the pane's width rather than at 80 columns, overwriting their own start: TeamRun ships terminal 0.0.9, and Git 0.0.11, which builds on it (#319).
- **Chats:** to leave the files Git ignores out of a reply's changes, TeamRun asks Git about the changed files only, instead of listing every ignored file in the chat's folder after each reply (#418).
- **Chats:** when Git can't be asked which files it ignores in a repository's folder, a reply's changes say that ignored files may be listed among them, instead of listing them without a word (#418).
- **Rewind:** when a rewind's restore of the files is refused, for example because the chat's folder changed since that reply, the chat says its files stayed as they are, instead of rewinding without a word about them (#418).
- **Chats:** a reply that starts thinking while the window reads the chats keeps its Thinking mark for the rest of its run (#65).
- **Chats:** a chat or teammate name with a tab, a line break or a bidirectional control character, such as a right-to-left mark, no longer gets its permission requests refused (#388, #395).
- **Chats:** in an unrestricted mode, a permission request that offers no Allow once, such as the browser's Allow this site for the workspace, waits for you, instead of the site being denied without a card (#80).
- **Chats:** moving a chat into a project or deleting it counts its files again after you answer, so a file written while the question showed is no longer copied or deleted without being counted (#86).
- **Chats:** a link into a chat's folder that a tool wrote from the folder's real path, such as one reached through a linked data folder or named in another case, is read as inside the folder when the chat moves (#83).
- **Sustain:** a move to a fallback account chooses its account once, so a change while the session carried over, such as another teammate's limit or an account turned off, no longer runs the turn on a third account (#45).
- **Sustain:** a note that a turn moved to another account no longer stays when the turn doesn't move (#50).
- **Teammates:** a teammate that reads the replies to a message it sent reads the latest one, so a reply continued after a usage limit, or handed to another teammate, is read from where it went on (#81).
- **Claude:** a kept Claude chat whose turn fails before it runs is released, instead of holding its process open until TeamRun quits and starting a second one for the next turn (#49).
- **Claude:** Sign out also retires the chats whose replies were running, so the next turn no longer reuses one under the old sign-in (#70).
- **Codex:** after Edit… points a Codex provider at another folder, checks, turns, Sign in and Sign out use that folder's account (#68).
- **Codex:** a turn that ends without Codex saying it completed still shows its last streamed text (#57).
- **Codex:** a Codex sign-in cancelled while its server starts no longer leaves that server running until TeamRun quits (#72).
- **Agents:** an ACP sign-in cancelled while its agent starts ends, and the agent stops, instead of the provider staying in progress (#67).
- **Agents:** Sign out of Grok, Cursor or fx stops their agents and holds new turns until it ends, so no turn runs under the account being signed out (#69, #348).
- **Agents:** when TeamRun drops an ACP agent for a malformed message, its background tasks and wake end at once, instead of staying Running until the silence limit (#74).
- **Agents:** adding an ACP agent while the same one is still being added, or adding again one whose stored row didn't open, says it is already added, instead of failing with a database error (#82, #354).
- **Canvas:** an artboard added or revised from a file counts the size the file decodes to against the canvas's 50 MB, so a file of invalid text can no longer carry a canvas past it (#87).
- **Pages:** a page opened while Pages closes is refused, instead of being given its origins after the close (#88).

## 0.0.12

### Changed

- **Git:** TeamRun ships Git 0.0.10 and the terminal 0.0.8 it needs: Git's Workspaces and Repository views sit on the left after Explorer, which a fresh install still opens first, and the Commit view sits after Git on the right; GitHub's sign-in moves from Settings → GitHub to the GitHub card on Settings → Accounts and hosts, which opens it in a dialog; and a file's Stage and Discard buttons in the Git view show as you point at its row (#302).
- **Git:** with Git 0.0.10, the Git view's actions are commands that Search and Show all commands find and that take a key in Settings › Keyboard shortcuts: Fetch, Pull, Push (Mod+P), Stash (Mod+Shift+S), Stage all, Commit and New branch (Mod+Shift+N), each on while a Git view is open and its button is; and Recent actions lists the journal's actions the first time it opens, rather than "No actions yet" (#302).
- **Tabs:** TeamRun runs on Noldova Desktop 0.0.19: a group's row of tabs that doesn't fit scrolls sideways instead of hiding the tabs past its end, and keeps the shown tab whole in view (#302).

### Fixed

- **Desktop:** TeamRun runs on Noldova Desktop 0.0.20: once TeamRun is quitting, exiting or recovering from a crash, no window opens before it exits, not from the tray, a second start or the macOS Dock; and F10 and a lone Alt leave alone a key a field handled or one typed while composing (#304).
- **Providers:** on a first run, Add provider and Found on this computer now come right after Your providers, before the tool update note, so the welcome's window shows both without scrolling (#320).
- **Welcome:** the Providers tab takes the name of the step it shows, Your first teammate, while that step shows, and Activity, Changes, Plans, Sub-agents and Background tasks say No chat open while no chat is shown, rather than speak of a chat that doesn't exist yet (#322).
- **Providers:** Muse Code's install reads as it runs: What each provider can do and the Providers page say the provider's **Install** runs Muse Code's install command in TeamRun's terminal, not yet checked with Muse Code, and no longer that TeamRun doesn't run it (#289).

## 0.0.11

### Fixed

- **Organization:** updating from a version before organizations, 0.0.8 or earlier, no longer makes My organization with every teammate placed under you: an organization is made only for departments you already had, and every other teammate joins none, as on a new install, which now starts with no organization (#277).

## 0.0.10

### Fixed

- **Claude Code:** quitting while TeamRun reads Claude Code's models, account or plan usage stops those Claude Code processes and every Claude chat at once, waiting at most the interrupt timeout for each to answer its stop before ending it, rather than waiting for good, one after another (#222).
- **Claude Code:** a background task that ends while a chat's query stops for other settings starts no wake turn on that query (#216).
- **Claude Code:** a turn with other settings, such as another model, starts its new query only once the open one has stopped, waiting for its tasks' stops up to the interrupt timeout, so two Claude Code processes never hold the chat's session at once; a Claude Code process that doesn't answer the stop is closed once the interrupt timeout passes, and quitting stops every Claude chat at once rather than one after another (#44, #71).
- **ACP agents:** when the next turn of a chat can't take the agent session it kept, because the turn's tools can't be served, the session's tools access ends and its agent process is stopped, rather than both staying until TeamRun restarts (#73).
- **Organization:** a teammate is told who reports to it: its Organization line names everyone whose manager it is: a department one of them leads, with its leader, a department with no leader with its teammates who report to it, and each other teammate by name, or says no one reports to it; and `teamrun_list_teammates` gives each teammate's department and manager in each organization (#206).
- **Providers:** Muse Code's sign-in reads the same everywhere: What each provider can do and the Providers page say the provider's **Sign in** runs `muse login` in a terminal, as its sign-in notice does, and no longer that TeamRun doesn't run it (#199).
- **Providers:** Cancel in the add panel during a type's install no longer adds the provider once the install ends; pressing Add or Try again twice installs and adds the type once; and an install that ends without finishing shows its reason in the panel (#76).

### Changed

- **Default layout:** a fresh install and Reset the layout show Pages second in the right dock, after Background tasks, so it shows at the default window size of 1280×800; Git, now third, waits behind Show all tabs there (#111).

## 0.0.9

### New

- **Organization:** the Organization view is the Tree alone: the Board, Focus, the View switch and the list of Organization chats beside the chat are gone, and a layout kept with them opens the Tree.
  While editing, a unit's Edit button or a click on its card opens the unit editor beside the canvas, which renames the unit, chooses its type, its leader and whom it reports to, and deletes it; Add teammate opens a dialog that chooses a teammate from the team, or makes a new one, and places it there.
  A unit's name opens its group message, and the To choice is always offered; a message's line takes the colour of the unit it goes to, or else of the one it comes from, so a reply from a unit's member back to you takes that unit's colour; a working teammate's status dot fades rather than glows; teammates take their avatar colours in the order they were made, never the Default teammate's; and the Explorer marks the organization in view, whose name now folds or opens it as it opens the view (#191).
- **Organization:** while editing, every teammate's card takes it out of the organization once you confirm, saying whom the teammates and units under it will report to; the teammate keeps its chats and can be added back, and a unit member's card still moves it out of its unit, now named Move out of unit (#154).
- **Organization:** a message to several teammates says how many it goes to before it is sent (#139).
- **Organization:** a message to several teammates shows Stop beside Send while it is sent or answered: the teammates not yet sent to get nothing and show Stopped, each recipient's running reply stops, a copy queued behind one is taken back, and the next message can go at once (#140).
- **Several organizations:** TeamRun keeps organizations, each with its name, an optional default folder, its own departments, placements and layout, and its own Organization chats; your current organization, its teammates and its layout become My organization.
  A new teammate joins no organization, and an Organization chat with no folder of its own runs in its organization's folder; the window still shows only My organization, and the views to add, switch and remove organizations come in their own changes (#401).
- **Explorer:** an Organizations group lists each organization, whose name opens its own Organization view, then the teammates it places in no department and each of its departments by its path, such as `DevOps › Infra`, with its teammates; a teammate's row opens its Organization chat in that organization and shows when it waits or works, and Organization chats no longer show under Chats, Pinned or a project, even one pinned or moved there before (#402).
- **Organizations:** the last organization can be deleted too, after the same confirm; with none left, the Organizations group shows its header with "+" to create one, Show organization in the View menu is unavailable, and My organization doesn't come back on the next start (#153).
- **Explorer:** "+" on the Organizations group's header creates an organization, and the group shows an organization with no teammate yet; an organization's row menu renames it, sets, changes or clears its default folder, which its row's tooltip shows, and deletes it after you confirm, closing its view and listing its chats in their project or under Chats; each teammate's row shows its status as a dot before its name, and its row menu moves the teammate's Organization chat into a project or a folder or attaches, replaces or detaches the chat's folder, opening the chat first when there's none yet, while its tooltip shows where the chat works (#402).
- **Organization:** Show organization in the View menu opens the team's organization as its own view: you at the root, then each department with its count, its leader's card and its members' cards, nested to any depth, on a canvas you pan, zoom and fit, with an overview map (#317).
  The teammates in no department report to you directly: the Tree shows them beside the leaders, as your direct reports, rather than under a No department group, so the count over the view matches the cards in it; a message to all leaders reaches them too (#396, #428).
  A card shows its teammate's status, what it runs now and for how long, and, when chosen, its usage, its last message and its model; Cards show chooses the fields for every card, a card's own menu for itself.
  Pointing at a card or reaching it with the keyboard opens its details: status, whom it reports to, model, usage, last words and what it runs now; the chat beside the tree talks to whom you choose under To, a teammate whose name you click or a department's Message; long last words show three lines.
  That chat is a teammate's own Organization chat, with its history and composer, answered by that teammate alone; to a group, one message goes to each member's chat, answered with each one's own settings, and each member's row shows its reply's status and opens its chat (#412).
  A card's menu chooses where its teammate's Organization chat works: moves it into a project, attaches a folder, or detaches it, by the chat's usual rules, and the details say where it works (#400).
  Edit structure adds, renames and deletes departments, chooses a department's leader, and adds, moves and removes members, asking before a delete or a removal.
  It edits every place in the Tree: it adds a teammate, chosen from the team or made new, and moved from wherever it was, or a department, with its name and an optional leader, any teammate or a new one, under you, any teammate or any department, and moves either anywhere by its menu or by dragging it, refusing a move that would put it under itself before it is sent; a department's leader can be any teammate (#399).
  The collapsed departments and the cards' fields are kept across a restart.
- **Organization:** each organization keeps its own node types, such as Branch, Team or Department, each with a name and an optional icon and color; a new organization has none, and today's departments become a Department type in their own organization.
  Adding a department chooses its type, or makes a new one with New type…, and Edit structure changes a department's type and opens Types, which edits and deletes the organization's types; a type a department still has can't be deleted, and says why.
  A type's icon, from the kit's icons, shows in its color, a standard one or a custom one, before its departments' names in the Tree, the unit editor and the Explorer, and choices name a department with its type.
  The organization's words call a department a unit, such as Add unit, and a unit's own Delete, Remove and name field take its type's name, such as Delete Team (#101).
- **Organization:** the Tree shows each message moving along its lines between you and your teammates and between teammates: a slow, faint flow of small pulses while it is written, a pulse when it is sent, then a glow on the receiver's card, and an answer that stops fades away (#444).
  A teammate's message to another teammate's Organization chat is written from the moment its send starts, and fades if the send is refused, cancelled or fails.
  Show messages moving in the organization, in TeamRun's settings, turns it off, and the Tree stays still while the system asks for reduced motion.

### Fixed

- **Approvals:** an added ACP agent's command approval whose title is its own command shows it with control and direction characters replaced and cut at the usual length, like every other approval (#187).
- **Chats:** a reply that ends while the window has lost touch with TeamRun shows as ended once the window reads its state again: the composer reloads its models, and the Organization view and the teammate dialog see the reply end (#66).
- **Chats:** a reply that ends while the window reads its state again is counted once: an Organization chat no longer shows two unread for one reply, and the composer reloads its models once (#182).
- **Chats:** on a short window, such as 905×616, the members bar and the composer give way, so the history keeps the chat's largest share: the message box starts one line high and grows to four, and the paddings around them tighten; Desktop's default window keeps today's look (#31).
- **Teammates:** Stop on a reply that a teammate out of usage is handing off ends it as Stopped, and the next teammate on its Hand off to list doesn't answer (#61).
- **Windows:** an added ACP agent's own command, its terminal commands and a shared stdio MCP server named without a folder are found only through `PATH`, never in the chat's folder, and refused when `PATH` doesn't hold them; the MCP launcher's watch runs Windows PowerShell from the system folder, in that folder (#186).
  Programs TeamRun starts, and the batch files and programs they start in turn, find such a command only on `PATH` too, and a batch file runs through `COMSPEC` only when it is an absolute path.
- **Runtime:** a failure of the page server or of a shared MCP sign-in's listener after it starts is logged instead of ending Noldova Desktop's runtime; an attached file whose close fails after its copy keeps the copy; a page whose save fails to commit keeps the copy of the version still saved; and an outside session's wait reads its replies no more once it ends (#90).
- **Organization:** a first message to a teammate whose Organization chat has just opened is sent, rather than Send staying unavailable while the window reads its chats again (#156).
- **Organization:** the chat beside the tree shows a teammate's new Organization chat, your message and its reply, once the window has read its chats again, rather than staying empty (#175).
- **Organization:** a message to a teammate still answering waits as Pending behind that reply and is sent when it ends, for one teammate and for each recipient of a group, whatever "while replying" says (#147).
- **Organization:** the view's title names the organization, and follows a rename, rather than reading Organization in every organization's view (#145, #166).
- **Organization:** while you edit the structure, each person's Add teammate and Add unit sit right under that person's card, or a unit's leader, on the line to the people below, rather than after everyone below; Reports to stays on one line, and a single report's line runs straight down with no stub (#146).
- **Organization:** a failed change shows its reason once, in the view's header, and a failed message to a teammate or a group once, in the chat beside the tree, rather than in both places (#138).
- **Organization:** removing a member from a unit now says the teammate will report to you, where it goes, rather than that it stays in no unit (#137).
- **Default teammate:** its row in Teammates now names its model and effort, such as GPT-5 and Extra high, rather than their ids, also when no teammate in the list chooses a model or effort on its provider (#214).
- **Pages:** an error from opening a page in the browser, saving it or copying its path now goes away when you switch chats, rather than staying over the other chat's pages, and one that comes after you switched isn't shown (#216).
- **Pages:** a page's More button now looks pressed while its menu is open, and idle again once the menu closes (#22).
- **Organization:** Show organization opens the first organization you have, under its name, also once My organization is deleted; a teammate placed under another teammate outside any department now says in its details that it reports to that teammate, not to you (#401).
- **Grok's model and effort:** a Grok reply now runs on the model and reasoning effort you chose, rather than Grok's own defaults, and a Plan or Ask chat's Grok starts without its own sub-agents again (#467).
- **Grok after an approved plan:** in an Ask chat, once you approve a Grok reply's plan, TeamRun stops that Grok turn and goes on in the same reply with a new one in Ask, so the chat stays read-only, rather than going on in Default, where it could change files; in other chats Grok takes the chat's own mode from its next turn; when Grok refuses the switch, the reply says so (#447).
- **Grok in an Ask chat:** TeamRun now refuses each Grok tool that doesn't only read, such as an edit or a command, even when your own Grok rules allow it without asking, and the reply says which; a Grok too old to let TeamRun refuse its tools says so instead of running an Ask chat; other chats keep Grok's own rules.
  In every Grok chat, a tool Grok asks about while TeamRun can't answer, such as one past 128 waiting at once, is now refused rather than let run (#460, #480).
- **A shared MCP server on Windows:** the server and what it started now end with TeamRun however TeamRun ends, rather than now and then running on after TeamRun was ended at once; when they can't be ended, TeamRun's MCP watch says so in the provider's log (#443).
- **A Pi teammate switched back to Default:** its next reply runs on Pi's current default model and thinking level, not the ones it ran with before, also after its Pi closed, TeamRun restarted or the default changed (#138).
- **Organization messages:** a message from Organization is now your own message in the teammate's Organization chat, `Organization · <name>`, not one from outside TeamRun, and tells the teammate its department, whether it leads it, and who it reports to (#397).
- **Model lists after the engine restarts:** the composer's model picker, the Teammates view and a chat's members list ask each provider for its models again, rather than showing the lists they had before the engine went away (#387).
- **Rewinding to your own message:** its text comes back to the message box once the rewind dialog has closed, with the caret in the box, and a draft already there is asked about only then, rather than in a second dialog over the first (#156).
- **A reply that fails in a group:** a reply whose failure escapes, such as a failed write as it starts or as it fails, fails only itself, and the other teammates addressed in the same message still answer, rather than all failing with its error; a reply stopped as it fails stays stopped, and its tools and sub-agents still close (#141).
- **A chat's wake that brought nothing back:** a screen reader names the part it opens to `Why no reply came back`, rather than `The message received`, which it never holds (#311).
- **The Projects view's layout:** when its first read fails, a pin, collapse or reorder no longer saves the window's unread layout over the one TeamRun keeps; the change waits, the read is tried again at the next change or resync, or at once for one made while the read was out, and the failure, a failed save or a failed read at a resync is logged (#154).
- **After the engine restarts:** the Tasks panel, the projects' layout, the composer's default, the organization, Pages and each open page, and the title-model setting's models read their state again, rather than showing what they had before the engine went away (#151).
- **A wake turn's mode:** a reply that wakes when a background command ends now runs in the mode the chat holds for it at that moment, for the default responder as for a teammate, rather than in the mode its first reply had; on Grok it switches as the wake begins, and the reply says so when its first steps may have run in the earlier mode, when Grok, started in Always approve, still doesn't ask before its tools, or when Grok refuses the switch (#140, #409).
- **Stop as an answer lands:** Stop pressed just as a teammate's answer arrives stops the change comparison, shows the reply as stopped and lists it among what Stop stopped; a teammate it addressed isn't started, and the reply notes whom it would have handed off to (#142).
- **Moving a chat, or attaching or detaching its folder, while its work runs:** the change is refused with a message naming each background command and helper of the chat still running, or a teammate's background work, rather than moving the folder from under it, which left that work writing in the old folder (#139).
- **The focus after a delete:** deleting a teammate, a chat or a shared MCP server moves the keyboard focus to the next row, or the one before for the last, and to Add, or New chat for a chat whose group is gone, once none is left or the next row went meanwhile, rather than dropping it to the window; a focus the person moved while the delete ran stays where it is (#155).
- **The focus after removing a provider:** a focus the person moved while the removal ran, such as to Add provider, stays where it is, rather than jumping back to a provider row (#388).
- **A reply's approvals:** an approval decided, withdrawn or asked just as a teammate's reply ends no longer puts the ended reply back to Running for good (#143).
- **A chat tab's place:** a chat moved to another project, or from Chats into one, now shows its new project in its tab's breadcrumb, rather than the old one (#152).
- **Claude Code on macOS:** a Claude Code signed in the usual way is listed as signed in, and its turns run, rather than showing `Sign-in required` (#338).
- **A chat's mentioned teammate:** a chat whose next answer goes to a teammate, after a message that mentions one, keeps that teammate when you open another chat or the new chat, or come back to it; the composer's settings no longer replace it with the default teammate, and a mode picked there is that teammate's mode (#326).
- **Ending a sub-agent's processes on Windows:** a stop, deleting the chat, quitting, a sign-out or the provider's exit ends what a kept sub-agent started even when TeamRun's PowerShell stalls, within seconds rather than leaving it running (#309).
- **Editing a waiting message:** an edit whose mentions aren't the teammates its new text names is refused when it's made, and the message stays as it was, rather than being saved and failing later as changed mentions when it's sent (#371).
- **A rewind that can't remove its messages:** when the files were already restored, the rewind's error says so, that the messages were kept and why, and rewinding again removes them, rather than showing only the database's error (#164).
- **Adding a waiting message:** a message whose mentions aren't the teammates its text names is refused when it's added, rather than waiting and failing later as changed mentions when it's sent (#379).
- **Ending a shared MCP server on Windows:** when the launcher of a shared MCP server ends, what the server started is ended even when the PowerShell that lists it stalls, within seconds, rather than left running (#383).
- **Ending a process tree on Windows:** a process whose end failed is ended again while the tree's listing still shows it, in each of the stop's ten rounds, rather than left running after its first end, and each end waits for the process to exit, all of a round's within two seconds (#344).
- **A provider's tool install and the ACP agents' Add and Remove:** a tool install that fails after Install closed the provider dialog, and an Add or Remove that fails after the ACP agents dialog closed, show their failure in a notice rather than nowhere (#153).
- **Questions a teammate posts:** an answer to a secret question it posts is neither kept nor sent as the next message, as for the questions a turn waits on (#229).
- **Chat titles:** a long first message that starts with emoji gets a title that ends in whole emoji and an ellipsis, rather than a broken character (#229).
- **Deleting a chat:** once a chat is deleted, a failure in one of the cleanups after it, such as forgetting its runs, no longer skips the others or shows the delete as failed; and one part of TeamRun failing on an update no longer keeps the update from the parts after it, such as an approval's answer from its waiting run; each failure is logged (#85).
- **Background tasks:** a task that writes a flood of output within a tenth of a second sends the window only its latest 65,536 characters, the most a task keeps, rather than all of it at once (#85).
- **Chat folders:** a chat folder whose Git setup was cut short, such as by a full disk, is set up again on its next turn rather than left with a broken `HEAD` (#85).
- **Waiting messages:** a waiting message whose sending or Send now fails after it was kept no longer shows the request as failed, so the window doesn't add it a second time; it waits and the failure is logged (#85).

### Changed

- **Updates:** TeamRun's Linux AppImage and Debian package are signed for the update feed.
  On Linux, TeamRun installs only an update signed with its own key (#196).
- **Codex:** the Codex chats TeamRun starts no longer show in the Codex and ChatGPT apps' recent chats, and TeamRun still continues them after a restart; to do this, TeamRun downloads the app server Codex publishes for your installed version, checked against its SHA-256, until Codex's own `codex app-server` can do it.
  It downloads it as Noldova Desktop's Check for updates setting allows, when you choose Check for updates, and when you install or update Codex in TeamRun.
  Until that download is in place, the Codex row in the Providers tab says the chats show, and so do chats started before; they also no longer add to your Codex memories, though they still read them (#190).
- **Providers:** TeamRun looks for newer versions of Claude Code, Codex, GitHub Copilot and ACP agents only as Noldova Desktop's Check for updates setting allows, and whenever you choose Check for updates in the Providers tab, which says what it checks and where; with Only at start it looks once after it starts; until Noldova Desktop tells it this device's choice, it counts the choice as the default, Automatic, so with Only at start or Only when I ask it may still look at start-up before your choice arrives (#96).
- **Explorer:** Organizations come right after Pinned, before Projects and Chats, and the section headers stand as tall and as close to each other as New chat, Open folder and Open browser (#150, #43).
- **The first launch's Skip for now and Continue:** they sit in a footer along the Providers tab's bottom edge, so they stay in view on a short window while the providers scroll above them (#350).
- **A served call's approval card:** under its title, a card for a Git, GitHub or other module call that TeamRun serves names the module, the tool, the teammate and its chat, such as `Git · git_commit · Codex in "Gemini folder trust"`, as the approved design draws it (#19).
- **Git 0.0.6:** TeamRun takes the Git and GitHub modules at 0.0.6 (#342).
- **Noldova Desktop 0.0.14, Browser 0.0.6, Terminal 0.0.7, `@noldova/ui.components.angular` 0.0.31 and Noldova's `context` packages 0.0.12:** TeamRun is built on these versions (#336, #469, #496, #503, #448, #470, #488, #341, #355, #363, #370, #422, #473, #167, #193, #328, #453).

## 0.0.8

### Fixed

- **A chat's wake:** when work a chat sent to another chat ends, the chat shows a closed row, `Received a message from <chat> ›`, at the top of the reply it starts, rather than a message that read as the other teammate answering there, with the chat's IDs and a hint meant for the teammate; the chat's name opens that chat, and opening the row shows the replies; a wake that started no turn shows why below its row, one whose work never came back reads `No reply came back from <chat> ›`, and wakes from earlier versions show as the same row; deleting a chat whose replies already came back no longer drops them: they are delivered as received from a deleted chat and start the asking chat's turn (#296).
- **A sub-agent's or command's wake:** when a sub-agent or a background command of a chat ends and wakes it, the chat shows a closed row naming the work and how it ended, such as `Sub-agent "Search" ended as completed ›`, rather than a message with its IDs; opening the row shows its summary or the command's last lines, and one TeamRun restarted before says it was stopped or didn't come back (#300).

### Changed

- **Noldova Desktop 0.0.10, `@noldova/ui.components.angular` 0.0.20 and Noldova's `context` packages 0.0.9:** TeamRun is built on these versions (#283, #288, #305, #314).

## 0.0.7

### Fixed

- **Modes and plan approvals:** a teammate's mode, Plan first, a plan's approval, the chat's responder and the default teammate change only from TeamRun's own window, and a message from elsewhere keeps only a mode you chose for the chat or the default teammate.
- **An Antigravity provider's server path:** it is set only from TeamRun's own window.
- **Providers and shared MCP servers:** only TeamRun's own window can give a provider a profile folder, when it's added or later, or switch a provider's own MCP servers, and a shared MCP server's secrets, the providers and teammates it reaches and the commands TeamRun runs for a provider or a shared server change only from the window.
- **A question card off the screen:** a question card keeps its picks and typed text when its row scrolls away and after a far jump in the chat's history, as wrapped code blocks and a row's other controls are kept (#158, #250).
- **Editing a waiting message:**
  - The edit ends when the box shows another chat or takes a rewound message, so Enter no longer saves that text as the edit (#206).
  - While an edit is open, a pasted or dropped file is refused with a note, and the edit stays open until its save succeeds (#259, #260).
  - An Escape that closes an input method's candidates keeps the edit (#209).
  - A file pasted while a send prepares its files is no longer dropped without a word (#211).
- **Waiting messages:** a sent message no longer shows as still waiting when a change arrives during the chat's read (#162), and a message being sent or steered still goes when the waiting list can't be read again, rather than being lost (#269).
- **Saving a checkpoint:** a reply keeps "Saving a checkpoint…" through a rename or another change made in another window (#165).
- **The focus:** Cancel edit, Stop, a Sustain move and the swaps in the ACP agents and shared MCP servers dialogs keep the focus on a control, so the next Tab goes on from there (#208).
- **Sent files:** deleting a chat, forgetting a project or rewinding a chat removes the files its messages sent, and files left from before are swept (#189).
- **Stop during a hand-off:** a Stop that lands while a reply hands off to a mentioned teammate stops that teammate's reply too and lists it as stopped (#221).
- **Signing in to a shared MCP server:** Sign out, or a later sign-in, ends a sign-in still under way, which no longer comes back as signed in, and the first request to the server has a time limit (#225, #234, #235).
- **The end of a chat's work:** each step after a chat's work ends, sending answers, sending waiting messages and starting wakes, runs even when an earlier one fails, and the failure is logged (#222).
- **Quitting:** quitting waits for the start-up folder sweep, and a rewind or a move that starts during the quit is refused, rather than the database closing under them (#231, #232).
- **Helpers:** Stop and quitting return when a helper's end can't be written, such as on a full disk, a helper's task and its row agree on how it ended, and a helper's failed save or stop is logged rather than skipping the other stops (#220, #279).

### Changed

- **The command line's add-provider:** it no longer takes a folder: TeamRun makes the new provider's profile folder itself, and the provider signs in from TeamRun's window, so a script that passes a folder must drop it.
- **Noldova Desktop 0.0.9 and `@noldova/ui.components.angular` 0.0.18:** TeamRun is built on these versions (#253, #255).

## 0.0.6

### Fixed

- **A teammate after a folder is attached:** a Codex teammate that already answered in a chat works in the chat's folder after a folder is attached, replaced or detached, rather than in the folder it started in (#137).
- **A wake during a rewind, a move or an attach:** a wake that arrives while a rewind, a move or an attach is under way waits until it ends and then starts, rather than leaving a reply that stays Pending until TeamRun restarts.
- **Take over and the end of a turn:** a teammate's tool call that arrives just before you press Take over, or before its turn ends, is refused rather than run.
- **Signing in to an MCP server:** a malformed request to the sign-in's callback gets a not-found answer, and the sign-in keeps waiting for the real one.

## 0.0.5

### New

- **Attach a folder to a chat:** a chat without a project can attach an existing folder from its menu, Attach a folder…, and work there in place, with nothing copied; Replace the folder… and Detach the folder change it later, and the chat's breadcrumb and its row's tooltip name the folder.
  A rewind restores your files there from the checkpoint of the folder each reply ran in, and when the chat has moved to another folder since, it restores no files and says so.
  Deleting or moving such a chat leaves the folder and its files where they are.
  Known: a teammate that already answered in the chat keeps working in the chat's own folder until a fix (#137).
- **A reply saving its checkpoint:** a working reply reads "Saving a checkpoint…" while TeamRun takes its checkpoint, and Stop reads "Stopping…" from the first click until the reply stops.

### Fixed

- **Inline terminals on a short history:** an inline terminal gets at least 8 rows, within the history, so a command and its output show below the prompt rather than the prompt alone.

## 0.0.4

This version holds the same app as 0.0.3, released right after it so that updating can be tried across more than one version, such as from 0.0.2 straight to 0.0.4.

## 0.0.3

### New

- **Restart to update on macOS:** Restart to update installs the update and restarts TeamRun into it, also for a copy you can't write to, such as one a `.pkg` installed in Applications.
- **Signing in to GitHub opens your own browser:** GitHub's sign-in page, from Settings → GitHub and from the Git view's GitHub row, and Manage access on GitHub open in your system's browser, where you're signed in to GitHub, whatever Settings choose for where links open.
- **Links in the terminal open in your own browser:** a link you Ctrl+click in a terminal, Cmd+click on macOS, opens in your system's browser by default, so the sign-in links that tools print reach the browser where you're signed in.
  The setting Open clicked links can open them in TeamRun's browser instead.
- **Computer use for Codex teammates:** a Codex teammate gets TeamRun's computer tools once computer use is turned on, also in a chat whose session started before, and no longer reaches Codex's own computer use, which needs Codex's desktop app.

### Fixed

- **More sign-in pages open in your own browser:** a shared MCP server's sign-in page and a provider's subscribe page now open in your system's browser, as a provider's sign-in page does since 0.0.2.
- **Terminal:** on Windows, a key typed right after a resize is no longer lost, and an agent's run no longer types into a line you've half typed.
- **Terminal in the bottom dock:** a terminal tab moved into the bottom dock grows the dock to the fewest rows a run needs.
- **A run in a new terminal:** it waits for the terminal's pane to take its size, so the shell starts at the size it shows.
- **Completing a command's options:** the first completion of a command's options waits for the shell's answer.
- **PowerShell on Windows:** on a machine with many PowerShell modules, finding PowerShell is fast after the first time.
- **Inline terminals:** when a Run starts at another code block, the earlier block's terminal is no longer removed and drawn again while TeamRun keeps its output.
- **Explorer:** New chat, Open folder and Open browser are spaced as the chat rows are.

## 0.0.2

### Fixed

- **Signing in to a provider opens your own browser:** the provider's sign-in page, whether it opens by itself when you sign in or from "Open the sign-in page", now opens in your system's browser, where you're already signed in to the provider's site, whatever Settings choose for where links open.
  In 0.0.1 it could open in TeamRun's own browser instead.

## 0.0.1

The first public version of TeamRun, a desktop app for working with AI agents as a team.

### What it does

- **Chats with agents from several providers in one window:** Claude Code, Codex, GitHub Copilot, Grok, OpenCode, Cursor, Antigravity, Pi, fx and Muse Code, and agents from the ACP registry or a local ACP command.
  TeamRun runs each provider's own command-line tool, which keeps its own sign-in; TeamRun stores no provider's sign-in, opens no credentials file and doesn't ask for a provider's token.
  It can install the tools of Claude Code, Codex, GitHub Copilot, Grok, Cursor and Antigravity, and of agents from the ACP registry.
- **Teammates:** an agent with a name, a role, a provider, a model and an effort, which you add to chats and call with an `@` mention.
  A teammate can message the teammates of another chat and hand work on, up to the number of hand-offs set in Settings.
- **Projects:** a chat works in a project's folder, or in an empty folder of its own, and chats are found by their titles and messages.
- **Approvals in one place:** a command, a change to files or a new site that an agent asks for waits for your answer in the chat, and on a provider with a plan mode, a chat can have its agents plan for your approval before they change anything.
  Only you answer an approval, in the window.
- **Following the work:** each reply shows its activity, the files it changed, its plan, its sub-agents and its background tasks, and a message sent while a reply runs waits its turn.
  A chat can be rewound to an earlier message, putting back the files the later replies changed where their checkpoints allow.
- **Tools beside the chat:** a terminal in the chat's folder, a Git view of it, and web pages that agents open in the app, on the sites you allow for the workspace.
- **Computer use (preview)** on Windows and macOS, off until you turn it on in Settings, with a border around every display while an agent controls the screen, and grants you can see and revoke.
- **MCP servers:** servers you share with every teammate, or with chosen ones, and TeamRun's own server, which gives teammates its tools.
- **Usage limits:** the plan usage of each provider that reports it shows in the app, and a teammate whose account reaches its usage limit can carry on with the next account, model and effort you list for it.
- **A command line:** `<app command> teamrun` manages projects, chats and providers, lists teammates, sends messages and stops replies.
- **Packages:** `@noldova/teamrun` and the packages it depends on, `@noldova/teamrun.cli`, `.core`, `.protocol`, `.providers`, `.runtime`, `.services` and `.window`, all at this version and under the MIT License, are built from this repository into the app; none is published to a registry.

### Where it runs

- Windows and Linux, on x64 and ARM64, and macOS, on Apple silicon and Intel.
- It is built on Noldova Desktop, and the installed app checks for its updates.

### Known limits

- What each provider can do differs: Settings › "What each provider can do" shows, for each provider, which abilities work, which it can't offer, and which aren't built or checked yet.
- Each provider's tool must be signed in with its own account; TeamRun asks the tool whether it is, and for some providers it can't read the account's details.
- Carrying on after a usage limit works only on providers whose limits TeamRun can read; a teammate's settings show which.
- Computer use is a preview, off by default, and isn't available on Linux.
- A teammate reaches other chats through the app's command in its shell on Windows, macOS and Linux, but not from a Linux shell running inside Windows.
