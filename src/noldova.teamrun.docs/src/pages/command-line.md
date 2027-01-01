# Command line

You can work with TeamRun from a terminal: list and search chats, send a message, stop replies, rewind, and check providers.
TeamRun's commands start with `teamrun teamrun`: the app's command, then TeamRun's own commands.
For example:

```sh
teamrun teamrun list-chats
```

Add `--json` to any command to get its result as JSON.
The command uses the same data folder as the window, so it sees the same chats, teammates and providers.

## Set it up

**Windows:** the installer puts `teamrun` on your Path.
Open a new terminal after installing; terminals that were already open need a restart.
If your Path was too long to add to, add `%LOCALAPPDATA%\Programs\Noldova\TeamRun\bin` to it yourself.
The command passes its arguments through Command Prompt, which can change quotes, `%` and `^`.

**macOS:** choose **TeamRun › Install command in PATH** once.
It links `/usr/local/bin/teamrun`, asking for an administrator's password when it needs to.
If you move the app, choose it again.
Without it, run the command inside the app:

```sh
"/Applications/TeamRun.app/Contents/Resources/bin/teamrun" teamrun list-chats
```

**Linux, .deb:** the package installs `/usr/bin/teamrun`, so `teamrun teamrun list-chats` works at once.

**Linux, AppImage:** it has no command of its own.
Run the AppImage with `--command-line`; no window opens:

```sh
./TeamRun-<version>-linux-x64.AppImage --command-line teamrun list-chats
```

## Chats

| Command | What it does |
|---|---|
| `list-chats` | Lists chats, with their id, title and teammates, whether a reply is running or the chat is archived, and the provider, model, effort, speed, context window and mode a teammate's next reply there uses where they aren't its own, with what its last reply ran with where that differs. `in this chat` marks a choice made for that chat only. Each teammate's own settings stand once at the end. `--project` and a project's id lists one project's. |
| `search` | Finds the chats whose title or messages hold some text, latest first, with where it was found. `--limit` sets how many, 20 by default, up to 100. |
| `new-chat` | Starts a chat in a project, or, with no project, in a folder of its own. `--title` names it, and `--teammate` chooses who answers in it; without it, the teammate you used last does. |
| `rename-chat` | Renames a chat. |
| `move-chat` | Moves a chat to another project. |
| `archive-chat` | Archives a chat: it leaves the list of chats, and nothing of it is deleted. A message to it, or a question or a flag for you in it, brings it back. While something still goes on in the chat, the command refuses and says what; with `--anyway` it archives the chat, and that goes on. |
| `unarchive-chat` | Takes a chat back from the archive. |
| `delete-chat` | Deletes a chat and its messages. |
| `list-messages` | Shows a chat's latest messages, 20 by default; `--limit` and `--before` page back. Your own show as `User`. |
| `read-content` | Reads a section of a long text value from a message. |
| `read-cut` | Reads entries from a long list or fields from an object as JSON. |

```sh
teamrun teamrun search release notes --limit 5
teamrun teamrun new-chat --title Notes --teammate Reviewer
teamrun teamrun rename-chat c41a Release notes
teamrun teamrun list-messages c41a --before 40 --limit 10
```

Each message shows its number, author, status and time.
A message you sent into a running reply stands where it came in, and the reply goes on below it as `continued`, under the same number.

```text
#4 Codex (Completed), Dec 22, 2026, 12:40 – 12:46 PM PST: I'll run the tests.
#5 User (Completed, came in during #4), Dec 22, 2026, 12:46 PM PST: Only the short ones, please.
#4 Codex (continued), Dec 22, 2026, 12:46 – 12:51 PM PST: The short tests pass.
```

### Long outputs

The text view of `list-messages` shortens long values and ends each with a hint in brackets.
The hint holds the exact command that reads the rest, which you can copy and run.

| Hint for | Command it names | Starting position |
|---|---|---|
| Shortened message text or tool output | `teamrun teamrun read-content` | Character offset in the text |
| A list or set of fields cut from a step | `teamrun teamrun read-cut` | Entry offset in the list or set of fields |

For example, a reply whose command printed a long output lists like this.

```text
#4 Codex (Completed), Dec 22, 2026, 12:40 – 12:43 PM PST: Ran the tests. [detail 3 shows the start of the 400,000 characters at $."payload"."shellOutput"; read them with teamrun teamrun read-content m1 '$."payload"."shellOutput"' --detail 3]
```

Run the command in the hint to read the output from its start.

```sh
teamrun teamrun read-content m1 '$."payload"."shellOutput"' --detail 3
```

Use the next offset the result gives you as `--offset` to continue.
If a list entry contains shortened text, `read-cut` gives you another `read-content` command.
The path is in single quotes, which both a POSIX shell, such as Bash or zsh, and PowerShell read as written.
Only a single quote inside a path differs: on macOS and Linux it appears as `'\''` for a POSIX shell, and on Windows twice, as `''`, for PowerShell.

## Ask a question outside a chat

