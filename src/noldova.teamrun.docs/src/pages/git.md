# Git and GitHub

Your teammates can use Git in the chat's folder, and GitHub when you're signed in, and you can follow it all in the Git view.
The Git view also shows a repository's pull request and checks from GitHub or Azure DevOps.

## The Git view

The **Git** view, a tab beside **Explorer** on the left, shows the repositories that the chat on screen works in.
Its picker lists the chat's folder, its extra folders, and each folder whose files its replies changed, with the repositories inside it.
The repository you pick stays for each chat, after a restart too.
When a chat works in your home folder, the picker doesn't look for repositories inside protected folders such as Desktop, Documents and Downloads on macOS.
Git never watches a worktree that is your home folder or holds it.

## Sign in to GitHub

Sign in from Settings › Accounts and hosts, on the GitHub card, or from the Git view's GitHub row.
GitHub's sign-in page opens in your own browser, where you're already signed in to GitHub, and so does **Manage access on GitHub**.
TeamRun shows a code and copies it for you; paste it on GitHub's page.

For a GitHub Enterprise server, choose **Connect** on the **GitHub Enterprise** card there, and give the server's address and a personal access token.

## Sign in to Azure DevOps

Sign in from Settings › Accounts and hosts: choose **Sign in** on the Azure DevOps card, or **Add an account** › **Azure DevOps**.
Type the organization, as in `dev.azure.com/organization`, then either:

- paste a personal access token made in that organization, with the scopes the dialog lists, and choose **Sign in**; or
- choose **Sign in with Microsoft**, which opens Microsoft's sign-in page in your own browser.
  Your organization's admin may need to approve the app.

TeamRun saves the token or sign-in encrypted, protected by your system's secret store.

## Waiting for the Keychain

Your system's secret store protects your sign-ins to GitHub and Azure DevOps.
On a Mac, that's the Keychain, and on Linux your system's keyring.
Such a store may ask for your password before it answers.
Until then, TeamRun says **Waiting for the macOS Keychain** or **Waiting for the system's keyring** where your account goes.

Look for the window that asks for the password, and answer it.
TeamRun then goes on by itself, with nothing to sign in to again.
Windows doesn't ask for a password, so there you may only see **Reading your sign-in…** for a moment.

## Azure DevOps in the Git view

For a repository on Azure DevOps, the Git view's Azure DevOps row shows your branch's pull request: its state, number and title, with **Open in Azure DevOps**, and its builds and policies.
While the row shows and TeamRun's window is in front, it is read again about every 3 minutes, and about every 20 seconds while a build runs.
Choose the pull request to open its page on Azure DevOps.
A link to it in a chat, or its number in **My work items**, opens it in TeamRun, with its files, comments and votes.
Under it, **My work items** opens your work items.
Signed out of the remote's organization, the row names that organization and says to sign in to it in Settings › Accounts and hosts.

Your teammates' Git tools work in an Azure DevOps repository as in any other; the GitHub tools below don't reach Azure DevOps.

## Changes and commits in the Git view

The Git view lists the repository's changed files in two groups, **Changes** and **Staged**, as a tree of folders or as a list.
During a merge that stopped on conflicts, a **Conflicts** group shows above them; it doesn't fold, and choosing a file there opens its conflicts to resolve them.
When a cherry-pick or a revert has nothing left to commit, choose **Skip this commit** in the Git view or on the page of its conflicts.
Choose a file to open its diff, where each change's actions sit in the gutter.
While its diff is the tab in front, the file's row is marked in the list, whichever way you opened the diff.
A file that's in both **Changes** and **Staged** is marked only in the group whose diff you see, and the mark follows the file when you stage or unstage it.

![The Git view beside a diff: greeting.ts is in both Staged and Changes, and its row under Changes is marked](/screenshots/git-marked-file.png)

The diff's header shows the file's path from the repository's top: each folder, then the file's name in stronger text.
A long path folds its first folders into a **More** button and keeps the file's name whole.
Choose a folder or the file to show it in your file manager, or the arrow after a folder to list the changed files and folders under it; a file or folder that was deleted shows its nearest folder instead.
The colour of a line number and a stripe at the edge of the gutter mark a changed line.
Choose **Show 12 unchanged lines**, for example, to see the lines between two changes.

![A diff's header with the path src, app, greeting.ts, and app's list open: format.ts and greeting.ts, the open file, checked](/screenshots/git-diff-path.png)

