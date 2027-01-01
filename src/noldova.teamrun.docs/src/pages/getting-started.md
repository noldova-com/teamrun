# Getting started

This page takes you from a fresh install to your first answer from a teammate.
If TeamRun isn't on your computer yet, start with [Install](install.md).

Most providers, such as Claude Code, Codex and GitHub Copilot, use your own account with them.
Without an account, you can use a model on your own computer or server: see [Local models](providers.md#local-models), or give Claude Code or Codex a **Server address**.
TeamRun doesn't include an AI subscription: plans, usage limits and charges stay the provider's.

## 1. Add a provider

A provider is one AI service TeamRun runs for you, most often signed in to your own account.

The first time you open TeamRun, it opens **Welcome to TeamRun** on the **Providers** tab, and it already looks for providers you use on this computer.

![The window as it first opens, with Welcome to TeamRun, Your providers (None yet), Add provider, a Codex found on this computer under Found on this computer, and Skip for now and Continue at the bottom](/screenshots/getting-started-welcome.png)

The tab has three parts:

- **Your providers:** the ones you've added.
  Empty at first.
- **Add provider:** a card for each kind of provider, saying whether it's installed.
- **Found on this computer:** providers you already use outside TeamRun, such as a Claude Code or Codex you signed in to before.

Then:

- **If your provider is under Found on this computer**, choose **Add** on it.
  TeamRun adds it as it is and checks its sign-in.
- **Otherwise**, choose **Add provider** and pick a kind.
  TeamRun fills in a name for it, such as Personal or Work, which you can change.
  Choose **Add and sign in**: TeamRun installs the provider's tool when it installs that kind itself, or shows the provider's own install command and runs it in a terminal below the panel.
  The button says **Add** for some kinds, such as Claude Code, and when you gave a server address or an existing folder.

![Add provider with Codex picked, its filled-in name Personal, and Add and sign in](/screenshots/getting-started-add-provider.png)

You can add more providers at any time, even two of one kind, such as a Personal and a Work Codex.
Later, **Add a provider** in the composer and **Manage providers** in Settings open this same tab.
Each provider's install and sign-in are on [Providers and sign-in](providers.md).

## 2. Sign in

Most providers start their sign-in as soon as you add them.
Local models and a provider with a **Server address** need none.
Depending on the provider, the sign-in opens in your browser, or runs the provider's own login command in a terminal, and the provider's row says which.

- **In your browser:** finish signing in on the provider's page.
  If the page didn't open, choose **Open sign-in page** or **Copy link** beside **Didn't open?** on the provider's row.
- **In a terminal:** follow the provider's prompts in the terminal under Your providers.
  TeamRun checks the sign-in when the command ends.

A provider found on your computer may be signed in already; if it isn't, choose **Sign in** on its row.

When the sign-in is done, the row shows your account and plan, where the provider reports them.

![Your providers with one Codex signed in, its account, plan and usage](/screenshots/getting-started-signed-in.png)

Each provider's own tool keeps its sign-in, and TeamRun stores none.
An [API key](settings.md#api-keys) that you save in TeamRun is encrypted on your computer and handed to the provider's tool, as [Privacy and network](privacy.md) says.

## 3. Make your first teammate

A teammate is a name you can @mention in a chat, answered by one of your providers.

Once a provider is signed in, **Continue** at the bottom of the tab turns on.
When the check of a new provider fails, the line beside it says why.
(**Skip for now** leaves the setup for later and closes the tab.
The empty page then offers **New chat**, **Open a folder** and the way back: **Add a provider**, or **Providers** while none of yours is signed in.
Settings' **Manage providers** opens the same tab.)

**Continue** shows **Your first teammate**:

- **Name** is filled in after the provider, such as Codex, with its @mention.
- **Answered by** is the provider that answers for it, the signed-in ones first.
  When the one you choose isn't signed in, the form says so, and **Sign in** beside it starts its sign-in, which you finish in your browser or in the terminal the form then shows.

Its model, effort and permissions start at the provider's defaults.
**Choose now** opens the full teammate dialog if you want to set them; **Not now** makes no teammate.
You can make it later: a new chat shows **Your first teammate** while you have none.

Choose **Start chatting**: TeamRun makes the teammate and opens your first chat with it.

![Your first teammate, with Name, Answered by, Choose now and Start chatting](/screenshots/getting-started-first-teammate.png)

You can add more teammates, and change this one, at any time: see [Teammates](teammates.md).

## 4. Start a chat

**New chat**, at the top of the Explorer, starts a chat.

Every chat works in a folder: that's where its teammates read and change files, and where its terminals start.

- **Want to try TeamRun first?**
  Just start typing.
  A chat with no project works in an empty folder of its own, so nothing of yours is touched.
- **Want to work on your own code?**
  Choose **Open a folder** in the empty chat, or **Open folder** in the Explorer, to work in one of your folders.

More on folders is on [Projects and folders](projects.md).

## 5. @mention a teammate

Type `@` and the start of a teammate's name: TeamRun offers the names as you type.
The teammate you mention is the one who answers, and if you mention none, the one shown in the composer's picker answers.

The picker, the button that reads like `@Codex · <model> · <effort>`, also lets you choose the **Model** and **Effort**, and **Speed** when the model has speeds.
What you choose there applies in this chat only; **Make it @Codex's default** saves it to the teammate.

A good first message is a question that changes nothing, in a project you know well:

> Explain this project's structure and its main entry points.
> Don't change any files.

Send it with Enter.
The reply shows each step the teammate takes as it works, and its answer at the end.

![A first chat with the question above, Codex's reply, and the composer's picker](/screenshots/getting-started-first-chat.png)

A new chat is named after its first message, and a model then gives it a better title.
That title is one more short request to the provider, counted against its plan; you can choose which model writes titles in [Settings](settings.md#chats).

## 6. Approve its first step

When a teammate wants to run a command, change a file or use a tool, its reply shows an approval card right where it asked, and the teammate waits.

![A permission card in a reply, asking to open a terminal, with its risk, its details, Allow once and Deny](/screenshots/getting-started-approval.png)

The card names the step it asks for, such as **Open a terminal**, with its risk and its details.
Choose **Allow once** or **Deny**.
A card from one of TeamRun's modules, such as Git, expires five minutes after it was asked if you don't answer it.

How often a teammate asks depends on its permission mode.
The permission button beside the picker opens **Permissions in this chat**, with the modes its provider offers and what each allows.
A mode that lifts the provider's restrictions asks you to confirm first.
Where the provider can plan, **Plan first** makes the teammate write a plan for your approval before it changes anything.

More on approvals and plans is on [Following and approving the work](approving.md).

## What's next

You have a provider, a teammate and a chat.
From here:

- **Add a second teammate**, on another provider, and mention both in one message: each answers, and they can hand work to each other.
  See [Write to your teammates](messages.md#write-to-several-teammates).
- **Organize your teammates into teams**, and message a whole team at once.
  See [Organization](organization.md).
- **Open a terminal, the Git view or the browser** beside the chat.
  See [Tools teammates use](tools.md).
- **Undo a reply** and the files it changed.
  See [Rewind](projects.md#rewind).
- **Keep working when a usage limit hits.**
  See [When usage runs out](sustain.md).