Pipe a question to `ask` and give the teammate's name or id.

```sh
printf '%s\n' 'Why did the command say "missing argument"?' | teamrun teamrun ask --teammate Reviewer -
```

You can also ask a model directly without choosing a teammate.

```sh
printf '%s\n' 'Why did the command fail?' | teamrun teamrun ask --provider "$provider_id" --model "$model_id" --effort "$effort_id" -
```

Give just `--provider` and the final `-` to ask the provider’s default model.
Omit `--effort` to use the model's default or when the model offers no effort choices.
TeamRun checks the selection again and uses the same account order as in Settings where it applies.
It counts a direct question against the provider and never substitutes another model or teammate.

Both forms return text, even if you normally let the teammate run commands.
Neither form gives the model tools, files, permissions or access to other chats.
TeamRun creates no chat.
For a teammate, the connection under **Teammates** shows the last question's usage when the provider reports it.
The teammate's usage record contains neither the question nor the answer.

Claude Code 2.1.290 or later, Local and Pi's built-in providers support this command.
Claude and remote Pi models send the question and any answer schema to the chosen provider.
Local sends the question to the configured model server, which can run on this computer or another one.
Only send text you are willing to share with that provider.
Codex, Copilot and other ACP agents cannot guarantee this isolation, so TeamRun refuses the question without trying another provider.

Use `--json` to get one result with `text` and `askUsage`.
The latter is null if the provider reports no usage.
Use `--schema` to require a single JSON value in the answer text.

```sh
printf '%s\n' 'List two ways to sort numbers.' | teamrun teamrun ask --teammate Reviewer --schema '{"type":"array","items":{"type":"string"}}' -
```

The schema may use `type`, `description`, `enum`, `properties`, `required`, boolean `additionalProperties` and a single schema for `items`.
TeamRun rejects other keywords, schemas larger than 16,384 UTF-8 bytes and schemas nested more than 12 levels before asking.
It checks the answer locally and never asks again automatically.

Use `--no-start` to require an already running app and `--timeout` to shorten the wait.
A question ends after at most ten minutes, even if you specify a longer timeout.
Ctrl+C cancels the question, as does the calling program ending.
The command reports these errors in JSON when you use `--json`.

| Code | Exit | Meaning |
| --- | --- | --- |
| `NoRuntime` | 3 | With `--no-start`, no runtime is running (also applies to both lists below). |
| `TeammateNotFound` | 1 | The teammate is no longer available. |
| `ProviderNotFound` | 1 | The provider is no longer available. |
| `ModelNotFound` | 1 | The provider does not offer this model. |
| `EffortNotFound` | 1 | The model does not offer this effort. |
| `IsolationUnavailable` | 1 | The provider is unavailable or cannot answer without tools. |
| `NotSignedIn` | 1 | The provider needs a sign-in. |
| `UsageExhausted` | 1 | The provider has no usage left. When known, `details.resetsAt` gives the reset time in UTC (ISO 8601). |
| `InvalidAnswer` | 1 | The reply did not match the schema. |
| `AskFailed` | 1 | The provider failed to return an answer. |
| `CallerUnavailable` | 1 | Windows could not identify the calling program. |
| `Cancelled` | 1 | The program that asked ended. |
| `Cancelled` | 6 | You interrupted the command. |
| `DeadlineExceeded` | 6 | The timeout expired. |

### Find a teammate or model

Use `teamrun teamrun list-ask-teammates --json` or `teamrun teamrun list-ask-providers --json` to find choices for `ask`.
The ordinary `list-teammates` and `list-providers` commands include account information.
Each of the two `list-ask-` commands returns a JSON array in Settings order.
Neither command starts a provider or checks sign-in.
TeamRun remembers the last complete list of models for each provider, even after a restart.
A failed or partial read leaves the previous list in place.
Removing a provider or changing its server address or profile folder clears its list.

- Each teammate has `id`, `name`, `avatar` and `provider`.
  The avatar contains `initials` (text or null) and `color` (the `nol-avatar` author color from 1 to 8, or null).
  Programs without the kit can ignore the color and show the initials or the first letter of the name.
- A provider has `id`, `displayName`, `service` and `company`.
  Use `displayName` for the person's label and `service` and `company` to say where the question goes.
  When accounts follow an order, the provider list keeps the requested `id` but shows the name, service, company and models of the account that would answer now.
  `service` and `company` are each null when unknown.
- In the provider list, an absent `models` field means TeamRun has yet to read a complete list.
  You can still ask the provider’s default model.
  An empty `models` array means TeamRun found no available models.
  Each model has `id`, `displayName`, `isDefault`, `efforts` and `defaultEffort`.
  Each effort has `id` and `displayName`.
  An empty array means the model offers no effort choices.
  The default effort is an effort id or null when there is no default.

Neither list nor an error includes account names, email addresses or plan usage.

The list can change before the program sends a question.
If a saved choice is missing, refresh the list and let the person choose again.

## Send a message

