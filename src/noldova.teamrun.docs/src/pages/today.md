# Today

**Today** shows what needs you, who is working and what is finished, across all your chats.
You can answer a request there without looking for its chat.

![The page Today: a request to run a command with Allow and Deny, and a teammate's line with Answer and Done, under Needs you, one piece of work under Working now and two under Finished](/screenshots/today.png)

## Open Today

- Choose **Today**, the first row of the Explorer.
  The number beside it counts the requests and the teammates' lines that wait for you, and the accounts that were signed out when a teammate's last reply stopped.
- Press Ctrl+Shift+D, or Cmd+Shift+D on macOS.
- Search for **Show Today**.

Select a row to open its chat at that place.
Double-click it, or press Ctrl+Enter or Cmd+Enter on macOS, to keep the chat's tab open.

Select the heading of a group to fold it or open it again.
**Finished** starts folded; TeamRun remembers what you folded and opened, also after a restart.
Its heading says when something in it failed, such as `Finished 8 · 1 failed`.
A group with nothing in it doesn't show.

## Needs you

- **A request:** answer it with the same buttons as in its chat.
  When the row can't show the whole request, it has **Review** in place of **Allow**, which opens the request's card under the row.
- **A question:** **Answer** opens its card under the row.
- **An account that is signed out:** it shows when a teammate's last reply stopped for that; **Sign in** starts the sign-in.
- **A line a teammate [put in front of you](messages.md#flags-for-you):** **Answer** opens the chat with the line quoted in the message box, and **Done** takes the line away.
- **A pull request that is ready to merge:** **Merge** asks once more, then asks GitHub to merge it.
  It shows when TeamRun's last look at the newest commit found no failed or running check, no requested changes and no unmet rule.
  When the result is unclear, check the pull request on GitHub.
- **A pull request with a failed check:** it shows while none of the teammates it belongs to is at work.

Select a pull request's row to open it on GitHub.
Both need the Git module and [your sign-in to GitHub](git.md#sign-in-to-github).

## Working now

Each teammate at work has one row for each reply it is writing.
The row says what the reply is about: the open issue the teammate last worked on, else the step of its plan it is at, else what it was asked.
The time says how long the reply has been running.

The counts beside it are the teammate's open issues, its open pull requests, and the failed or running checks.
Rest the pointer on them, or reach them with Tab, to see the list, as in the [organization](organization.md).
A teammate at work in more than one chat has the counts in its first row, and the chat's name in the others.

## Finished

Work moves here once its last reply has ended.
Its row shows who finished it and the first line of the last answer, and opens that reply.
Where a teammate finished work in more than one chat, the row names the chat too.

Two more things show here:

- **Merged,** with the title of a pull request from one of your chats.
  The row opens the chat.
- **Checked,** with how many points are open or, once one failed, that a command failed, or **Check failed** when the check itself couldn't finish.
  It comes once a teammate has checked finished work.
  It stands in the row of the checked reply while that is still listed, else in a row of its own.
  The row opens the checked reply, with the check under it.

A merge shows within a few minutes while TeamRun shows the pull request somewhere, else mostly within half an hour.
It takes longer while the window is hidden, while GitHub asks TeamRun to wait, or when a read fails.
In a repository with more than 1,000 open pull requests, a merge shows only while TeamRun shows that pull request somewhere.

A row goes away once you have seen its chat.
**Clear finished**, the button at the end of the heading, empties the list; it deletes no message and no chat.

The list shows the newest 8, and **Show more** with a number shows the rest.
It goes back 14 days, and holds up to 100 pieces of your work and 100 that teammates started themselves, and up to 100 merges and checks.
Work from before the update to TeamRun 0.0.49 isn't listed.

While you move the pointer over the page, its rows stay where they are, so you can't press the wrong button.