A staged file with a new name is compared with the file it was before, so you see only your edits.

A partial clone leaves some files' content on the remote until it is needed.
Where a diff needs such content, **Load it** in the diff's place gets just that from the remote, and then shows the diff.
Nothing is loaded without your click.

Open a file's diff again, and you're back at the line where you left it.
TeamRun remembers this for the last 50 files while its window stays open, and only as long as neither side of the diff has changed.

To find text in a diff or a conflict, click in the text and press Ctrl+F (Cmd+F on macOS).
**Find in selection** keeps the search to the part of a line you selected, or to the lines of a longer selection.
Select more than one word first, or the button stays off.
Where you can edit the text, as on the new side of a file in **Changes** or in a conflict's result, **Show Replace** adds **Replace** and **Replace all**.
With **Find in selection** on, **Replace all** changes nothing outside the selection.

- Point at a file or folder row, or move the keyboard to it, for its buttons: **Stage** and **Discard** in Changes, **Unstage** in Staged.
  A folder's buttons act on every file under it.
- Each group's header folds it, and its buttons act on the whole group: **Stage all** and **Discard all** on Changes, **Unstage all** on Staged.
- Discarding asks first, and **Discard all** names how many files it discards.
  A discard keeps a checkpoint, so **Recent actions** can undo it.
- A long stage counts the files Git has added so far, with **Cancel**, which keeps what was already staged.
- **Amend the last commit** adds the staged changes to your last commit, and fills in its message for you to change.
  You can't amend a commit that is already pushed.
  It turns itself off once the branch has another last commit.

The branch card above the lists names the branch, with **Open history**, **Pull** and **Push**, or **Publish branch** for a branch that isn't on the remote yet.
Point at a button for its name, or, for **Pull**, what it runs.
In the history, choose a commit to open it with its files.
**Recent actions** lists what you did in the Git view, and undoes it.