`send` sends a message to a chat as the window does, and prints the message's and the reply's ids without waiting for the reply.
While a reply runs in that chat, your message waits, and the command says so in place of a reply's id.

```sh
teamrun teamrun send c41a @Reviewer please check the release notes
teamrun teamrun send c41a --teammate Reviewer Check the release notes
```

- Name the teammate with `@` in the text, which also adds it to the chat, or choose one who is already in the chat with `--teammate`.
- With no teammate named, the one who answers in that chat answers.
  In a chat where no one does, the command says how to name one.
- In a teammate's Organization chat, every message goes to that teammate, also with another name or `--teammate`.
- The teammate answers with the provider, model and effort it has in that chat.
  With `--kind`, `--provider`, `--model` or `--effort`, the command sends nothing and says that they no longer choose them.
- `-` in place of the text reads the message from standard input, such as a file piped in: `teamrun teamrun send c41a - --teammate Reviewer`.

### Messages with no sender token

A `send` with no teammate's sender token, such as one you type in your own terminal, is marked as from the command line.
It shows as from "teamrun send", **from outside TeamRun**, with an **Outside** chip, and the teammate is told that no one checked who sent it.
Before such a message starts a teammate in a mode that allows more than read-only, TeamRun asks you, and only **Allow once** starts it.

## Chat on the command line

`chat` holds a conversation in a chat: type a message, and the reply's text prints as it streams, then type the next.

```sh
teamrun teamrun chat c41a --teammate Reviewer
```

- Each line is sent as `send` sends it, with the same options.
- An empty line, or the end of standard input, ends the chat.
- Ctrl+C stops the working reply and ends the chat as stopped.
- A reply waiting for a permission says so; answer it in the window.

## Stop, rewind and approvals

| Command | What it does |
|---|---|
| `cancel` | Stops a chat's working replies, hand-offs included, and the helpers of ended ones, and names what it stopped. |
| `rewind` | Removes a message and those after it. For a message you sent into a running reply, it starts at the message that reply answers. `--restore-files` also puts the files back as they were. |
| `list-approvals` | Lists a chat's permission requests and questions; `--pending` lists only those waiting. |

```sh
teamrun teamrun rewind c41a m7 --restore-files
teamrun teamrun list-approvals c41a --pending
```

No command answers a permission request: only you do, in the window.

## Projects

| Command | What it does |
|---|---|
| `list-projects` | Lists projects, with their id, name and folder. |
| `open-folder` | Opens a folder as a project, or gives the project it already is. `~` is your home folder. |
| `forget-project` | Forgets a project and deletes its chats, messages and checkpoints. The files in the folder stay. |

```sh
teamrun teamrun open-folder ~/work/site
```

## Providers and teammates

| Command | What it does |
|---|---|
| `list-providers` | Lists providers, with their id, kind, name, sign-in, plan usage and models. |
| `check-provider` | Checks a provider's sign-in. |
| `add-provider` | Adds a provider with a new profile folder. You then sign it in from the window. |
| `remove-provider` | Removes a provider. Its profile folder stays. |
| `list-models` | Lists a provider's models, with their efforts and the default. |
| `list-teammates` | Lists teammates, with their provider, account, model, effort, speed, mode, chats and usage, and the chats where you chose other settings. Never a sign-in or a folder. |
| `move-teammates` | Moves teammates to another provider of their [Sustain](sustain.md) lists, and prints for each where it works now or why it wasn't moved. `--chat` moves them in that chat only, or everyone in it when you name no teammate. `--model` picks the entry when a list has the provider more than once. |
| `live-check` | Sends one test message to a provider, with a chat and a teammate made for it, and deletes both after. `--prompt` sets the message. |

```sh
teamrun teamrun add-provider codex Work
teamrun teamrun live-check --provider a1
teamrun teamrun move-teammates a1 t1 t2
teamrun teamrun move-teammates a1 --chat c41a
```

The ids come from `list-providers`, `list-teammates` and `list-chats`.

If you stop `live-check` before it ends, the reply keeps running in its chat, **Live check**: find it with `list-chats`, stop it with `cancel`, and delete it with `delete-chat`.
Its teammate, named **Live check** and a short id, stays too: delete it in [Teammates](teammates.md#change-or-delete-a-teammate).

## Teammates use it too

In a teammate's reply, `teamrun teamrun` works in its shell as well, and a `send` there goes out as that teammate.
The teammates it names with `@` at its start or at the start of a line answer it, as for [a message to another chat](messages.md#messages-to-other-chats); when it names none, the one chosen for the message or the chat does.
In a teammate's Organization chat, only that teammate answers.
There, `flag-for-person <line>` puts one line in front of you, and `remove-flag <flagId>` takes it back: see [Flags for you](messages.md#flags-for-you).
`flag-for-person --answer "<text>" <line>` also suggests the answer.
There, `own-settings` prints the provider, model, effort, speed and mode the reply runs with, so a teammate can sign its work correctly.
Those chains stop at **Teammate hand-offs**, in [Settings](settings.md#replies).
