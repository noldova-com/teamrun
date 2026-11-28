# Git and GitHub

Your teammates can use Git in the chat's folder, and GitHub when you're signed in, and you can follow it all in the Git view.

## The Git view

The **Git** view, in the right dock, shows the folder that the chat on screen works in.
At the default window size it waits behind **Show all tabs**.

## Sign in to GitHub

Sign in from Settings › GitHub, or from the Git view's GitHub row.
GitHub's sign-in page opens in your own browser, where you're already signed in to GitHub, and so does **Manage access on GitHub**.

## What teammates can do

- **Git**, in the chat's folder: status, diff, log and branches; stage and unstage; create and switch a branch; commit, push and pull.
- **GitHub**, while you're signed in: read issues and pull requests, read a pull request's checks, and create a pull request.

Steps that change something, such as a commit or a push, ask you first by their risk, as the chat's [permission mode](permissions.md) says.
The card names the module and the tool, the teammate and its chat, such as `Git · git_commit · Codex in "Fix the login"`.

## GitHub links in a chat

A link to a GitHub issue or pull request in a message, yours or a teammate's, shows as a chip with GitHub's mark.
Its card shows the item's state, number, title, repository and author, and each part opens its page on GitHub.

- `owner/repository#123` counts too.
- A bare `#123` counts as an item of the chat's own repository, when the folder's Git remote is on `github.com`.
- The message's text stays as typed, so **Copy** keeps the plain link.

Signed out, offline, or with the GitHub module off, a link stays a plain link, and nothing asks you to sign in.

![A reply with a pull request chip, its card open: Open, the repository and number, the title, the author, and the changes](/screenshots/git-chip.png)

## In the Organization view

A teammate's card can show its **Git branch** and **Pull requests**: see [Choose what cards show](organization.md#choose-what-cards-show).

What a GitHub sign-in connects to is on [Privacy and network](privacy.md).
