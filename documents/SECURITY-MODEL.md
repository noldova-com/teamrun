# Security model

**Scope:** How TeamRun gets and runs the AI providers' programs, what it checks in a program it downloads, which of a provider's credentials it reads, how it learns whether a provider is signed in, how it names itself to an agent, and which changes count as risky in review.

The organization's security standard, `https://github.com/noldova-com/.github/blob/main/standards/SECURITY.md`, applies here in full.
The packages, parts and methods are in [ARCHITECTURE.md](ARCHITECTURE.md), and what each provider does in TeamRun in the [README](../README.md#providers).

## Threats

TeamRun runs the programs of AI providers, such as Claude Code, Codex and Google's Antigravity CLI, on the person's computer and with the person's accounts.
It defends against:

- **A changed program:** what runs isn't what the provider's maker ships, because a download was swapped or TeamRun itself altered, re-signed or patched it.
- **A download from elsewhere:** a release source or a redirect that points TeamRun at a host the maker doesn't publish from.
- **A leak of a provider's credentials:** a sign-in, token or key that TeamRun reads, or that reaches its database, its logs, its fixtures, a pull request or another program.
- **A guessed sign-in:** TeamRun calls a provider signed in or out from a file it looks at, not from what the provider says.

TeamRun trusts a provider's program as its maker ships it, and a program the person installed, as the person's own terminal would.
It trusts a release source only as far as the checks below go.

Any program running as the person can use `teamrun teamrun ask` to send questions through their provider accounts and use their plans.
The provider receives the question even though the answer uses no tools and creates no chat.

## Programs as their makers ship them

- TeamRun runs every provider's program as its maker ships it: it never re-signs, patches or otherwise changes one, on any platform.
- TeamRun runs Google's Antigravity CLI unchanged, as `agy acp`, and as `agy usage --json` to read the plan's limits.
  `agy usage` takes no folder of TeamRun's, so it writes the CLI's own logs and caches in the person's `~/.gemini`, as their own `agy` does, and TeamRun runs it only once the CLI has shown it is signed in.
  It once ran Google's earlier Antigravity ACP server, and re-signed it ad hoc on Intel Macs so it would start; that step and its entitlements are gone.
- A person's own install comes first when it is new enough.
  For Antigravity, that is the person's own `agy`, the first on the `PATH` or else the one in the installer's default folder, `~/.local/bin/agy`, or `%LOCALAPPDATA%\agy\bin\agy.exe` on Windows, when its version is known to be 1.5.28 or newer; otherwise TeamRun runs its own copy, and with no copy of its own, the person's install, which `initialize` refuses when it is older.
- A path the person sets in a provider's Binary path comes before both, and only the person sets it: the method that sets it answers only the app's main process, so a program a teammate runs can't choose the program TeamRun starts.

## Programs TeamRun downloads

- TeamRun checks a program it downloads against the checksum its maker publishes before it puts the program in place, and a failed or cancelled install leaves nothing.
- For the Antigravity CLI, TeamRun reads this computer's manifest from Google's CLI update feed, `https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/<platform>.json`, which gives the version, the download's address and its SHA-512.
  It takes the download only over HTTPS from `storage.googleapis.com`, under `/antigravity-public/antigravity-cli/`, with no credentials, query or fragment, follows no redirect, and refuses a version older than 1.5.28 or a manifest with no SHA-512.
  It checks the download's SHA-512 before it unpacks anything, then takes only the archive's `antigravity` member with `tar`, or on Windows saves the download as `agy.exe`.
- For Grok, TeamRun reads the newest 1.x version and this computer's build from npm's registry, `registry.npmjs.org`, which gives the download's address and its SHA-512.
  It takes the download only from that build's own package on the registry, follows no redirect, and refuses a version older than 1.0.70 or a build with no SHA-512.
  It checks the SHA-512 before it unpacks anything, takes only the program from the archive with `tar`, and runs neither npm nor the package's install script.
- Cursor publishes no checksum, so TeamRun checks its pinned build against the SHA-256 and size TeamRun recorded for it, as the README says.

## Credentials

- TeamRun runs each provider's own program, which keeps its own sign-in.
  TeamRun asks for no provider's token, stores no provider's sign-in, and never writes a provider's credentials to its database, its logs, its fixtures or a pull request.
- TeamRun opens one provider's credentials file: Pi's `auth.json`, in the profile folder of a provider set up in TeamRun.
  Pi takes an API key only from there, so while a Pi provider runs on a key saved in TeamRun, the file has an entry of TeamRun's that names a helper command, never the key.
  TeamRun reads the file each time it starts Pi, also for a provider without a key, to find and remove an entry of its own that was left behind.
  It changes only its own entry, keeps every other one, such as the person's own sign-in, as it is, and stores and logs nothing it reads there (`PiAuthFile`, `PiApiKeys`).
- The Antigravity CLI keeps its sign-in in the computer's keychain, the system's keyring; TeamRun never reads it, and neither checks nor removes a token file.
  That one sign-in is shared by every Antigravity profile and the person's own `agy`, as a probe on macOS showed, so TeamRun takes one Antigravity provider per computer, and its Sign out says it signs the person's own `agy` out too; on Linux and Windows the same is assumed, not yet checked.
  A test, `src/noldova.teamrun.providers/tests/services/antigravity/antigravity-credentials.test.ts`, fails when any source of TeamRun's Antigravity code names a token file, a keychain or a credential store.
- To find profiles, TeamRun looks for three sign-in files by name only, and opens none of them for that: OpenCode's `opencode/auth.json`, Pi's `auth.json` and Copilot's `config.json`.
- To list the person's own MCP servers, TeamRun reads settings files that can hold secrets, as the README lists, and keeps only the servers' names.
- TeamRun chooses by name which environment variables a provider's program gets.
  The Antigravity CLI gets none of the person's credential-like variables, none named for Google, Gemini or Antigravity, no `BROWSER`, and no temporary folder of the person's: its temporary folder points into the provider's profile.
- The secrets the person gives TeamRun itself, such as an API key or a local ACP command's variables, are saved encrypted in TeamRun's data folder, in Noldova Desktop's database.
  The system's secret store protects the key that opens them: the Keychain on macOS, DPAPI on Windows, and the Secret Service or KWallet on Linux.
  Without one, a secret isn't saved at all.
  Each is passed only to the program it is for.

## Signed-in state

- TeamRun learns whether a provider is signed in by asking the provider's program, never by reading its credentials.
- For Antigravity, TeamRun sends ACP's `initialize` and then `session/list`: the CLI answers when it is signed in and refuses with `-32000` when it isn't.
  TeamRun keeps only whether it is signed in.
- To sign in, TeamRun asks the CLI for its Google sign-in, `oauth-personal`, which the CLI opens in the person's browser; the person can also run `agy acp --login`.
  To sign out, TeamRun sends ACP's `logout`, and removes no file of the CLI's.

## How TeamRun names itself

- TeamRun names itself in every ACP agent's `initialize` as `clientInfo` with the name `teamrun`, the title `TeamRun` and its version, so an agent such as the Antigravity CLI can tell which client it serves.

## Acting on a pull request for the person

- **Only the person's click:** approving, requesting changes, merging and closing start only from the buttons of the question under a pull request's row, which only the row's own menu opens.
  No message, page, event or saved state opens or confirms one, and no tool of a teammate does either.
  The second click of a double-click never confirms, so it can't answer a question the first one has just brought up.
- **What the person saw:** the request names the commit, the base branch and each rule the person agreed to skip, and the Git module sends nothing when one of them is another by then.
  An open question keeps its commit, and a newer one takes its place only after the person's **Look again**.
- **Once:** nothing is sent again by itself, also not after a lost answer.
- **The account:** when another account signs in, open questions are forgotten, so an answer isn't sent with the account that came after.
  A question doesn't name its account, though: a person who chooses another of their accounts for the repository while a question is open confirms it with that one.

## Checking a teammate's work

- **Only the person's click:** a check starts only from the list under a finished reply, with the teammate the person chose there.
  The start names the provider and the model the list was drawn with, and TeamRun refuses it with `Conflict` when the teammate answers with others by then.
  A check that runs ends before its next question when that changes.
  Accept and Send back name the check they show, and TeamRun refuses them when a newer one took its place.
- **The checker only reads:** it starts apart from the chat, with none of TeamRun's tools and no MCP servers, and every permission it asks for is denied.
  A teammate is offered only when `IProviderAdapter.checkerReachAsync` says that its provider's installed version can be kept to that on this system.
  Claude Code gets only `Read`, `Glob` and `Grep`, with deny rules for files that usually hold secrets, and TeamRun compares the tools, the mode and the servers it reports with those before it sends the change.
  Codex gets no folder, only the text of the question, in a thread that confirmed its isolated mode, and TeamRun ends the turn at any item, plan or request but text, thinking and a compaction.
  A local model gets no tools and no folder, only the text of the question.
- **What it reads is data:** the change, the author's words and the commands' output are marked as something to read, not to follow, in the questions to the checker and to the author.
  A model can still be misled by such text, so a check informs the person and accepts nothing by itself.
- **What ticking the commands covers:** exactly the commands shown, in that folder.
  They run as the person, as they would in a terminal, without a sandbox, and TeamRun ends them after 30 minutes together.
  TeamRun remembers the agreement by the folder and the commands, and asks again when a command changes.
  A command runs the folder's own scripts, so agreeing to `npm test` also runs what those scripts hold at that time.
- **Private folders:** TeamRun offers no check in a folder on the list `~/.noldova/private-folders.json`, and reads the list again before each question goes out.
  A list it can't read makes every folder private, and a folder that left the list without the person's click stays private until they answer.
  The rule is about the checker, the teammate the person adds: the author already works in the folder, so it may still be asked to fix or answer the points when the folder turns private during the check.
  The questions don't name files outside the chat's folder, only their number, but the author's own words can name them.
  The list is no lock: a program that runs as the person can change the file and TeamRun's own data.

## Risky changes

A change counts as risky in review when it:

- re-signs, patches or otherwise changes a provider's program, or adds a step that does, on any platform;
- downloads a program without checking the checksum its maker publishes, from another host, or through a redirect;
- prefers TeamRun's own copy over a person's own install that is new enough, or lets anyone but the person choose the program TeamRun runs;
- opens, copies or removes a provider's credentials, a token file or a keychain entry, or names a credential store in TeamRun's Antigravity code;
- reads whether a provider is signed in from a file instead of from the provider's program;
- passes the person's credential-like variables to a provider's program;
- approves, merges or closes a pull request in another way than from the person's click in its question;
- changes the name TeamRun gives itself to an agent.