Fetch, Pull, Push, Stash, Stage all, Commit and New branch are commands too: Search finds them, and each can take a key in Settings › Keyboard shortcuts.
See [Keyboard shortcuts](shortcuts.md#in-the-git-view) for the keys they start with.

## Why did a check fail?

The Git view's GitHub row shows your branch's pull request with its checks.
While the row shows and TeamRun's window is in front, it is read again about every 3 minutes, and about every 20 seconds while a check runs.
Choose a check to see what it did: a page opens in TeamRun with the run's jobs on the left, and the steps of the chosen job beside them.
The failed step is already open, and its log stands at the error, which is marked in red.
Choose another job, or another step, to read its log.

![A failed run's page: the Test job is chosen, its step Run the tests is open, the log ends with the error in red, and Re-run and Open on GitHub are at the top](/screenshots/git-check-log.png)

- While the run goes, TeamRun reads the page again every 20 seconds.
  GitHub gives a step's log once the step has ended.
- Of a very long log, the page shows the end.
- **Open on GitHub** opens the run's page on GitHub, in TeamRun's browser unless [Settings](settings.md) opens links in your own.
- A check that isn't a GitHub Actions job opens its own web page the same way.
- On a GitHub Enterprise server, the page shows the jobs and steps, and **Open on GitHub** opens the server's page with the logs.

### Run it again, or cancel it

Once the run has ended, **Re-run** at the top of the page offers what can run again:

- **the failed jobs,** and with them any that were cancelled; when none failed, the cancelled jobs;
- **all jobs;**
- **the job you see,** unless it was skipped.

Jobs that depend on the ones you choose run again too.

While the run goes, **Cancel run** is there instead, and stops the jobs that still run or wait.
Both say what happens and ask you first; a job that publishes or deploys something does so again when it runs again.

You see these buttons when you're signed in to GitHub with an account that may push to the repository, and the repository isn't archived.
Only you can press them; a teammate can't.

## A chat's pull requests

A chat's row in the Explorer and in an organization shows an icon for each state of its pull requests, open, draft, merged or closed, with a count when there is more than one.
A teammate's row in an organization shows those of the chats under it.
Rest the pointer on the icons for a card of each pull request; choose one to open it.
A chat's pull requests are those on the branches checked out in its folders and in the folders its replies wrote to, those its teammates opened, and the open ones on GitHub whose branch its teammates pushed, even after they change branches.

TeamRun knows a teammate's push when its command names the push or shows it in its output, and Git's log in that clone shows it too.
It also reads the pushes of your earlier chats, in the background.
It can miss a push that a script makes without showing it, and one from a clone that is gone.
A push to a fork counts too: TeamRun looks for its pull request in the fork and in the repository the fork was made from, but not in any other.
It leaves out the repository's default branch, unless the clone doesn't make clear which one that is: then a pull request from it can show too.
Your own pushes don't count.

TeamRun asks GitHub for these pull requests right after a push, and again after replies, at most every 5 minutes for each repository.
For a repository with 100 or more open pull requests, it asks at most every 30 minutes after replies, so one opened later on an earlier push can take that long to show.

The **Work** view in the right dock lists open pull requests with their checks, review and lines added and removed, and under them each teammate's open issues; choose a title to open one.
**This chat** shows the shown chat's, in a group for each teammate when they belong to more than one, and **All chats** shows every teammate's and every chat's.
A teammate's group shows its avatar, and a chat's own group a chat sign.
**This chat** shows only the issues in the chat's repositories, with or without a checked-out branch.
In **All chats** a group stays folded with its counts, unless one of its pull requests has a failing check; choose a group's name to fold or open it.
Under the pull requests, each of the shown chat's repositories shows its uncommitted files and lines.
Changes without counted lines, such as only pictures, show no line numbers.
Without the Git or GitHub module, or signed out of GitHub, the view says so.
When a read fails, it says which, beside the pull requests it could read, with **Try again**, which reads only that again.
When GitHub doesn't show a repository to your sign-in, such as a private one your account can't open, the view says so.
A folded group shows its counts once all of its pull requests are read.
The view reads nothing while it is hidden, and after you sign in with another account it shows only what that account can read.

![The Work view with All chats chosen: Builder's group is open with a failing pull request first and its issues last, Reviewer's is folded with its count, a chat's own group is folded too, and one repository has uncommitted files](/screenshots/git-work-view.png)

Each teammate above the chat has a count of its open issues and one of its open pull requests, whichever chat they came from.
Beside them stands how many have a failing check or, when none does, how many have checks running; a teammate with nothing open has no count.
Rest the pointer on the counts, or reach them with `Tab`, for a card of them: failing pull requests first, each with its title, repository and number, its failed checks, and its review, then the issues.
Choose a title to open the pull request or the issue, or a failed check to open its page.
A push, a review, a merge or finished checks show within seconds only when GitHub has let your account into its event streams, a preview with a wait list.
Otherwise TeamRun reads each open pull request again about every 3 minutes, and about every minute while its checks run.
With many open ones on a GitHub Enterprise server it reads each less often, with 30 about every 12 minutes.
Opening a card reads that teammate's pull requests again when they are over a minute old.
While TeamRun's window isn't in front, it reads them less often, and while the window is hidden, not until it shows again.
The card shows five at first, and a button such as **Show 3 more pull requests** shows the rest; **Work** opens the Work view.

![Three teammates above a chat: Builder has 2 open issues and 4 open pull requests, one failing, and its card is open with the failing one first and the issues last; Reviewer has 1 issue and 2 pull requests, one with checks running](/screenshots/git-teammate-pull-requests.png)

A warning sign by the counts means something couldn't be read, such as a repository or, while you're signed out of GitHub, all of them; the card says what.

### Approve, merge or close a pull request

Point at a pull request in the card or in the Work view, or reach it with `Tab`, for its **…** button.
Its menu has what your GitHub account may do there: **Approve**, **Request changes**, **Merge** in one of the ways the repository allows, and **Close**.
Each of them asks first, under the pull request, with its number and the commit it is for, and nothing is sent before you confirm; **Request changes** wants a text.
When a rule of the branch isn't met, such as a failed check or a missing review, the menu says so.
An account that may skip the rules gets **Merge and skip the rules** instead, which first says how many rules stand in the way and then names each before it merges.
When the pull request gets a new commit while the question is open, nothing is done for it: the question says that there is a newer commit, and **Look again** asks for that one, with your text kept.
When it isn't possible for that commit, such as while its checks run, the question says why, and you can look again later.
When its base branch changed meanwhile, nothing is sent, and TeamRun asks again.
When GitHub's answer gets lost, TeamRun reads the pull request before it lets you try again.
When that doesn't show whether it was done, as for every review, the question stays with your text and says so.
It stays in the list, even when the pull request is merged or closed meanwhile, until you cancel it.
Only your own click does any of this; a teammate has no tool for it.

![A pull request in the Work view with its question open: Merge #231 and skip the rules? names the failed check and the missing review the merge skips and the commit it is for, with the buttons Cancel and Merge anyway](/screenshots/git-pull-request-question.png)

### Give a teammate an issue

An issue is a teammate's when a message to that teammate named it, such as `#214`, and its own work names it too: a branch it pushed, the title or text of its pull request, or the message of a commit it pushed.
You can also give a teammate an issue yourself; then it shows at once, in the Work view under **All chats** when this chat doesn't work in its repository.
Press **+** beside **Issues** in the teammate's card, or beside its name in the Work view, or choose **Add issue…** in the menu of its avatar above the chat.
Write the issue's address, a name such as `owner/repository#12`, or only its number when the chat works in one GitHub repository, and press `Enter`.
TeamRun says so when it can't find the issue, or when it's closed or a pull request.
To take an issue away, rest the pointer on its row, press **…** and choose **Remove from** with the teammate's name.
Giving an issue sends the teammate no message and starts no work.
These controls show while you're signed in to GitHub.
A teammate can also give another one an issue with a tool.
It stays there, whatever a later message or commit names, until somebody gives it to another teammate, takes it away, or it's closed.
An issue that was taken away belongs to nobody until somebody gives it again.
An issue that a message only mentions doesn't show, and neither does a closed one.
When it fits two teammates, the one a message named it to last has it.
TeamRun reads the messages of commits from the clone after each push, and tries again for seven days when it can't read them.
It keeps only the numbers of the issues they name.
It reads only the commits that push brought, at most 100 of them and 1 MB of text, and leaves out those that are on another branch of the remote too, such as after a merge.
TeamRun reads the messages of your earlier chats for this in the background, and asks GitHub for the issues it shows again every 5 minutes.

## What teammates can do

- **Git**, in the chat's folder: status, diff, log and branches; stage and unstage; create and switch a branch; commit, push and pull.
- **GitHub**, while you're signed in: read issues and pull requests, read a pull request's checks, and create a pull request.

Steps that change something, such as a commit or a push, ask you first by their risk, as the teammate's [permission mode](permissions.md) in that chat says.
The card names the module and the tool, the teammate and its chat, such as `Git · git_commit · Codex in "Fix the login"`.

## GitHub links in a chat

A link to a GitHub issue or pull request in a message, yours or a teammate's, shows as a chip with GitHub's mark.
The same chip appears in a message from another chat, a sub-agent's result or a thought in the **Activity** panel.
Its card shows the item's state, number, title, repository and author, and each part opens its page on GitHub.
A message that is only a link to an issue or a pull request shows that card under it, once TeamRun has read the item.
A link to a GitHub Actions run, one of its jobs, or a commit shows as a chip too: a run's card shows its workflow, conclusion, duration, branch and commit, and a commit's its message, author and lines changed.
A link to a branch shows as a chip as well: its card shows the branch's latest commit and its newest open pull request in the same repository.
When you come back to the window, the chips in view that can still change are read again, each at most once a minute.

- `owner/repository#123` counts too.
- A bare `#123` counts as an item of the chat's own repository, when the folder's Git remote is on `github.com`.
- The message's text stays as typed, so **Copy message** keeps the plain link.

Signed out, offline, or with the GitHub module off, a link stays a plain link, and nothing asks you to sign in.

![A reply with a pull request chip, its card open: Open, the repository and number, the title, the author, and the changes](/screenshots/git-chip.png)

![A reply with chips for a GitHub Actions run and a commit, the run's card open: Passed, the repository, branch and commit, CI, who started it, 2 passed jobs and how long it took](/screenshots/git-run-card.png)

![The same reply with the commit's card open: Commit, the repository and commit, Fix the greeting, its author, +12 −3 and 2 files](/screenshots/git-commit-card.png)

![A reply with a chip for a branch, its card open: the branch fix-greeting, its latest commit and its open pull request](/screenshots/git-branch-card.png)

## In the Organization view

A teammate's card can show its **Git branch** and **Pull requests**: see [Choose what cards show](organization.md#choose-what-cards-show).

What a GitHub sign-in connects to is on [Privacy and network](privacy.md).
