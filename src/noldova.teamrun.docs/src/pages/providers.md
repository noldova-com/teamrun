# Providers and sign-in

A provider is one AI tool, such as Claude Code or Codex, signed in to one of your accounts.
Each provider's own tool manages its sign-in.
TeamRun saves [API keys](settings.md#api-keys) for Claude Code, Codex and Pi, and the values you enter for a [local ACP command's variables](acp-agents.md#adding-your-own-local-command), encrypted on your computer, protected by your system's secret store.

What each provider can do once it runs is on [What each provider can do](provider-features.md), and agents from the ACP registry are on [ACP agents](acp-agents.md).

## Add a provider

1. Open the **Providers** tab: Settings › TeamRun › **Manage providers**, or **Add a provider** in the message box while you have none.
   On your first start it opens by itself.
   While you have none, the message box also names the providers TeamRun finds on this computer.
2. Choose **Add provider**, then the card of the provider you want.
   Each card says whether it's installed, and whether TeamRun installs it or you do.
3. Keep the **Name** TeamRun fills in, such as Personal or Work, or type your own.
   It shows as, for example, "Personal · Codex".
4. Choose **Add and sign in**.
   The button says **Add** for a provider that signs in through a terminal, such as Claude Code, and when you gave a server address or an existing folder.
   If TeamRun needs to install the tool, you can follow the progress or choose **Cancel**.
   See [Sign in](#sign-in) for what happens next.

![The Providers tab's Add provider panel with the provider cards, the Name field and Add and sign in](/screenshots/providers-add.png)

A provider you already use outside TeamRun shows under **Found on this computer**: **Add** on it adds it as it is, with its sign-in.
It shows at once, and its sign-in follows; you can add it before that.

![A Codex found on this computer with its folder and Add, while its sign-in is still being checked](/screenshots/providers-found.png)

The arrow after its title folds the section away, and TeamRun keeps it folded, as it does the sidebar's sections.

In the Add provider dialog, which the message box's provider menu opens, a kind with no provider yet also offers **Get a subscription**; Pi, Antigravity, Local models and ACP agents don't.
While a provider installs there, **Close** closes the dialog and the install goes on; only the install's own **Cancel** stops it.

### When you install it yourself

TeamRun installs Claude Code, Codex, GitHub Copilot, Grok, Cursor, Antigravity and agents from the ACP registry.
For OpenCode, Pi, fx and Muse Code, the panel shows the tool's own install command, and **Add** runs it in a terminal below; TeamRun adds the provider once it finds the tool.
If you install it another way, choose **Try again**.

A card says, for example, **Needs tar first** when your computer lacks a program the install needs, and **Can't install here** when the tool can't install on this computer for another reason.

## Sign in

If you add a provider with an existing profile folder or a model server address, TeamRun checks it.
Otherwise, TeamRun starts sign-in when the tool is installed and supports sign-in.
To use an [API key](settings.md#api-keys), add the provider first, then finish sign-in or choose **Cancel** before you open **Edit…**.

Sign-in finishes in one of two places:

- **In your browser,** for Codex, Grok and Antigravity: the row says "Signing in: finish in your browser".
  If the page didn't open, **Didn't open?** offers **Copy link** and **Open sign-in page**.
- **In a terminal,** for Claude Code, GitHub Copilot, OpenCode, Cursor, fx, Muse Code and Pi: TeamRun runs the tool's own sign-in command in a terminal below, and checks the sign-in when the command ends.
  **Show terminal** shows it.

**Cancel** stops a sign-in.
If the terminal closes before you're signed in, the row says so, with **Sign in again**.

TeamRun opens the sign-in page in your system's browser, not in the app's.
If it doesn't open, choose **Open sign-in page** or **Copy link**.
Once you're signed in, TeamRun keeps only whether you are, and the email or user name, plan and organization where the tool reports them.

## Your providers

The providers you have enabled come first, by kind and then by name.
The others stand below, under **Disabled** with their number.
Press that title to open or fold them; it stays as you left it.
To move a provider from one part to the other, choose **Disable** or **Enable** in its **⋯** menu.

![Your providers with four kinds and their usage, and the opened Disabled part below with three more](/screenshots/providers-list.png)

Each provider's row shows:

- a status: **Connected**, **Not checked**, **Sign-in required**, **Sign-in expired**, **Connection error**, **Not installed** or **Disabled**;
- the account and the plan, such as Max or Pro, where the tool reports them;
- up to two meters of the plan's usage, or four on Antigravity, such as "58% left", amber from 75% used and red from 90%;
- the free resets a Codex account has and when to use them by, such as "1 free reset, use it by Dec 25" (see [Using a free reset](#using-a-free-reset));
- **Same sign-in as** another provider, when two are signed in to one account.

A **Not installed** provider offers **Install** beside its menu, the same install as Add provider's, with its progress on the kind's heading.
Once it's installed, TeamRun checks the provider again, and a signed-out one offers **Sign in** in its place.

When you open **Providers**, TeamRun checks the sign-ins of your enabled providers by itself, unless it did so in the last five minutes.
You can go on meanwhile, and a row changes only when there is something new to say.
To check at once, press the arrow beside **Your providers**, **Check sign-ins, usage and updates**.
It turns until all three are done.

Beside a kind's name stands the version of its tool and how it gets a newer one:

- **updates by itself:** TeamRun installs new versions; point at the line to see when it last did;
- **asks before it updates:** you chose **Ask** under [**Update providers**](#automatic-updates);
- **update checks are off:** Noldova Desktop looks for updates only when you ask;
- another text, such as "update with brew upgrade", for a tool that TeamRun doesn't update.

When you have disabled every provider of a kind, this stands beside its name under **Disabled**, and an update that is running shows at the top of **Your providers**.

![A Codex row in Your providers, with its account, plan and usage](/screenshots/providers-rows.png)

### When a limit is used up

Once a limit is used up, TeamRun says so and when the account is back, such as "Used up, back at 9:00 AM", with the day when that isn't today.
You see it in the status bar, on the provider's row, beside the teammate's name and on its card in the organization.

It can say **used up** while the last figure is below 100%, such as 99%: a provider can refuse a reply before its own meter is full.
TeamRun goes by that refusal, since the account can't work until the limit resets.
The last figure stays in the tooltip.
When the newest reading leaves that limit out, or TeamRun has just started, the tooltip adds that the figure is an earlier one, such as "5-hour: 99% used when last read".

A limit of a few hours, or one for a single group of models, is named, such as "5-hour limit used up, back at 2:00 PM".
Where a provider counts groups of models apart, such as Antigravity, the group is named too, such as "Gemini 5-hour limit used up".
The words go away by themselves when the limit resets, or earlier, once the provider reports less use.

### Using a free reset

Sometimes Codex gives you a free reset.
TeamRun shows each reset with the name Codex gives it, or as "Full reset" when Codex gives none.
TeamRun looks for a new one when you open **Providers**, every few minutes while it's open, and when you press **Check sign-ins, usage and updates**.

![A Codex row with a used-up limit, a free reset and the Use it button](/screenshots/providers-full-reset.png)

Press **Use it** next to the reset.
TeamRun asks first, because you can't undo it.
The question says which reset it is, when it ends and what Codex says it gives back.
If none of your limits is used up, it also tells you how much you still have.

![The row asking whether to use the free reset now, with Cancel and Use it](/screenshots/providers-full-reset-asked.png)

With several free resets, press their text to see each one, and press **Use it** next to the one you want.
If they're all of the same kind, you can also press **Use it** without opening the list; TeamRun then uses the one that ends first.

![A Codex row with two free resets, each with its own Use it button](/screenshots/providers-two-resets.png)

If the reset didn't work, try again.
You won't lose a second reset.
Point at the message to see what Codex said.

Teammates can see your free resets, but only you can use one.

### The row's menu

The **⋯** at a row's end has only what applies:

- **Sign in** and **Sign out**, or **Stop sign-out** while one runs in a terminal;
- **Edit…** lets you rename the provider, choose another profile folder or select an [API key](settings.md#api-keys) for [Claude Code](#claude-code), [Codex](#codex) or [Pi](#pi).
- **Check again**;
- **Show profile folder**;
- **Disable**: TeamRun stops checking it and reading its usage until you **Enable** it again.
  Until then, its teammates reply only with another provider, such as the next one in their [Sustain](sustain.md) list;
- **Remove…**: asks first, names each teammate that uses the provider, and says where each one goes on or that they will stop answering.
  A teammate with [Sustain](sustain.md) on goes on with the next provider in their list, as [Removing a provider](sustain.md#removing-a-provider) says.
  Its folder and sign-in stay on your computer.

A different profile folder clears the last sign-in check.
After a different profile folder or server address, chats with that provider start fresh sessions, and a line in each of them says so.

### Sign out in a terminal

GitHub Copilot, Pi, OpenCode and Muse Code sign out with their own tool, so their **Sign out** asks first, and **Open terminal** opens one below in the provider's profile folder:

- **OpenCode and Muse Code:** TeamRun runs `opencode auth logout` or `muse logout`, where you choose what to sign out of, and closes the terminal once the command ends without an error.
- **GitHub Copilot and Pi:** TeamRun starts the tool itself; type `/logout` in it, then leave it.
  The tool may keep its sign-in in your computer's keychain, which other providers can share, so they may sign out too.

Meanwhile the row reads **Signing out…**, and its **⋯** offers **Stop sign-out**.
TeamRun checks the sign-in again once the command or tool ends, if the terminal can tell, or when you close the terminal.

### Sign out from a chat

Send `/logout` alone, or `@Codex /logout`, in a chat: TeamRun doesn't send it, and opens the provider's sign-out instead.
Signing out can make a reply that's running fail.

## Several accounts of one provider

Add the same provider again: each one gets its own profile folder, sign-in and sessions, so you can have a Personal and a Work Codex.
TeamRun refuses a folder another provider already uses.

Some take one provider only:

- **Cursor and Muse Code on macOS:** one per Mac, since the Mac's keychain holds one sign-in for them.
- **fx:** one per computer.
- **Antigravity:** one per computer, since its CLI keeps one sign-in in your computer's keychain, shared with your own `agy`.
- **An added ACP agent:** one provider per agent.

A teammate can carry on with another account when one runs out: see [When usage runs out](sustain.md).

### One account at a time

With two or more accounts of Claude Code or Codex, all teammates on them can work on the same account until it's used up, and then go on together with the next one.
It's off until you turn it on.

1. In **Your providers**, turn on **One account at a time** beside the provider's name.
2. Put the accounts in your order with the arrows of each row.

![Three Claude Code accounts in one order: the one in use, the next one, when each resets, the arrows and Use now](/screenshots/providers-order.png)

- **In use** marks the account every teammate works on now, and **Next** the one they go on with.
  Under each account stands when its usage resets.
- **Use now** puts all teammates on that account with their next reply.
  An account that is used up can't be chosen.
- An account that doesn't offer a teammate's model is skipped by that teammate, and its row says which model is missing.
  When none of the accounts left offers it, the teammate stays where it is.
- The teammates never go by themselves to an account whose limits TeamRun can't read, such as one on your own server address, since it's often paid per use.
  **Use now** still puts them there.
- **Leave out of the order**, in a row's menu, keeps an account for other work; **Include** takes it in again.
  Two accounts that are turned on always stay in the order, and one you add later starts left out.
  When fewer than two are left, such as after you remove one, each teammate uses its own account until the order has two again.
- **Go on with the account whose usage resets soonest, not the next in the list** is on at first.
  With it off, the next one in your order comes, and after the last one the first again.

The teammates stay on an account until it's used up, also when an earlier one has usage again.
The chat goes on in the same session as with [Sustain](sustain.md), and a line in it says which account all teammates moved to, and why.

It counts for each teammate whose own account is in the order.
A teammate keeps an account you chose with [Move to provider](sustain.md#moving-a-teammate-yourself), for all its chats or for one, until that one is used up.
In a chat where you chose another account in the menu under the message box, it stays on that one.
A teammate's own Sustain list comes after the order, once all its accounts are used up.

## Updates

**Check for updates**, in the Providers tab, looks for newer versions of Claude Code, Codex, GitHub Copilot, Grok, Antigravity and the agents you added from the ACP registry, and of OpenCode and Pi installed with npm.
TeamRun installs a set version of Cursor, so a newer one comes with a TeamRun update.
TeamRun also looks by itself, as Noldova Desktop's **Check for updates** setting allows: always, only at start, or only when you ask.

### Automatic updates

TeamRun installs a provider's new version by itself once it has been the newest one for a day, and a notification says which provider it updated and to which version.
The day starts when TeamRun first sees the version.
When a newer one comes out within that day, the day starts again, and a version that is pulled back is left out.

Settings' [**Update providers**](settings.md#teammates-and-providers) chooses what happens after that day:

- **Automatically**, the default: TeamRun installs the version.
- **Ask**: a notification offers it with **Update**, and TeamRun installs nothing on its own.
  **Update** installs the version the notification names; when that is no longer the version to update to, TeamRun says so and installs nothing.

When you choose **Ask**, or set Noldova Desktop's **Check for updates** to **Only when I ask**, while an update waits or downloads, TeamRun drops it.
**Check for updates** in the Providers tab only looks: it never starts an update by itself.

What runs isn't stopped for an update:

- **Codex and Grok** wait until no reply and no background task uses them.
  A message you send to a Codex or Grok teammate while its provider installs starts its reply right after.
- **A provider npm installs** has its files replaced where they are, so its new replies wait until npm is done, and say so.
- **The others** update beside the version in use.
  A reply keeps the version it started with, and the next one takes the new version.

A Claude Code chat with background tasks keeps the version it started with until they end, and your next message then starts the new version.
Only on Windows, when npm installed Claude Code, your next message ends those tasks, and the reply says that the update did.

When an update fails, the version you had stays in use.
A notification says why, once for each version, the Providers tab keeps the reason, and TeamRun tries again the next time it looks.
When npm fails, the notification has the one line that says why, and TeamRun's log keeps all it printed.
Cancelling an update clears its scheduled time.
TeamRun can schedule the same version again if a new waiting day starts for it.

### Updating yourself

When a newer version is out, the provider's heading says which, with **Update to** that version, which doesn't wait for the day.
While TeamRun installs updates by itself, the heading also says when, such as "version 1.6.7 installs itself tomorrow".
After TeamRun has updated a provider, its heading says to which version and when.
Claude Code, Codex, GitHub Copilot, OpenCode or Pi installed with npm (`npm install -g`) shows a newer version from the npm registry the same way, and **Update to** runs npm's global install of it in the same place.
OpenCode stays within version 1, as its install command `opencode-ai@1` does.
Otherwise the heading says how the tool you have is updated, such as with `brew upgrade`, `winget upgrade` or the tool's own update command, or that it updates on its own, as Muse Code does.
Refreshing **Your providers** checks for newer versions too.
TeamRun never offers an older version than the one you have.

Nothing of yours is sent when TeamRun looks; where it looks is on [Privacy and network](privacy.md).

### Which sites and when

TeamRun looks for newer versions when Noldova Desktop's **Check for updates** setting allows it, at the times in the table's last column:

- **At start:** with **Only at start**, once after TeamRun starts; with **Automatically**, then and each time TeamRun lists your providers again.
- **Check for updates** or **Check every provider again**, in the Providers tab, whenever you choose them.
- **Install or update:** right after you install or update a provider here, TeamRun looks for that provider's newer version, with **Automatically**, or with **Only at start** if it hasn't looked yet.
  An install that fails or that you cancel doesn't look again.
  Installing or updating Codex here also fetches the Codex app server for the new version, whatever the setting.
- **Every 6 hours:** with **Automatically**, while TeamRun runs, and when a version's day ends.
- **Setting change:** when you change the setting so that it allows a look, such as from **Only when I ask** to **Automatically**, or to **Only at start** before its one look, TeamRun looks for every provider it has listed at once.

| Provider | What TeamRun checks | Host | When |
|---|---|---|---|
| Claude Code | its newest version | `downloads.claude.ai` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| Codex | its newest version | `releases.openai.com`, and `api.github.com` if that fails | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| Codex app server | the app server Codex publishes for your Codex version, which TeamRun downloads so its Codex chats stay out of the Codex app's recent chats | `api.github.com` and `github.com` | At start, every 6 hours, Check for updates, Check every provider again, install or update Codex, setting change |
| GitHub Copilot | its newest version | `api.github.com` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| Claude Code, Codex, GitHub Copilot, OpenCode and Pi installed with npm | their newest versions | `registry.npmjs.org` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| Grok | its newest version 1 | `registry.npmjs.org` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| Antigravity | the Antigravity CLI's newest version | Google's update feed, `antigravity-cli-auto-updater-974169037036.us-central1.run.app` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |
| ACP agents you added from the registry | their newest versions | `cdn.agentclientprotocol.com` | At start, every 6 hours, Check for updates, Check every provider again, install or update, setting change |

Until Noldova Desktop tells TeamRun this device's choice, TeamRun counts it as **Automatically**, so with **Only at start** or **Only when I ask** it may still look once before your choice arrives ([desktop#96](https://github.com/noldova-com/desktop/issues/96)).

## Claude Code

Claude needs Claude Code 2.1.290 or later to write titles and handover summaries.

- **Install:** TeamRun installs Claude Code from Claude Code's own releases, as its own installer does, and checks the download first.
- **Sign in:** **Sign in** runs `claude auth login` in a terminal.
- **API key:** save an Anthropic key in [Settings › API keys](settings.md#api-keys).
  Once you've added Claude Code and finished or cancelled sign-in, open its **⋯** menu in **Providers** and choose **Edit…**.
  Under **Signs in with**, select the key and choose **Save**.
  Choose **Its own sign-in** to switch back.
  The key stays out of the process environment, so commands, hooks and MCP servers that Claude Code starts don't inherit it.
- **Your own Claude Code:** a provider in your usual Claude Code folder shares its sign-in with the Claude Code you use outside TeamRun, so its **Sign out** warns that it signs your own Claude Code out too.
  A provider in a folder of its own keeps a sign-in of its own.
- **Update:** TeamRun updates the Claude Code it installed, and one npm installed.
  One installed by Homebrew or winget updates by its own means.
- **API key:** a provider whose **Signs in with** names an Anthropic key from **Settings › API keys** runs on that key, and its row says "Runs on the API key" and the key's name.
  On Linux and macOS, with Claude Code 2.1.300 or later, TeamRun hands the key to each Claude Code it starts once, as it starts, so a command or hook Claude Code runs later can't read it.
  On Windows, and with an older Claude Code, Claude Code asks TeamRun's key helper for the key instead, and the row says so; outside Windows it also says to update Claude Code.
  Where a note, a log line or an error would show the key, TeamRun shows `[secret]` in its place.
- **While it retries:** the reply's line reads **Retrying (2 of 10)…** and why, such as `HTTP 429: rate limit`.
  The first number is this retry, and the second is the most retries Claude Code makes.
  The line goes back to **Working for** when a retry works.
  When a retry fails too, the next one shows, such as **Retrying (3 of 10)…**.
  When Anthropic refuses the provider's API key, the reply stops at once.
  It says `Anthropic refused the API key`, the key's name, and `Check the key in Settings, API keys.`
  The key's value stays hidden.
  When Anthropic refuses the sign-in, a first retry can still show that line.
  From the next retry, or as soon as Claude Code's own message says the sign-in failed, the reply stops with `Anthropic refused Claude Code's sign-in. Sign in again in Settings, Providers.`
- **Your own environment variables:** a chat keeps variables you set for Claude Code, such as `CLAUDE_CODE_AUTO_BACKGROUND_TIMEOUT_MS` and `CLAUDE_CODE_SUBAGENT_EFFORT`.
  Keys, tokens and certificates stay out, and so does a variable that would send the chat to a service TeamRun doesn't use, or past the teammate's permission mode.
  `CLAUDE_CODE_EFFORT_LEVEL` stays out too, so it can't override the teammate's effort.
  `CLAUDE_CONFIG_DIR` names the usual Claude Code folder, for the provider that uses it.
  A provider in a folder of its own ignores it.
- **On a model server:** give the provider a **Server address** in **Add provider** or **Edit…**: a model server without a key that speaks Anthropic's Messages API, such as Ollama or LM Studio.
  Leave it empty to use your Claude sign-in.
  TeamRun checks the server and lists its models as for [Local models](#local-models), sends it no key, and sets aside your settings for Anthropic's cloud services and your proxy, so the turn goes to that server alone.
  A model whose server names thinking levels of its own offers those Claude Code can send, **Low** to **Max**; with none chosen, it runs at the default the server names, or else at **High**, or else at the lowest of them.
  When the server refuses Claude Code's request, the reply says so and asks for a server that needs no key.
  With a context under 100,000 tokens, [TeamRun compacts the session](#sessions-teamrun-compacts).

![Two Claude Code rows that run on API keys: one hands Claude Code its key as it starts, the other goes through TeamRun's key helper and says to update Claude Code](/screenshots/providers-claude-key.png)

When TeamRun doesn't hand Claude Code the key, the reply or the sign-in check says why:

- **Claude Code's managed settings set where API requests go or which key they use:** an administrator's settings would send the key elsewhere.
  Use the profile's own sign-in, or ask your administrator.
- **Claude Code's managed settings run an administrator's policy helper:** TeamRun can't check what the helper does, so it keeps the key back.
- **TeamRun couldn't read Claude Code's managed settings:** TeamRun keeps the key back until it can read them.
- **TeamRun couldn't read this provider's API key from the system's secret store:** check the key in **Settings › API keys**.

## Codex

- **Install:** TeamRun installs Codex from OpenAI's releases, in the layout Codex's own installers make, and checks the download first.
  When another Codex comes first on your computer's path, the install says which one TeamRun runs.
- **Sign in:** TeamRun starts Codex's own sign-in.
- **Update:** TeamRun updates a Codex it installed, and one npm installed; one installed by Homebrew updates by its own means.
  When Codex is updated while TeamRun runs, TeamRun starts using the new version once the work running on the old one ends.
- **Titles and summaries:** Codex needs version 0.179 or newer to write chat titles and handover summaries.
- **Your Codex app's recent chats:** to keep TeamRun's Codex chats out of them, TeamRun downloads the app server Codex publishes for your Codex version, from GitHub, when it looks for updates.
  Until then, TeamRun's Codex chats show among the Codex app's recent chats.
- **Memories:** Codex reads its memories in TeamRun, and TeamRun's chats don't add to them.
- **Commands:** `/review`, `/fork`, `/rename` and `/archive` work in a chat; Codex's other commands run only in its own terminal app.
- **API key:** a provider whose **Signs in with** names an OpenAI key from **Settings › API keys** runs on that key instead of its ChatGPT sign-in, and its row says "Runs on the API key" and the key's name.
  Codex gets the key over its own input and keeps it in memory, never in its environment, on its command line or in a file, so the commands, hooks and MCP servers it starts never see it, and it sends its requests to OpenAI's API.
  A key has no plan, so the row shows no plan usage, and **Sign out** signs out the provider's own ChatGPT sign-in and leaves the key.
  Turning the provider off, removing its key or deleting it stops its Codex at once.

![A Codex row that runs on an API key, with no plan usage](/screenshots/providers-codex-key.png)

When TeamRun doesn't start Codex on the key, or stops a turn, it says why, and never shows Codex's own text, which could hold the key:

- **TeamRun couldn't read this provider's API key from the system's secret store:** TeamRun starts nothing rather than fall back to the ChatGPT sign-in.
  Check the key in **Settings › API keys**.
- **Codex's managed requirements set where its requests go or where it keeps its sign-in:** an administrator's requirements would send the key elsewhere or keep it on disk, so TeamRun keeps it back.
- **TeamRun couldn't read Codex's settings:** TeamRun keeps the key back until it can read them.
- **Codex refused the API key sign-in:** check the key in **Settings › API keys**.
- **Codex chose another provider than OpenAI's for this API key:** a managed requirement can do that, so TeamRun didn't send the turn.
- **Codex wasn't started because its provider is turned off:** turn the provider on in **Your providers**.
- **Codex was stopped because its provider changed:** try again.
- A turn whose key OpenAI refuses fails at once and names the key, instead of after Codex's retries.
- **Persistent effort:** on a model that offers it, the **Persistent** level in the effort menus shows a note under its name: "Can run for hours and uses much more of your plan."
  While such a turn waits, the reply shows a "Waiting up to …" line with the longest it may wait.
- **On a model server:** give the provider a **Server address** in **Add provider** or **Edit…**: a model server without a key that speaks OpenAI's Responses API, such as Ollama or LM Studio.
  Leave it empty to use your Codex sign-in.
  TeamRun checks the server and lists its models as for [Local models](#local-models), and runs Codex with a provider of its own, named "TeamRun model server", that reaches only that address.
  A model whose server names thinking levels of its own offers them, with **Thinking off** when the server takes it as a level; with none chosen, the model thinks at its own default.
  If your Codex profile already has a provider named `teamrun-server` with other settings, or Codex would choose another provider, such as one a managed requirement sets, TeamRun doesn't send the turn and the reply says why.

![The Model and effort menu for a Codex model, with Persistent last among the efforts and its note, Can run for hours and uses much more of your plan](/screenshots/providers-codex-persistent.png)

![A Codex reply with an update it posted mid-turn and a Waiting up to 1h 0m line under it](/screenshots/providers-codex-waiting.png)

On Windows:

- Codex before 0.163.0 can fail every command while the Codex app is open.
  TeamRun stops such a turn and says to close the Codex app, and to update Codex when it is older than 0.163.0.
- Updating Codex while it is in use can leave it half-installed, and Codex then refuses to start.
  TeamRun says so: quit TeamRun and every other app using Codex, reinstall Codex, then try again.

## GitHub Copilot

GitHub Copilot needs a GitHub Copilot subscription.

- **Install:** TeamRun installs GitHub Copilot's command-line tool from GitHub's releases.
  You can also install it yourself, such as with `npm install -g @github/copilot`.
- **Sign in:** **Sign in** runs `copilot login` in a terminal.
  The provider then works as that sign-in, not as a GitHub token set on your computer.
- **Models:** Copilot lists the models your plan offers, with **Auto**, which lets Copilot pick the model for each task.
  When Copilot lists no models and reports the Free plan, TeamRun shows Auto with a note about the plan.
  **Refresh models**, in the composer's menu and the teammate dialog, asks Copilot for a new list, without a restart.
- **A changed plan:** choose **Refresh models**; if the list still shows your old plan, run `copilot login` again and refresh once more.
- **Update:** TeamRun updates the Copilot it installed, and one npm installed; one installed by Homebrew or winget updates by its own means.

## Antigravity

- **Install:** TeamRun runs Google's Antigravity CLI, `agy`, as Google ships it, and works with version 1.5.28 or newer.
  Your own `agy` comes first when it is new enough: the one on your path, or else the one Google's installer puts in `~/.local/bin`, or in `%LOCALAPPDATA%\agy\bin` on Windows.
  Otherwise **Install** downloads the latest CLI from Google, checked against the checksum Google lists for it, and TeamRun changes nothing in it.
  An older CLI is refused, with the reason on the provider's row.
- **Your own path:** to run a CLI kept somewhere else, set its path in the provider's **Edit…** dialog, in **Binary path**.
- **Sign in:** **Sign in** opens Google's sign-in in your default browser; running `agy acp --login` in a terminal signs in too.
  The CLI keeps its sign-in in your computer's keychain, which TeamRun never reads: TeamRun asks the CLI whether it is signed in.
- **One per computer:** that one sign-in is shared by every Antigravity profile and your own `agy`, so TeamRun takes one Antigravity provider per computer, and **Sign out** signs your own `agy` out too.
  This was seen on macOS; on Linux and Windows it is assumed the same, but not yet checked.
- **Models:** they're listed as soon as you're signed in, Gemini models and others such as Claude's, and **Refresh models** reads them again.
  Each model offers the thinking levels it takes, of Low, Medium, High and Extra, as its effort.
- **Limits:** the provider's row shows your plan and two sets of five-hour and weekly limits, one for the Gemini models and one for the Claude and GPT models.
  A model is used up only when its own set is, so a teammate on a Claude model goes on while the Gemini models wait for their reset.

## Cursor

- **Install:** **Install** puts a checked build of Cursor's command-line tool, 2026.10.22-27dcf5f, in TeamRun's own data folder.
  A Cursor you installed with Cursor's own install command comes first and updates by its own means.
- **Sign in:** **Sign in** runs `cursor-agent login` in a terminal, and **Sign out** runs `cursor-agent logout`.
  TeamRun signs Cursor in only this way, never with an API key.
- **On macOS:** Cursor keeps its sign-in in the login keychain, which every Cursor on the Mac shares, so TeamRun takes one Cursor provider per Mac.
  Its **Sign out** also signs out your own Cursor command-line tool, and its **Sign in** replaces the account that tool uses.
- **On Windows and Linux:** each Cursor provider keeps a sign-in of its own.
  Commands a Cursor teammate runs then don't find settings and sign-ins that some tools keep in your user settings folder, such as git's and the GitHub CLI's.
- **Your MCP servers:** Cursor uses the MCP servers of its own settings, and TeamRun has no switch for them.
  TeamRun lists the ones in your `~/.cursor/mcp.json`.
- **Plans:** when Cursor answers a message by asking you to upgrade, TeamRun shows that as the reply's error; check which models your plan includes, or choose another model.

## fx

- **Install:** you install fx with fx's own install command; on macOS and Linux, **Install** runs it in TeamRun's terminal.
  fx has no Windows build yet, so on Windows it stays not found.
- **Your own fx:** TeamRun runs the fx you installed, with its sign-in, settings and saved sessions.
  So TeamRun takes one fx provider per computer.
- **Your fx's MCP servers:** fx's teammates use them while [fx's switch](mcp-servers.md#your-providers-own-servers) is on.
- **Sign in:** **Sign in** runs `fx login` in a terminal, which signs in your own fx.
- **Update:** updates are yours, with `fx upgrade`.

TeamRun signs fx in only with its own sign-in and leaves fx's API key out.
fx uses the model provider your fx is set up with, such as Vercel AI Gateway, and TeamRun leaves that choice as it is.

## Pi

- **Install:** TeamRun installs nothing for Pi.
  Add provider shows Pi's install command for you to run: `curl -fsSL https://pi.dev/install.sh | sh` on macOS and Linux, and `npm i -g @earendil-works/pi-coding-agent` on Windows.
  If Pi starts in that terminal, quit it there, and TeamRun then adds the provider.
- **Version:** TeamRun needs Pi 1.1.0 or later, and says so, naming both versions, when yours is older.
- **Your own Pi:** a Pi provider in Pi's usual folder shares its settings, sign-ins, sessions and extensions with the Pi you use outside TeamRun.
- **Sign in:** **Sign in** runs `pi` in a terminal.
  Type `/login`, then `/quit`; TeamRun checks the sign-in when Pi quits or the terminal closes.
  With no model chosen in Pi, the provider shows signed out and says to choose a model in Pi.
- **API key:** a provider whose **Signs in with** names an Anthropic or OpenAI key from **Settings › API keys** runs on that key.
  The list names each key's vendor, as in "The OpenAI API key Work".
  While the provider's Pi runs, its profile's `auth.json` has an entry for the key's vendor that runs TeamRun's key helper; the key itself is never in the file.
  TeamRun removes that entry when Pi ends, and right away when you change the provider's key, profile folder or state, which also stops a sign-in check still running.
  TeamRun never replaces a sign-in of your own: when the profile already has one for the key's vendor, the check and every reply fail and say to sign out of that vendor first with `pi auth logout`, as the dialog says too.

![Pi's Edit provider dialog: its type, name and profile folder, then Signs in with set to the Anthropic API key Work, with the note about Pi's own sign-in](/screenshots/providers-pi-key.png)

- **Update:** TeamRun updates a Pi npm installed; otherwise updates are yours, with `pi update`.

## Grok

- **Install:** TeamRun installs Grok's newest version 1 from npm, where its maker publishes it, into the folder Grok's own installers use, and checks the download first.
- **Sign in:** TeamRun starts Grok's own sign-in.
  A provider in your usual Grok folder shares its sign-in with your own Grok; a provider in another folder keeps one of its own.
- **Update:** TeamRun updates the Grok in that folder to a newer version 1.
  When that Grok can't tell its version, TeamRun offers the newest version 1.
  A Grok installed elsewhere updates by its own means.
- **Models:** until Grok has loaded your account's models, TeamRun shows only its built-in ones, and a turn on another model fails saying to try again.
- **Your own Grok:** in your usual Grok folder, Grok in TeamRun shares your settings, memory, rules and MCP servers too.
- **Default:** Grok can create empty files and folders without asking.
  It normally asks before it edits a file, and before it runs a command that writes text into a file or makes a web request.
  Permission settings on your computer that Grok reads can change that.
  When TeamRun finds `bypassPermissions` or `auto` as `defaultMode` in Claude Code's settings, it doesn't send your message in Default or Plan, and names the file to change.
  It does the same when it can't check one of those files, such as one that is too large or too deeply nested, or holds a number that is out of range.
  It doesn't check the other permission settings.
  With Claude Code set to accept edits, Grok can change files without asking.
- **Ask chats stay read-only:** in an Ask chat, TeamRun refuses each Grok step that doesn't only read, such as an edit or a command, even if your own Grok rules allow it, and the reply says which.
  After you approve a Grok plan there, the chat stays in Ask.

## OpenCode

- **Install:** TeamRun runs your own OpenCode and installs no copy of it.
  While none is found, **Install** opens a terminal that runs OpenCode's own installer: `curl -fsSL https://opencode.ai/install | bash` on macOS and Linux, and `npm i -g opencode-ai@1` on Windows.
  TeamRun finds it afterwards without a restart.
- **Your own OpenCode:** it runs with your own configuration, plugins, keys and sign-in, as its command line has them.
- **Sign in:** **Sign in** runs `opencode auth login` in a terminal.
  OpenCode's free models answer with no account, so it can still read as signed in after you sign out.
- **Effort:** comes from each model's own variants; a model with none shows no Effort.
- **Update:** TeamRun updates an OpenCode npm installed, within version 1; otherwise updates are yours, with `opencode upgrade`.
  A version TeamRun doesn't support is refused, with the reason.

## Muse Code

- **Install:** you install Muse Code with its maker's command, `curl -fsSL https://dev.meta.ai/install.sh | sh` on macOS and Linux, or `irm https://dev.meta.ai/install.ps1 | iex` on Windows; **Add**, or **Install** in the provider's dialog, runs it in TeamRun's terminal, which hasn't been checked with Muse Code yet.
- **Your own Muse Code:** TeamRun runs your `muse`, from your PATH or `~/.local/bin`, and turns on its ACP connection for it.
  On macOS, Muse Code keeps its sign-in in the keychain, so a Mac has one Muse Code provider.
- **Sign in:** **Sign in** runs `muse login` in a terminal; this hasn't been checked with Muse Code yet.
- **Update:** updates are yours; Muse Code updates itself.
- **Features:** most of what TeamRun offers hasn't been checked with Muse Code yet, as [What each provider can do](provider-features.md) shows.

## Local models

A Local models provider chats with models that run on a model server of yours, such as Ollama or LM Studio, on this computer or your network.
With no server, it runs model files on this computer with llama-server.

- **Add it:** in **Add provider**, choose **Local models**, then give its **Server address**, such as `http://127.0.0.1:11434`.
  TeamRun takes an `http://` or `https://` address with no user name, password or query, and drops a trailing `/v1`.
- **No sign-in:** a model server needs none.
  TeamRun checks that the server answers, and the provider's row shows **Server:** and its address.
  When the server doesn't answer, a turn says so, and asks you to start it or check the provider's server address in **Providers**.
- **Models:** TeamRun lists the server's models, up to 200, each described as **On** and the server's address.
  It asks LM Studio, Ollama and llama.cpp's server what context each model runs with and whether it can see images, and a model the server doesn't say can see images gets no image.
- **Context:** a server's model runs with the context the server set for it.
  When the server names none, you can give any size from 2,048 tokens up in the teammate's **Context window**.
- **Thinking:** a model whose server names its thinking levels offers exactly those as its effort, such as **Low**, **Medium**, **High** and **Extra high**, and the chosen one goes with each request.
  llama-server, Ollama and LM Studio name them.
  **Thinking off** is among them only when the model can turn its thinking off.
  With no level chosen, such a model thinks at its own default, marked **recommended** when the server names it, as Ollama and LM Studio can.
  A model whose server names no levels offers **Thinking off**, the default, and **Thinking on**.
- **Unencrypted addresses:** for an `http://` address that isn't on this computer, such as one on your network, the dialog and the provider's row warn: "This address isn't on this computer and isn't https://, so chats go over the network unencrypted."
  An address on this computer is `localhost`, one starting `127.` or `[::1]`.


### Model files on this computer

Leave **Server address** empty to run GGUF model files with llama-server, which you install yourself:

- Put the `.gguf` files in `.noldova/models/models` in your home folder.
  A model split into parts shows once, and a `mmproj-` file beside a model lets it see images.
- Put llama-server in `.noldova/models/llama-server`, as `llama-server`, or `llama-server.exe` on Windows.
- `NOLDOVA_MODELS_DIR` moves the `.noldova/models` folder, and `NOLDOVA_LLAMA_SERVER_DIR` moves llama-server's.

TeamRun starts llama-server itself, reachable from this computer only, and each model shows as **On this PC**, with its size and "started by TeamRun".
A model file runs with the context you choose in the teammate's **Context window**, from 2,048 tokens to the file's own length, and 65,536 or the file's length if smaller by default.
Its thinking levels show once llama-server has run it, and until then it offers **Thinking off** and **Thinking on**.
With no file in the folder, a turn says no local model was found, and asks for a GGUF file in the models folder or a server's address on the provider.

### What a Local models teammate does

- **Modes:** **Ask**, the default, asks before it changes a file, runs a command or calls a shared MCP server; **Read only** reads files only and gets no shared MCP server; **Plan** reads files and plans, and gets no shared MCP server until you approve the plan; **Allow all** does everything without asking.
- **Plans:** with [Plan first](permissions.md#plan-first), the model hands its plan in for your approval before it changes anything, and then carries it out in the same reply.
  For work of several steps, the reply shows the model's checklist.
- **Questions:** in every mode, the model can ask you questions in a card, with options to choose from and room for your own answer; see [Questions](approving.md#questions).
  Skip them, and it decides by itself.
- **Tools:** it lists, reads, writes and edits files and runs commands in the chat's folder, and reaches TeamRun's own tools and your [shared MCP servers](mcp-servers.md).
- **Long replies:** a reply goes on, however many tool steps it takes, until the model answers or you stop it.
  When the same tool calls give the same results five times in a row, the reply stops and says which call it was.
  When a reply fills the model's context, the model summarizes its earlier work and goes on from the summary, and a line in the reply says so.
  A tool result too large for the context is cut in the middle for the model, and you still see it whole.
- **Files:** a text file you add goes to the model with your message when it fits its context; when the server finds the message too long, it goes again without the file's text, and the reply says so; the model opens a longer or other file itself, without asking you.
- **Long commands:** a command that takes longer than 2 minutes, or up to 10 when the model asks, goes on in the background and shows in the chat with its output.
  The model can also start one there, such as a server, and you can move a running one with **Move to background**.
  The model is told when it ends, in a new reply if none is running, and you or the model can stop it.
- **Chat titles:** the model names a new chat.
  Without a chosen level, it's asked with thinking off where the model can turn thinking off, or else at the lowest level it names, so the title comes soon.
  A model whose levels TeamRun can't rank thinks as its server sets.
  A summary TeamRun asks it for, at a handover or a compaction, goes the same way when the teammate has no level chosen; with one chosen, it uses that level.
- **Not offered:** sub-agents and its own commands.
- **Compaction:** TeamRun compacts its session: see [Sessions TeamRun compacts](#sessions-teamrun-compacts).

### Sessions TeamRun compacts

TeamRun itself compacts a Local models session, and a Claude Code session whose context is known to be under 100,000 tokens:

- **When:** after a turn, once the session holds most of its context: 75% of a 32,000 or 64,000-token context, and 85% of 128,000 tokens and more.
  The next message waits for it, for eight minutes at most, and then goes on without it.
- **How:** TeamRun asks the same model, in a turn of its own with no tools, for a summary of the chat so far, which costs one request.
  The summary then stands in for the earlier messages.
  A Local models session keeps its latest turns whole, up to a quarter of its context and 20,000 tokens at most, as TeamRun estimates them.
  A Claude Code session ends, and its next turn starts a new one from the summary and the messages after it.
- **`/compact`:** compacts a Local models session at once.
  For Claude Code, `/compact` stays Claude Code's own.
- **In the chat:** a line marks where it happened, such as "Builder's session compacted by TeamRun · the summary covers the chat up to 10:42 · 10:43", with **TeamRun's summary** folded under it.
  When the summary turn fails, the line says TeamRun couldn't compact the session and why, and the session stays as it was.

The summary's instructions are **Summary of a chat** and **Summary of a chat: no tools**, which you can edit like TeamRun's other instructions.

## When a model isn't offered

When GitHub Copilot, Grok, OpenCode, Cursor, Antigravity, Pi, fx, Muse Code or an added ACP agent doesn't offer the chosen model, the reply fails and says to refresh the models and choose one in the teammate's dialog or the composer's model picker.
The Teammates table marks a model missing from the provider's current list **Not offered right now**.
