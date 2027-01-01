# TeamRun

TeamRun is a desktop app for working with AI agents as a team.
People chat with agents from several AI providers, give them teammates' roles, organize them into units with leaders, and follow and approve their work in one place.
The product word is "chat": every text a person sees says "chat" or "chats", never "conversation", and new work uses it from the start.

It is built on [Noldova Desktop](https://github.com/noldova-com/desktop) and targets Windows and Linux on x64 and ARM64, and macOS on both Apple silicon and Intel.
To report a bug or ask for a change, open an issue in this repository, as the organization's [contributing guide](https://github.com/noldova-com/.github/blob/main/CONTRIBUTING.md) says.
Report a security problem privately, as its [security policy](https://github.com/noldova-com/.github/blob/main/SECURITY.md) says.

TeamRun names the AI providers a person connects to, such as Claude, Codex, Grok, OpenCode, Cursor, fx, Antigravity, Pi, Muse Code and GitHub Copilot, in its code, documents and app.
Product names and trademarks belong to their owners.

## Organization

The Organization view shows the person's teammates as an organization: units of the types the person names, such as Department or Team, each with an optional leader and its members, nested to any depth, with the person at the root.
It draws them as one tree of cards: the top-level units and the person's direct reports sit under the person, and every other unit and teammate under the unit it reports to.
Each card shows its teammate's status (working, waiting for you, idle, usage limit or stopped) and what it is doing now, and can also show the last thing it said and its Git branch, pull requests, documents and artifacts.
The Messages panel sends one message to a teammate, a unit (its leader first, then its members), all leaders and the person's direct reports, or everyone; it shows how many teammates the message goes to before sending, and Stop sends it to no one else, drops the copies still waiting in a chat's queue and stops the replies already running.
ARCHITECTURE.md describes the organization's storage, the statuses and the messages.

## Building from source

```bash
npm ci
npm run build
npm test
```

`npm ci` installs the exact versions the root's `package-lock.json` records, for the root and for the Angular project in `src/`, the root's one npm workspace, where the window part compiles and its specs run; `npm run build` builds every package, and runs that `npm ci` itself first when the root has no `node_modules`, and `npm test` runs every check.

The scripts in `scripts/` check a value's type or absence with the checks `@noldova/context.core` adds to `Object`, such as `Object.isNull`, `Object.isUndefined` and `Object.isString`, as the packages do, and each script that calls them imports `@noldova/context.core`.
The exceptions are `scripts/installs/root-install.ts` with the files it imports, which `npm run build` runs before that install, and `scripts/set-version.ts` with the files it imports, which a release runs before `npm ci`, so they write their checks out and import only Node's own modules, as the Pre-install imports check makes sure.

## Starting the app

After the build above, one command starts the TeamRun app on this checkout's packages:

```bash
npm start
```

It runs `npm run install:app`, then `npm run build:app`, then starts the app with `npm start` in `app/`, passing on the arguments that follow `npm start --`.
`app/` is a Noldova Desktop app in Desktop 0.0.2's layout: its `package.json` names its window app, `app/src/noldova.teamrun.window.app/`, among its `workspaces`, so the app has one lockfile, `app/package-lock.json`, and one `node_modules`.
`app/package.json` pins `@noldova/teamrun` at the root `package.json`'s version, as Noldova Desktop's build requires of a module's package, and Noldova Desktop's and other packages at exact versions; `app/package-lock.json` resolves each of this checkout's 8 TeamRun packages to its archive, such as `file:../_packages/noldova-teamrun.runtime-<version>.tgz`, the file `npm run build` packs, without a checksum.
`npm run install:app` requires the lockfile, a current build and that pin, then installs the app with `npm ci --ignore-scripts` in `app/`, taking the TeamRun packages from `_packages/` and every other package from npm at the versions `app/package-lock.json` locks.
It then fails when the install put a package in `app/node_modules` that `app/package-lock.json` doesn't lock at the version, source and checksum it installed, when a TeamRun archive's `package.json` depends on, or takes as a peer or optional dependency, anything its lockfile entry doesn't name at the same version or range, when a TeamRun package the lockfile locks wasn't installed, or when a lockfile entry still resolves to an archive under `_packages/` of a package the checkout no longer has; otherwise it runs `npm run install:window` there, Noldova Desktop's `install`, which runs its own `npm ci` only when the lockfile changed since its last install.
Neither of TeamRun's own npm installs with peers to check, `install:app` and `lock:app`, passes `--legacy-peer-deps`, so npm resolves and checks every peer dependency, and `app/.npmrc` sets only `save-exact`.
The one install that still passes it is Noldova Desktop's, by its design: `npm run package:app`'s staging installs the app's production packages offline from its own cache with the flag.
The app lock therefore holds the required peers of the build tools too, such as `electron-builder-squirrel-windows`, which `app-builder-lib` asks for though TeamRun builds no Squirrel installer.
One peer clash is known and comes from upstream: the WebAssembly fallback of Angular's `oxc-parser`, `@oxc-parser/binding-wasm32-wasi`, pins `@emnapi/core` and `@emnapi/runtime` at `2.0.0-alpha.6`, outside the range its `@napi-rs/wasm-runtime` takes as a peer; npm still installs those `@emnapi` packages, `npm ls` marks them invalid, and no target runs that fallback.
It is checked again with each new `@angular/build`.
`npm run lock:app` writes `app/package-lock.json`: in a temporary copy of `app/`'s manifests, lockfile and `.npmrc`, it takes out of the copy's lockfile the entries of each package that a pin of `app/package.json` or the window app's `package.json` has moved off the version locked where that manifest resolves it, the window app's own copy where it has one, and the TeamRun packages' own entries, then runs `npm install --package-lock-only` with the 8 archives and the moved packages whose copy is the app's own named at their new pins, the window app's among them unless `app/package.json` pins the same package, whose copy then stays, so the archives' peers meet one copy, takes the window app's back out of the copy's `app/package.json`, and runs once more with `--workspace` and the window app's, so each pin stays in its own manifest's entry, a development one with npm's `dev` flag; that keeps every other version already locked, since npm checks peers and a moved package's old entries would clash with its new pin, and it keeps all of npm's lockfile but the TeamRun archives' checksums, with each TeamRun package resolved to its archive under `_packages/`, and `app/package.json`'s and the window app's pins in their own entries, as written rather than as npm saved them, so a rebuild that changes an archive needs no new lockfile, and `npm ci` installs the archive the build just packed.
A change to the app's dependencies, or to the TeamRun packages' own dependencies, needs `npm run lock:app` and a commit of the lockfile.
`lock:app` needs a build of the checkout as it is, so after the pins move, `npm run relock:app` installs the root and `src/`, builds and then runs `lock:app`; the Relock workflow runs it for `app/package-lock.json` once the other lock files are relocked.
`@noldova/desktop.build` hashes `app/package-lock.json` into the app's build inputs, so the build id it writes changes with the app's registry packages, but not with TeamRun's code.
TeamRun's packages come from the checkout's build, never from a release, so the app always runs the code beside it, and `npm run install:app` and `npm run lock:app` refuse an `app/package.json` that pins `@noldova/teamrun` at anything but the root `package.json`'s version.
`npm run build:app` builds the app with `npm run build` in `app/`.
`npm run bundle:app` then puts the code of the app's installed `@noldova/` packages into a few files per package with Noldova Desktop's `bundle`, as a packaged app has it, so the app starts sooner; CI does it for the end-to-end specs on Windows.
It runs once for an install.
`npm run install:app` and `npm run build:app` bring the separate files back, and the install removes `app/source-stacks.mjs`, which Noldova Desktop writes for the bundled code's error stacks and takes as the sign of an earlier bundling.
`desktop.unbundledPackages` in `app/package.json` names the packages that stay as they are.
The script fails when another package can't be bundled, and when the list names one that can; Noldova Desktop's output gives each package's reason, so a package's new version can need a change to the list.
Afterwards it puts back the Browser package's own files, which some specs' fixtures read by path; the app doesn't load them.
`npm run package:app` packages the built app with `npm run package` in `app/`, and `npm run package:smoke` installs, starts and quits that package with `npm run package:smoke` there, so the Flake proof can repeat the smoke: on Linux it needs a display, as the proof's `display` input gives it.
CI's package job runs the same two scripts of `app/` there through Noldova Desktop's package workflow, which also removes libfuse2 on Linux and runs the smoke a second time with the AppImage's extract-and-run; these scripts do neither.
`npm run seed:stress` installs the app the same way and writes a synthetic chat of 10,000 messages into its development data folder, as the app's [README](app/README.md#a-chat-at-size) says.
`npm run seed:large -- --gigabytes <size>` installs the app the same way and writes a synthetic database of that size there, as the app's [README](app/README.md#a-large-database) says.
`app/` is the TeamRun app on Noldova Desktop, with this repository's module, and its [README](app/README.md) says what it holds.

## Profiling

`npm run profile` measures how the app responds, the same way each time, so a lag fix can show its numbers before and after:

```bash
npm run install:app
npm run build:app
npm run profile -- <label> --seed
```

It starts the built app as the end-to-end test does, Electron with Noldova Desktop's `main.js`, but with a remote debugging port on a free port that it attaches to over the Chrome DevTools Protocol, with `chromium.connectOverCDP` from the Angular project's `playwright`.
It uses the app's development data folder, `app/_build/data`, or the absolute folder `TEAMRUN_DATA_DIR` names, never a person's own data.
On Windows, run as administrator, Desktop keeps the app's data in that folder's `-elevated` sibling, so the harness seeds and reads that one.
`--seed` first writes the 10,000-message stress chat there with `app/seed-stress.ts`, as `npm run seed:stress` does, `--pairs <count>` passes on a smaller one, and it then adds a generated image of 1.3 MB to a reply that wrote an image.
Before it starts the app it reads the data folder's TeamRun database: while the first launch is pending, with no provider and no finished `firstLaunch` preference, the app opens the Providers tab with its welcome line, and the harness waits for it and chooses Skip for now.
It lays the page out at 1920 by 1080 whatever the screen, so runs on different machines compare.
It then runs each scenario with a renderer CPU profile, in this order: `idle-start`, `open-stress`, `type-stress`, `scroll-stress` (60 wheel steps of -400 px, 25 ms apart), `drag-stress` (the scrollbar thumb dragged from the end to the start of the history in 60 steps, 25 ms apart, and back; it fails if the history doesn't reach its start), `idle-stress`, `new-chats`, `type-short`, `split-stress`, `type-all-open`, `scroll-all-open`, `switch-tabs`, `idle-all-open`, `open-image` and `open-written-image-again`.
`--scenarios <name>,...` runs only those, still in that order.
Each scenario waits for the state it needs, such as the context menu, a new tab group after the split or a history that has stopped moving, and fails with its reason and a screenshot when that state doesn't come, rather than measuring another layout; its fixed pauses only pace typing, scrolling and switching tabs.
A failed scenario stops the run: the results mark it FAILED with its reason and keep no profile of it, mark each scenario after it SKIPPED, since each builds on the layout the ones before it leave, and `npm run profile` exits with 1.
A start that fails closes the connection and stops the app and this data folder's runtime, as the end of a run does.
For each scenario it prints the key-to-frame and click-to-frame delays, the frame times, the slow events and the long animation frames, with the median, the 95th percentile, the maximum and the count over 16.7 ms, then the functions with the most self time and the app's functions with the most inclusive time, named through the window build's source maps.
A key-to-frame or click-to-frame delay runs from the `keydown` or `pointerdown` to the first task after the next animation frame.
A slow event is an Event Timing entry of 16 ms or more that started in the scenario; an entry the page reports later, for input an earlier scenario sent, stays out.
Its duration runs to the presentation of the next frame Chrome draws for it, so an input whose frame draws without reaching the screen reads as long as the wait for the next one that does; the click-to-frame delay beside it shows when the page drew.
It writes each scenario's `<scenario>.cpuprofile` to `_build/profile/<label>/`, with the scripts' sources in `sources/` and a screenshot at the end.
`--node` also profiles the app's Node.js processes, into `node/` there, and prints their summaries after the app has quit.
`--trace` records a Chrome trace of each scenario instead of its CPU profile, as `<scenario>.trace.json` there, and prints its renderer's layouts: how many and how long, how many a script forced, the frames over 16.7 ms by how many layouts each ran, and the functions that forced the most, named through the source maps.
A frame runs from one `BeginMainThreadFrame` to the next, so the count assumes the renderer runs a frame every vsync; an idle stretch with no frames counts as one long frame.
A trace's stack lines count from 1, where a CPU profile's count from 0, so a layout's cause names the same line as the profile does.
Tracing slows the page, so its times read high; compare its counts, and time a change without it.

`npm run profile:read -- <profile> [--groups <group>,...] [--top <count>]` reads a profile: its span and busy time, the inclusive time of each group, and the functions with the most self time, 8 unless `--top` says otherwise, each with its source line from `sources/` beside the profile, its callers and their source.
A group is `keep`, `overlay` or `highlight`, the function groups the chat's lag work measured, or `<name>=<function>+<function>`.

The profiles compare only from one machine, so run every profile you compare on the same computer, after `npm run install:app` and `npm run build:app`.
The profile scripts drive the app with Playwright, which only the Angular project in `src/` declares: they load it from the root's `node_modules`, where the root install hoists it from the `src/` workspace.

The harness runs on Windows only for now: on Linux the app doesn't stay up under it, since it crashes in Noldova Desktop's descriptor cleanup.

### Opening times before a release

`npm run profile:opening` shows whether a chat takes longer to open than in the last release:

```bash
npm run profile:opening
```

It reads the last release and its commit from noldova-com/downloads, and builds that commit and the checkout's own twice each, the same way: every build starts from an empty folder of its own, `release-1`, `release-2`, `current-1` and `current-2` under `_build/opening/`, fetches its commit there, and builds, installs and builds the app.
One build of a commit can open chats slower than another build of the same commit, so a version built once, or in another place than the other, can look slower than it is.
The checkout's changes that aren't committed are left out of the opening times, and the command says so when there are any.
First the last release seeds a separate database of at least 4.8 GB and adds a chat with long replies, including 40 pairs in which a background reply finishes before the earlier reply.
The checkout opens that database and times each new migration from the start of its statements through commit.
The command prints the total open time including any backup and the individual steps, marks each step over 10 seconds for review before release and includes the results in the table file.
The last release's own packages then write four made-up chats, of 26,500 messages, of 2,700 with very long replies, of 50 and of 600 that nearly all belong to another chat and so fold, among some 50 others, and each build's app opens its own copy of that data.
The last release opens the original once, untimed, to finish preparing it; only starts on the four copies are timed, since a chat opens faster from data that was written in place than from a copy of it, whatever the version.
Each copy is made only once no running program names the run's folder in its command line; when one still does after 30 seconds, or the running programs can't be listed, the comparison stops without writing a new table.
Its cleanup then checks again, and leaves the folder to the next run only if it still can't tell that no program uses it.
The data stands in a temporary folder, since the app's sockets need a short path, and is removed at the end: in `/tmp` on macOS and Linux, and in the user's own temporary folder on Windows.
On Windows, run as administrator, the command writes, watches and copies the `-elevated` sibling of each data folder there, where Desktop keeps the app's data.
It needs 22 GB of free space there, for the update database with its backup, and later for the original chats and their four copies, and 14 GB under `_build/opening/` for the four builds, so 36 GB where both are on one disk.
On Linux, where `/tmp` can be a small one in memory, it takes `/var/tmp` when `/tmp` has too little room.
When there isn't enough room, or a folder can't be used, the command stops before it builds anything and says how much room is needed and there, or why the folder can't be used.
When a run is killed before that, its folder of several gigabytes stays, and the next run removes it at its start.
It removes only a folder that holds an earlier run's own record, whose run has ended and which no running program names in its command line; it says which ones it removed and which it left, and why.
Each build tidies its copy up first, as after an update, and then each start opens one chat for the first time, takes it to its first message with the Home key, and opens it again after another chat, the four builds in turns.
Their order changes from turn to turn, so that each build has each place once in four turns, and once comes right after each other build.
It also leaves the folded chat at an earlier message and opens it there.
It prints the number of turns and builds and the folder of each build, and a table with each version's median and slowest time over both its builds, from the click until the message it waits for is painted, and writes them to `_build/opening/table.md`.
The table also shows how far the medians of the two builds of one version are apart, or `not known` when one of them reached its message in at most half of its starts.
Each opening has two more rows: when the last change in view came, and how often the view still changed after its first text; the watch ends once nothing has changed for 1.5 seconds.
A median that is at least 0.1 seconds and a quarter longer than the last release's, and longer by more than the two builds of either version are apart, counts as clearly slower: the table marks it, and the command exits with 1.
When that difference isn't known, the table says `run again` instead, and the command names it without holding the release.
So it does for a last change that much later, and for a higher median number of changes.
Each start waits up to 60 seconds for an opening and 2 seconds for the jump, and a time counts as not reached when at least half of the starts missed it.
Not reached counts as clearly slower when the last release reached it.
When neither version reaches an opening, nothing was measured there, and the command exits with 1 too; a jump that neither reaches is named under the table as not compared.
`--starts <count>` changes the four turns, in each of which every build opens each chat once, and `--release <version>` names an earlier release to compare with.
Run it on a Mac that does nothing else meanwhile; it took 49 minutes on one with an Intel processor, 5 of them for the four builds and 15 for writing and settling the data.
A single opening varies a lot on a slow machine, such as from 0.5 to 1.9 seconds for one version on a Windows test machine, so chance can move a median of eight starts past the limit there.
Measure a chat marked as clearly slower again with more starts, on the same machine and on another one, before looking for its cause.

## Providers

Settings' page "What each provider can do" shows, for the provider the person picks, every ability TeamRun knows in groups: whether it works, and where from, or the reason it can't, isn't built yet or isn't checked yet; ARCHITECTURE.md's table shows the same answers for every provider at once.
TeamRun runs each provider's own command-line tool, which keeps its own sign-in; TeamRun asks for no provider's token and stores no provider's sign-in.
It opens one provider's credentials file, Pi's `auth.json` in a provider's profile folder: Pi takes an API key only from there, so TeamRun adds and removes an entry of its own, which holds no key, and keeps every other entry as it is.
The secrets a person gives TeamRun, such as an API key or a local ACP command's variables, are saved encrypted in TeamRun's data folder; the system's secret store protects the key that opens them, and each is passed only to the program it is for.
To check a sign-in it asks the tool, and keeps the answer with the provider in its database: whether the provider is signed in, and the email or user name, plan, organization and sign-in method where the tool gives them.
For OpenCode, Antigravity, Pi, fx and Muse Code it keeps only whether the provider is signed in.
A reply keeps which provider, model, effort and speed served it and the tool's version, but none of the person's email, plan, organization or sign-in method, so signing out or removing the provider leaves none of them in a chat; updating TeamRun removes them from the replies it kept before, though earlier copies can stay in the database file's free space and in the backups Noldova Desktop keeps of the database, one from before the last update and one from before the last migration, until a later start replaces them.
To find profiles, it looks for three sign-in files by name only, and opens none of them for that: whether OpenCode's `opencode/auth.json`, Pi's `auth.json` or Copilot's `config.json`, where Copilot can save its token when there's no keychain, is in a folder.
Antigravity's CLI keeps its sign-in in the computer's keychain, which TeamRun never reads; TeamRun asks the CLI whether it is signed in.
To list the person's own MCP servers, it reads Claude's `.claude.json` whole, Copilot's `mcp-config.json`, `settings.json` and the `.mcp.json` and `.github/mcp.json` files from a chat's folder up to its git root and in its plugins, and asks Codex's `config/read`.
These can hold secrets, such as a server's token, and `.claude.json` holds the person's account details and may hold Claude's own API key; TeamRun keeps only the servers' names.
With Claude's own MCP servers switched on, a chat also passes those servers' entries to Claude's program, with their variables filled in, and TeamRun still keeps only the names.
A read-only run, in a read-only mode, planning first, or an Explorer, starts with no team MCP servers and with the provider's own servers switched off where it can, and gets only the TeamRun tools their modules declare as reads; where the provider's own servers can't be switched off for a run, its own Plan or read-only mode is trusted with them, and fx, Muse Code and added ACP agents, which have neither, never run read-only.
Noldova Desktop starts every program TeamRun runs for a provider, and the Modules page lists it under TeamRun's running programs for as long as it runs.
TeamRun looks for newer versions of the tools it installs only as Noldova Desktop's Check for updates setting allows, and whenever the person chooses Check for updates or Check every provider again in the Providers tab: Claude Code's at `downloads.claude.ai`, Codex's at `releases.openai.com` and `api.github.com`, GitHub Copilot's at `api.github.com`, those three's, OpenCode's and Pi's when installed with npm at `registry.npmjs.org`, Antigravity's at Google's Antigravity CLI update feed, `antigravity-cli-auto-updater-974169037036.us-central1.run.app`, and an ACP agent's from the ACP registry at `cdn.agentclientprotocol.com`; nothing of the person's is sent.
At those times, and when the person installs or updates Codex in TeamRun, TeamRun also downloads the app server Codex publishes for the installed Codex's version, from its GitHub release at `api.github.com` and `github.com`, which hands the file to GitHub's release asset host, unless that Codex's own `codex app-server` already takes `--session-source`: with it, TeamRun's Codex chats stay out of the Codex app's recent chats.
With Only at start it looks once, at the first listing after TeamRun starts, and with Only when I ask only when asked; until Noldova Desktop says this device's choice, it counts the choice as the default, Automatic, so with either of the others it may still look at start-up before the choice arrives, until [noldova-com/desktop#96](https://github.com/noldova-com/desktop/issues/96) is fixed and pinned.
Cursor's and Grok's versions are pinned in TeamRun, so reading them sends nothing; installing or updating a tool, and opening the ACP agents dialog, reads its source when the person does it.
Codex's app-server stays running for each profile between turns until TeamRun stops; Claude Code, GitHub Copilot, Grok, OpenCode, Cursor, Antigravity, Pi and Muse Code run only while a turn, a model listing, a sign-in or a sign-in check needs them, so they show only then; an Antigravity model listing starts nothing.

When GitHub Copilot, Grok, OpenCode, Cursor or Antigravity doesn't offer the chosen model, the reply fails saying to open the teammate or the composer's model menu, refresh the models, and choose one.
The reply shows only that error, with no model button; Claude Code and Codex say it in their own words.
An OpenCode model listing also runs `opencode models --verbose`, and each model offers the `variants` it lists for that model, in its order, then OpenCode's `default`, with the first variant as its default effort, since OpenCode runs a newly chosen model at it; a model it doesn't list, or a run that can't start or fails, keeps the levels the session names.
TeamRun reads up to 16M characters of that list, far more than the 512K it keeps of other commands, since a signed-in list runs to about 1.3K characters a model.
A model with no levels, such as an OpenCode model with no variants or any Cursor model, offers no effort: unless one was chosen before, the composer shows no Effort menu and the teammate dialog's Effort field is disabled.
Over ACP each Cursor model is one fixed variant, and Cursor refuses any other.
The Teammates table marks a model missing from the provider's current list "Not offered right now" on a line under it, and marks nothing while the provider lists no models.
The teammate dialog marks a saved model "(not offered right now)" whenever the list it has doesn't name it, also while that list is empty or couldn't be read.
Grok lists only its built-in models, `grok-4.6` and `grok-4.5`, until it loads the provider's catalog, which its start waits on for 5 seconds and then keeps loading; when its first answer lists only those, TeamRun asks it for its catalog with `x.ai/models/list`, which waits up to 10 seconds more, as Grok's own `grok models` does, and TeamRun waits up to 15 seconds for its answer.
A list still of only those is taken as not yet loaded, so the Teammates table marks nothing, the composer says the list came back empty, and a turn on another model fails saying to try again.

### Codex

On Windows, Codex CLI before 0.163.0 can fail every command in its elevated sandbox with "setup refresh had errors" while the Codex app holds one of its runtime files open.
TeamRun stops such a turn at the first command that fails to start with that error, and says to close the Codex app, and to update Codex CLI when it is older than 0.163.0 or of an unknown version.
Before a turn, model listing, sign-in check, sign-in or fork on a profile's running app-server, TeamRun reads the Codex executable's path, size and modification time, which starts no program, and runs `codex --version` only when they changed since the app-server started or was last checked, or the last run failed at least the version timeout (20 seconds) ago.
When Codex CLI was updated since the app-server started, TeamRun starts a new app-server, and the old one stops once the turns and background tasks running on it end.
When TeamRun runs Codex through a launcher on the PATH rather than the executable in Codex's npm package, such as a Volta, pnpm or bun shim, an update may leave the launcher unchanged, and TeamRun keeps its app-servers until it restarts.
An update made while Codex is in use can leave Codex CLI half-installed on Windows, its package of the new version and its executable of the old one; Codex then refuses to start with "the CLI package version does not match its executable", and TeamRun fails the work saying to quit TeamRun and every other app using Codex, reinstall Codex CLI, then retry.

### GitHub Copilot

TeamRun runs GitHub Copilot CLI over ACP, as `copilot --acp --stdio --no-auto-update`, and needs a GitHub Copilot subscription.

1. Install the CLI with `npm install -g @github/copilot`, or another way GitHub's documentation gives.
   TeamRun finds `copilot` on the PATH or in `~/.local/bin`, and on Windows `copilot.exe` on the PATH or behind npm's `copilot.cmd`.
2. Sign in from the provider's row: Sign in opens a TeamRun terminal with `COPILOT_HOME` set to the provider's profile folder and runs `copilot login` there.
   TeamRun starts Copilot with the same `COPILOT_HOME`, and without `COPILOT_GITHUB_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN`, so the provider works as the folder's own sign-in, not as the token's.
3. Refresh the provider or the model list in TeamRun.
   TeamRun checks the sign-in by opening a Copilot session and closing it again, so it says "isn't signed in" until `copilot login` succeeds.

Copilot doesn't list its models over ACP, so TeamRun lists them from `copilot --headless --no-auto-update --stdio`, the server GitHub's Copilot SDK speaks to, started for the listing with the same environment and `COPILOT_HOME` and stopped after it.
TeamRun asks it `connect` and `auth.getStatus`, within the 60 s an agent's start-up may take, then opens a session with `session.create` and asks `session.model.list`, the list Copilot's own model picker offers, within the 2 minutes any other request may take, and deletes the session again with `session.delete`; it leaves out a model whose policy is `disabled`, and a model's effort levels are the ones it lists, in `supportedReasoningEfforts` or in `capabilities.supports.reasoning_effort`, none when it lists none, and its default level is the one it names in `defaultReasoningEffort`.
When that list is empty, TeamRun asks `session.quota.get`; on Copilot Free, whose plan includes only Auto, the composer's menu and the teammate dialog show Auto with Copilot's note that the plan "currently includes only Auto, which automatically selects the best available model for each task."
TeamRun keeps a signed-in list for each Copilot profile while it runs, so a window or dialog that asks again starts no server; "Refresh models", in the composer's menu and in the teammate dialog, drops it and lists again with `skipCache`, so a model turned on or off in the provider's Copilot settings, or a new plan, shows without a restart.
A listing that was already running when the refresh began still answers the requests that joined it, but TeamRun keeps only the refresh's answer, so a sign-out shows at once.
When that server fails or doesn't answer, as a CLI without `--headless` does, TeamRun lists over ACP and writes one line to its log saying the listing failed or timed out, without anything the server said.
When ACP lists no models either, the listing fails, and the composer's menu and the teammate dialog say the models could not be refreshed, with "Refresh models".
When it answers signed in with no models on any other plan, TeamRun keeps nothing and lists over ACP the same way, logging that the list came back empty; when ACP offers none either, the composer's menu and the teammate dialog say Copilot's model list came back empty, with "Refresh models" at the end of the menu's Model label and under the dialog's Model field.
Both notes also say that a changed plan shows only after a fresh sign-in, by running `copilot login` in a terminal and then "Refresh models": Copilot keeps answering with the plan its GitHub sign-in carries, so a refresh alone lists the old plan's models.
The model picker shows Auto, Copilot's own name for running with no model chosen, and the listed models; with no list it can read, it shows Auto and a note saying Copilot doesn't list its models, as for every other provider.
The Teammates table, the member strip and a Copilot reply's header name Auto or the model.
When the chosen model is missing from the list TeamRun keeps for the profile, as every model but Auto is on Copilot Free, TeamRun takes it that Copilot ran Auto, so the reply's header and the composer's line say so, for example "Auto, kimi-k3 not available"; with no list kept, they name the chosen model.
TeamRun starts Copilot with `--model` set to the chosen model, whose id must start with a letter or digit and use only letters, digits, `.`, `_`, `:`, `/` and `-`.
A known limit: someone who set a default model in Copilot's own settings gets that model, not Auto, and Copilot doesn't say which over ACP.
The effort picker offers the chosen model's levels, and for Auto, which lists none of its own, whether chosen as Copilot's default or as the Auto row Copilot lists, every level a listed model offers, from lowest to highest; TeamRun starts Copilot with `--reasoning-effort` set to the chosen level, so a new choice applies from the next turn, and leaves it out while no level is chosen.
`minimal` needs Copilot CLI 1.0.69 or later.
A chat resumes its Copilot session with `session/load`; when Copilot no longer has it, TeamRun starts a new session with the chat's history.

### Antigravity

TeamRun runs Google's Antigravity CLI as `agy acp`, as Google ships it, and works with 1.5.28 or newer.
It runs the person's own `agy`, the first on the PATH or else the one in the installer's default folder, `~/.local/bin/agy`, or `%LOCALAPPDATA%\agy\bin\agy.exe` on Windows, when that one's version is 1.5.28 or newer; otherwise it runs its own copy.
Install puts that copy in `providers/antigravity/<version>` in TeamRun's data folder, downloaded from Google's Antigravity CLI update feed and checked against the SHA-512 the feed lists; TeamRun re-signs or changes nothing in the program, on any platform.
A path set in the provider's Binary path comes before both.
A chat turn starts `agy acp --gemini-dir <profile>`, and any other launch, such as a title session, a sign-in check or a sign-in, with the profile's `.teamrun-hidden-home` instead; YOLO adds the CLI's `--dangerously-skip-permissions`.
The CLI keeps its sign-in in the computer's keychain, which TeamRun never reads: a sign-in check asks the CLI for `session/list`, which it answers when signed in and refuses with `-32000` when not.
Sign in asks the CLI for its Google sign-in, `oauth-personal`, which opens in the default browser; running `agy acp --login` in a terminal signs in too.
The CLI keeps one sign-in in the keychain, shared by every `--gemini-dir` and the person's own `agy`, as a probe on macOS showed, so TeamRun takes one Antigravity provider per computer and refuses a second with that reason; on Linux and Windows the same is assumed, not yet checked.
Sign out sends ACP's `logout`, and its confirmation says it signs the person's own `agy` out too; a model listing and a sign-in check never sign in.
Antigravity names its models only in a signed-in session, so TeamRun keeps the models each reply's new session names in the provider's profile, in `.teamrun-models.json`, and lists those, starting nothing.
Until the provider's first reply, the teammate dialog and the composer's menu say Antigravity's models aren't listed yet and use its own default; they list them at the next load after that reply, or on "Refresh models".
Its model, such as Gemini 4 Hydrogen, offers the CLI's thinking levels, Low, Medium, High and Extra, as its efforts.
Its modes are Default, Accept edits, Auto and Plan, the CLI's own, and TeamRun's YOLO, which starts the CLI with that flag and keeps the session in Default.
An `invoke_subagent` call shows as a sub-agent row, and the sub-agent's steps go under it; while two sub-agents run at once, a step stays in the main chat.

### Cursor

TeamRun runs Cursor's CLI as `cursor-agent acp`, and passes the chosen model when it starts it, with `--model`.
Install in Add provider's dialog puts a pinned build of Cursor's CLI, 2026.10.22-27dcf5f, in TeamRun's data folder, checked against the SHA-256 and size TeamRun recorded for it, since Cursor publishes none; a Cursor the person installed with Cursor's own install command comes first and updates by its own means.
Each Cursor provider has its own empty profile folder, which holds Cursor's configuration and data, apart from the person's own Cursor configuration.
Cursor in TeamRun also starts the MCP servers in your `~/.cursor/mcp.json`, `%USERPROFILE%\.cursor\mcp.json` on Windows, outside the profile: Cursor reads that file from the home folder whatever the profile, and Cursor CLI 2026.11.22-e9042b2 has no setting, flag or ACP option to skip it; the add hint says so too.
Whether those servers' tools ask through TeamRun's approval card is not yet checked.
Cursor signs in in a terminal: the provider's Sign in runs `cursor-agent login` for its profile, and Sign out runs `cursor-agent logout` there.
On macOS, Cursor keeps its sign-in in the login keychain, which every Cursor profile on the Mac shares, the person's own Cursor CLI too, so TeamRun takes one Cursor provider per Mac and refuses a second with that reason; its Sign out also signs the person's own Cursor CLI out, and its Sign in replaces the account that CLI uses, as the add hint, the sign-in message and Sign out's confirmation say there.
On Linux and Windows each profile keeps its own sign-in, in a file under `XDG_CONFIG_HOME` on Linux and `APPDATA` on Windows, which TeamRun points into the profile; the commands Cursor runs inherit it, so tools that keep their settings there, such as git's `~/.config/git/config` and gh's settings and sign-in on Linux, or gh's and npm's folders under `%APPDATA%` on Windows, don't find the person's own in a Cursor turn.
On macOS TeamRun changes neither.
The provider shows the version, plan and account that `cursor-agent about` reports.
A chat resumes its Cursor session in the chat's folder, and when Cursor no longer has it, the reply starts a new session and says so.
On a plan that doesn't include the chosen model, Cursor answers each message by asking to upgrade, and TeamRun shows that answer as the reply.
TeamRun turns off Cursor's update check and background update in the profile, and the profile's allow list names only the TeamRun tools the person approved; whether a repository's own `.cursor/cli.json` allow list also lets Cursor run commands or tools without asking is not yet checked.
Cursor offers Agent, Ask and Plan, and TeamRun adds Allow all, in which it allows each of Cursor's requests; in Plan, Cursor asks to approve its plan, and TeamRun shows the plan and its to-dos for the person to approve or to keep planning.
An API key is off too: TeamRun signs Cursor in only with its browser sign-in, and never reads, stores or passes a Cursor credential.
Cursor can't fork, compact its context, report plan usage, show sub-agents or use a team's MCP servers in TeamRun, since its ACP server offers none of them.

### fx

TeamRun runs fx as the person installed it, with fx's own install command, as `fx acp`, and installs nothing for it. fx shows the same way on every platform; its releases have no Windows build yet, so on Windows it stays not found until the person has one.
TeamRun finds fx on the `PATH`, in the folder `FX_INSTALL_DIR` names, or in `~/.local/bin`, and doesn't install it.
fx in TeamRun uses the person's own fx: its sign-in, settings, saved sessions and MCP servers, which fx keeps in `.fx` in the home folder.
TeamRun makes no profile for fx and passes it no `FX_HOME`, so the provider's folder is that `.fx`.
TeamRun takes one fx provider per computer, on every platform, and refuses a second with that reason.
It doesn't point `HOME` elsewhere for fx, since every command fx runs, such as git, gh, ssh and npm, would then lose the person's setup.
fx signs in in a terminal: the provider's Sign in runs `fx login`, which signs in the person's own fx.
Signed out, fx refuses to start a session, and TeamRun shows the provider signed out and asks for its Sign in.
In a TeamRun chat fx loads the MCP servers in the person's `~/.fx/mcp.json` while the provider's switch for its own servers is on, and a project's `.mcp.json` whenever the person approved it with `fx mcp approve`.
fx offers Auto, its default, which checks each action with an automatic safety review instead of asking, Ask, which asks before each change, and Full access, which runs every action without asking.
The models are those of the provider the person's fx uses, such as Vercel AI Gateway; TeamRun leaves fx's provider choice as the person's fx has it.
An API key is off: TeamRun leaves `AI_GATEWAY_API_KEY`, `VERCEL_` and `FX_` variables out of fx's processes, and never reads, stores or passes an fx credential.
When fx lists `/compact`, TeamRun can ask it to compact its context.
fx reports the result in its reply.
fx can't fork, report plan usage, show sub-agents or stop a background task in TeamRun, since its ACP server offers none of them.

### Muse Code

TeamRun runs the person's own Muse Code as `muse acp`, setting `MUSE_EXPERIMENTAL_ACP=on` for its own runs only, since the ACP server of older Muse Code versions stays closed without it; Muse Code 1.5.5 opens it either way.
TeamRun doesn't install Muse Code itself: Add provider shows Muse Code's own install command, and Add, in the Providers tab's add panel, or Install, in the provider's dialog, runs it in a terminal, as for OpenCode, Pi and fx; that run hasn't been checked with Muse Code's installer yet.
On macOS and Linux TeamRun runs Muse Code's launcher, `muse`, on the PATH or in `~/.local/bin`, since the launcher updates Muse Code and removes the binary it replaced.
On Windows, which can't start `muse.cmd` without a shell, TeamRun runs the binary that `.muse-version` names in `MUSE_INSTALL_DIR`, beside `muse.cmd` on the PATH or in `%LOCALAPPDATA%\Programs\muse`, reading `.muse-version` again at each start, and otherwise `muse.exe` on the PATH.
A Muse Code provider's profile is a config folder, `~/.config` by default; the person's own folder runs with their environment as it is, so Muse Code in TeamRun shares its settings and its sign-in with the person's own Muse Code.
TeamRun names any other folder to Muse Code with `XDG_CONFIG_HOME`, which moves the configuration of every program Muse Code runs that reads that variable too, such as `gh`.
On macOS, Muse Code keeps its sign-in in the login keychain, which every Muse Code profile on the Mac shares, the person's own Muse Code too, so TeamRun takes one Muse Code provider per Mac and refuses a second with that reason; its Sign out also signs the person's own Muse Code out.
The provider's Sign in runs `muse login` in a terminal, and Sign out runs `muse logout` there; TeamRun never reads what `muse login` keeps.
Muse Code's ACP server has no fork, sub-agents or background tasks, as a live check found, and ACP carries no plan usage, so TeamRun offers none of them for it, and each shows off.
Muse Code's ACP guide also lists read-only and plan modes, closing or deleting a session from the editor, audio prompts and ACP versions other than 1 as missing.

### Pi

TeamRun runs the person's own Pi as `pi --mode rpc` and reads its records through its own reader, which ends a record only at a line feed.
TeamRun installs nothing for Pi: Add provider's dialog shows Pi's install command for the person to run, Pi's own installer, `curl -fsSL https://pi.dev/install.sh | sh`, on Linux and macOS, which installs under the home folder without administrator rights, and `npm i -g @earendil-works/pi-coding-agent` on Windows.
Where Node.js is missing, Pi's installer offers to install it, which can run `sudo apt-get`; it ends by asking whether to start Pi now, and a yes keeps Pi running in the install terminal, so TeamRun adds the provider once the person quits it.
TeamRun finds `pi` on the PATH, and on Windows the script behind npm's `pi.cmd`, run with the `node.exe` beside the shim or on the PATH.
Pi 1.1.0 or later is needed, since TeamRun waits for Pi's `agent_settled`; an older Pi fails the sign-in check and the turn, naming both versions.
A Pi provider's profile is a Pi folder, `~/.pi/agent` by default, named to Pi by `PI_CODING_AGENT_DIR`, so Pi in TeamRun shares its settings, sign-ins, sessions and extensions with the person's own Pi.
The sign-in check runs `pi auth check --provider <provider> --json` for the provider that `defaultProvider` in the profile's `settings.json` names, or else the provider of the model Pi starts with, as `get_state` reports it, so a key in the environment counts; with neither, the provider shows signed out, saying to choose a model in Pi.
When Pi fails or doesn't answer `get_state` within the check's 30 seconds, the check shows an error with the reason, never signed out.
A model listing and that `get_state` run Pi with `--no-session --no-mcp --no-skills --no-context-files --no-prompt-templates --no-themes`, and a fork runs it with the same switches except `--no-session`.
So Pi's own MCP connects none of the person's servers, and no skills, prompt templates, themes or `AGENTS.md` and `CLAUDE.md` files load.
The person's extensions still load, since an extension can register the models the list shows, and an extension that connects servers itself can still do so.
Pi signs in in a terminal: the provider's Sign in runs plain `pi` there, the person types `/login` and then `/quit`, and TeamRun checks the sign-in when Pi quits or the terminal closes, as the terminal's hint and notice say.
Chats keep their sessions in Pi's own session folder; a chat resumes its session with `--session`, a fork starts Pi's `fork` at the next message, or `clone` after the last one.
The models are the ones Pi's `get_available_models` lists, named `<provider>/<model>`, with Pi's thinking levels for a reasoning model, leaving out those its `thinkingLevelMap` marks unsupported and adding `xhigh` and `max` where it maps them; Pi's current model is the default.
Pi brings back a session's last model and thinking level when it resumes it, so a kept or resumed chat set to Default gets the model and level a new Pi starts on, which TeamRun reads once from the first new Pi, or from one with no session when it has none.
Each reply reports Pi's tokens and cost, and the context Pi's `get_session_stats` reports; Compact runs Pi's `compact`, and images go to Pi with the message.
Approvals go through a small TeamRun extension, which TeamRun writes to its data folder and passes with `--extension`: in Ask first it asks before each tool but `read`, `grep`, `find` and `ls`, in Read only it refuses those other tools, and in Allow all it asks nothing.
Pi can't report plan usage, show sub-agents or run background tasks in TeamRun, since Pi has none of them; each shows off with that reason.
Pi's own MCP servers run as the person set them up in Pi, and TeamRun can't switch them; Ask asks before each of their tools, and Read only refuses them.
A team's MCP servers stay off in Pi chats: a Pi extension could add one for a chat, and TeamRun doesn't offer that yet; each shows off with that reason.

### Context compaction

Claude Code, Codex, GitHub Copilot, Grok and OpenCode compact their own context when it fills, and a reply shows each compaction as one step, such as "Codex compacted its context.", after the text written before it.
While a compaction runs, the reply's live status says "Compacting context…", in place of "Thinking…", until the compaction ends, fails or is stopped, then gives way to that step.
The status starts when Claude Code reports its `compacting` status, Codex starts its `contextCompaction` item, Pi sends `compaction_start`, or an ACP agent sends a `compaction_update` that is `in_progress` or Grok's `auto_compact_started`; an agent that reports only the end shows only the step.
TeamRun declares `session.compaction` to every ACP agent, so an agent that sends ACP's `compaction_update` shows its completed compactions too; each `compactionId` shows once, and one compaction reported both ways, as Grok can, shows once.
A turn whose context is full fails with a line that names the provider and asks for `/compact` and a retry.
A message whose text, without its mentions, is exactly `/compact`, with no files, asks each teammate who gets it to compact its resumed session instead of taking a prompt, so "@Codex /compact" compacts only Codex's.
When there is no session to resume, or the session can't be resumed, the reply says there's no session to compact, and nothing runs.

A local model server compacts nothing on its own, so TeamRun compacts a Local models teammate's session itself.
After a turn whose context leaves less room than 15% of the model's context length, or than the smaller of 16,000 tokens and a quarter of that length when that is more, TeamRun asks the model for a summary of the chat so far in a turn of its own, without tools.
The context length is the one the model server runs, else the one chosen for the teammate.
The summary turn gets the previous summary and the chat since it, not the `/compact` message itself.
The session then keeps its system message, with that summary in it, and its latest whole turns, up to the smaller of 20,000 tokens and a quarter of the context length, and the chat shows a line where the compaction happened, such as "Ada's session compacted by TeamRun · the summary covers the chat up to 6:38 PM · 6:40 PM", with "TeamRun's summary" under it to open the summary.
A compaction that fails shows a line that says why, and `/compact` answers with that line in its reply.
When the server reports no token counts, TeamRun counts four characters of the previous summary and the chat since it, with whole command outputs, as one token.
The next turn waits for the compaction to end unless it is stopped, and `/compact` runs it at once, ending as stopped when it is stopped.
Resetting, rewinding or deleting the chat stops a compaction that is still running, and so does closing TeamRun.
TeamRun compacts only for a provider marked as unable to compact on its own, so a provider not yet checked compacts nothing.
Claude Code on a model server whose context length is under 100,000 tokens is compacted the same way, since Claude Code takes no compaction point below that and never compacts there; Codex takes the server's context length and compacts on its own.
TeamRun can rewrite only a Local models session: for any other provider it can't change the tool's own session, so after the summary it ends that session, and the next turn starts a new one from TeamRun's summary and the messages after it, whole, with any reply that was still running when the summary was asked.
The line then says the next turn starts a new session.

| Provider | Reports a compaction with | Reports a full context with | Gets `/compact` as | Known from |
|---|---|---|---|---|
| Claude Code | its `compact_boundary` message | `prompt_too_long` | the prompt | its documents and types |
| Codex | its `contextCompaction` item | `contextWindowExceeded` | `thread/compact/start` for the thread | its source |
| GitHub Copilot | nothing over ACP | nothing over ACP | the prompt's only text, without the role and the chat's context | its documents |
| Grok | its `auto_compact_completed` update | a `context_length` retry that failed | the prompt's only text, without the role and the chat's context | its source |
| OpenCode | nothing over ACP: its summary comes as the reply's text | not captured | the prompt's only text, which its ACP server runs as its own `compact` command | its source and a capture, 1.19.4 |
| Cursor | nothing over ACP | nothing over ACP | nothing: the reply says Cursor can't compact its context | its ACP documents |
| fx | its reply's text | not captured | the prompt's only text when its session lists `compact`; otherwise the reply says it didn't list it | its source, 0.0.20 |
| Antigravity | its `compaction_update` | nothing documented | the prompt's only text when its session lists `compact`; otherwise the reply says it didn't list it | its documents and its old ACP server, 1.5.2; its CLI 1.5.28 lists `compact` too |

Only OpenCode's was seen live, on its free models with no sign-in (OpenCode 1.19.4): no signed-in provider was at hand, so no other manual `/compact` was recorded.

## The command line

The app's command line runs TeamRun's commands as `<app command> teamrun <command>`, and `--json` prints each one's result as JSON:

| Command | What it does |
|---|---|
| `list-projects` | Lists the projects: id, name and folder. |
| `open-folder <folder>` | Opens a folder as a project, or gives the project already open there; a relative folder is read from the current folder, a leading `~` is the home folder, and a folder that isn't there is refused. |
| `forget-project <projectId>` | Forgets a project and deletes its chats and their messages; the folder's files stay. |
| `list-chats [--project <id>]` | Lists the chats of every project and those without one, or of one project: id, title, teammates, whether a reply is running, and `archived` for an archived one. Under a chat it prints what a teammate's next reply there uses where that isn't its own: provider, model, effort, speed, context window and mode, with the ones set for that chat marked `in this chat`, and the model and effort its last or running reply really used where they differ. Each teammate's own settings and role stand once at the end. |
| `new-chat [<projectId>] [--title <title>] [--teammate <name>]` | Starts a chat in a project, or without a project in an empty folder of its own; `--teammate` chooses who answers in it, else the teammate used last does. |
| `rename-chat <chatId> <title…>` | Renames a chat. |
| `archive-chat <chatId> [--anyway]` | Archives a chat: it leaves the list of chats and nothing of it is deleted. A message to it or a question in it brings it back. While a reply, a question, a background task or a reminder is open in it, the command refuses and says which; with `--anyway` it archives the chat and that goes on. |
| `unarchive-chat <chatId>` | Takes a chat back from the archive. |
| `delete-chat <chatId>` | Deletes a chat and its messages. |
| `move-chat <chatId> <projectId>` | Moves a chat to another project. |
| `search <text…> [--limit <count>]` | Lists the chats whose title or messages hold the text, ignoring case, 20 at most by default and 100 at most, the latest active first, each with where the text is: in the title, or a message's number and the text around it. |
| `list-messages <chatId> [--before <sequence>] [--limit <count>]` | Lists a chat's latest messages, 20 by default, or those before a sequence number. Your own messages are by `User`; a message a teammate sent from another chat names the teammate and that chat. |
| `send <chatId> <text…> [--teammate <name>]` | Sends a message as the app does, with `@` mentions naming teammates, and prints the ids of the message and of the replies it started, without waiting for them. With no teammate named, the one who answers in that chat answers, with the provider, model and effort it has there; where no one does, it refuses and says how to name one: `@` in the text also adds the teammate to the chat, while `--teammate` takes only one who is already in it. `--kind`, `--provider`, `--model` and `--effort`, which chose them before, are refused with that reason. With `-` alone for the text, it reads the message from standard input, and refuses when that is a terminal. Run by a teammate in a chat, it sends as that teammate, as the next section says. |
| `cancel <chatId>` | Stops the chat's working replies, a hand-off's among them, and the helpers that work on after an ended reply, and names what it stopped, or says that none was working. A background command works on. |
| `rewind <chatId> <messageId> [--restore-files]` | Removes a message and every message after it, and says whether the provider's session continues from there or the next reply starts a fresh one; with `--restore-files`, it also puts back the files the removed replies changed, where their checkpoints allow, and says why when it can't. For a message sent into a running reply, it starts at the message that reply answers, or at the reply's start when no message asked for it. |
| `flag-for-person <line…> [--answer <text>]` | In a teammate's running turn, puts one line in front of the person, for something to decide or look at that can wait, with the answer it suggests, if any, and prints the flag's id. |
| `remove-flag <flagId>` | In a teammate's running turn, removes one of its own flags. |
| `list-approvals <chatId> [--pending]` | Lists the approvals of a chat that wait for an answer and every question it was asked, or only those that wait. |
| `list-providers` | Lists the providers, with their sign-in, plan usage and models. |
| `check-provider <providerId>` | Checks a provider's sign-in. |
| `add-provider <kind> <label>` | Adds a provider with a new profile folder in TeamRun's data folder, and prints its id; it signs in from TeamRun's window. Some kinds take one provider at most. |
| `remove-provider <providerId>` | Removes a provider and leaves its profile folder as it is; a teammate that answered with it can't answer until another provider is chosen for it. |
| `list-models <providerId>` | Lists a provider's models: id, name and efforts, and which is its default. |
| `live-check --provider <id> [--prompt <text>]` | Runs one reply of a provider end to end, at its default model, by a teammate it makes for the check, in a chat without a project, prints the reply, and deletes the chat, its folder and the teammate after; the prompt asks for the word PONG by default. It fails when the reply ends other than completed, and stops a reply that asks for an approval, which only the window answers. A chat it can't delete is named, for `delete-chat` to remove, and so is a teammate that stays, to delete in the window. Ctrl+C, `--timeout` or a runtime that goes away ends the command at once and leaves the reply running in the chat `Live check`: `list-chats` finds it, `cancel <chatId>` stops the reply and `delete-chat <chatId>` removes the chat; its teammate, `Live check` and a short id, is deleted in the window. |
| `own-settings` | In a teammate's running turn, prints the provider, model, effort, speed and mode it runs with, as the names a person sees, such as for a signature. |
| `list-teammates` | Lists the teammates, with the first line of each one's role, its provider and its signed-in account, model, effort, speed, mode and context window with the model's bounds, the chats where other ones are set, chats, whether it is answering now, and usage. |

No command answers an approval: only the person answers one, in the window.

### Teammates across chats

TeamRun starts each teammate's turn with `TEAMRUN_SENDER_TOKEN`, a random token it issues for that turn alone and revokes when the reply ends, whatever the provider, and their instructions say in a few lines how to reach other chats' teammates.
The command they name, `<app command> teamrun`, runs in the turn's shell in a development app and an installed one alike, on Windows, macOS and Linux: the turn's `PATH` leads with a folder TeamRun writes as it starts, `modules/teamrun/command` in the data directory, whose command runs the app's own program on the running app's data.
It holds a `sh` script, which Bash and other POSIX shells run, and on Windows a `.cmd` beside it, which PowerShell and `cmd.exe` run; the `.cmd` reads the app's paths from the turn's environment, so a folder whose name goes outside ASCII works there too.
WSL's shells aren't covered.
The instructions have teammates pipe a message into `send <chatId> -` from a quoted here-document or here-string, so no shell reads its quotes, `$`, `%` or `!`.
When the folder can't be written, the runtime's log says so, and the instructions leave the lines on other chats out.
`send` run from that process during the turn sends as that teammate: TeamRun reads the teammate and its chat from the token, never from ids the caller gives, marks the message with them, never as the person's, and starts the target chat's teammate at once, or after the reply running there.
A token that TeamRun didn't issue, or whose turn has ended, is refused; without the variable, `send` marks the message as from the command line, with its sender not checked, and TeamRun asks before it starts a teammate whose mode is above read-only.
Such a message starts only the teammates it addresses, by the rule of a reply's hand-off: `@` and the name at the start of the message or of a line, as in `@Alice and @Bob, please check this`.
A name inside a sentence only mentions its teammate, a name inside quotation marks, code or a line that begins with `>` names no one, and the teammate's own name starts no one.
When it addresses no one else, the teammate given with `--teammate` answers, or else the one who answers in that chat.
In a teammate's Organization chat, that teammate always answers.
When that is the sender, or no one answers there, the message is posted and no one starts.
In a chat from an earlier version, where a provider answered without a teammate, the teammate the person mentioned last there goes on, or else the one they used last, also when the chat wasn't opened since.
The teammate reads such a message as from the sender in that chat, named by the chat's current title and its id, and its instructions say to name a chat to the person by its title and keep the id for the command.
The answer comes back the same way, and a chain of such messages, with the hand-offs between them, stops at the Teammate hand-offs limit in Settings › TeamRun, from 0 to 100 and 4 by default, which bounds how deep work passes: a teammate woken when the work it sent ends stays at its own depth.
Teammates that keep sending each other work and waking for it stop at the Teammate turns limit, from 1 to 500 and 50 by default, the turns that follow one another from the person's message.

## Documentation site

TeamRun's documentation site, for people who use the app, is the private workspace `src/noldova.teamrun.docs`, served at teamrun.noldova.dev, with its staging at teamrun.staging.noldova.dev and its sandbox at teamrun.sandbox.noldova.dev.
Its header and footer are the UI kit's site header and footer for a documentation site, the header showing the latest released version of [CHANGELOG.md](CHANGELOG.md) and the kit's theme switch, saved under `noldova-theme` as on every Noldova site, and the footer the website's own, with X as its mark alone; below 48rem a bar under the header opens the menu of pages, apart from the header's own menu.
Around each page stands the UI kit's documentation shell, `nol-site-docs`, with the menu of pages, the search and "On this page"; the site gives it its pages from `src/app/models/docs-catalog.ts`.
The footer's Privacy link opens the site's own Website privacy page, `src/pages/website-privacy.md`, listed last under Reference, which says what the site keeps, counts and loads.
Its links to TeamRun's website, in the header, the footer and the pages, follow the stage the site is served at, through the UI kit's `SiteStageService`, so the sandbox and staging send a visitor to the website's sandbox and staging; its links to its own pages and to other sites are written as production writes them.
Each page is a Markdown file in `src/noldova.teamrun.docs/src/pages/`, listed in the menu's order in `src/app/models/docs-catalog.ts`; its Changelog, `src/pages/changelog.md`, holds each release's notes for people who use the app, newest first, and the website's Changelog link opens it.
A page kept off the site until it is ready waits in `src/noldova.teamrun.docs/drafts/`, outside the menu, the search and the build.
The site's marks come from `@noldova/brand`, pinned exactly in the workspace: before each build, `scripts/docs/docs-brand.ts` copies its favicon, SVG icon, 180 px touch icon, light and dark glyphs and wordmark into `src/noldova.teamrun.docs/_build/brand`, inside the workspace as Angular requires of a served folder, which the site serves as `brand/`, and stops naming the file when the package lacks one; the header draws the wordmark as a mask in the text's colour, so the one file serves both themes, and the tests check that each served mark is the package's file byte for byte.
The share image, `public/assets/teamrun-docs-social-<sha8>.png`, is drawn with the brand's glyph and wordmark, and its name carries the first 8 hexadecimal digits of its SHA-256, so a service that cached an earlier image fetches the new one; a new image takes a new name.
The site loads the UI kit's `styles/kit-without-symbol-font.css` rather than its whole Material Symbols font, and serves its own subset holding only the glyphs its pages and the kit's parts it imports draw, `public/assets/fonts/material-symbols-<sha8>.woff2`, built by the kit's `@noldova/ui.components.angular/symbols` tool and recorded in `public/assets/licenses/README.txt`; after adding an icon, `npm run symbols` in `src/noldova.teamrun.docs` builds it again.
`npm run build:docs` builds the static, prerendered site into `_build/docs/browser`, and `npm run test:docs` installs Playwright's headless Chromium, as the Angular tests do, runs its tests with coverage, checks their JSON report, `_build/docs-tests.json`, so that every spec file reported and no two tests share a name, checks that the subset matches its record and the icons the site draws, then opens every page the menu links and fails on a page that draws a glyph the subset lacks, loads another copy of the font, shows a link as text or links to a section the built site doesn't have; CI runs it in its "Docs site tests" job.
Each page must be served, read without scripts, with its own share tags, written when the build prerenders it: `og:title` and `twitter:title` equal to its title, `og:description` and `twitter:description` equal to its description, `og:url` its address on teamrun.noldova.dev, `og:type` `website`, `twitter:site` `@noldova`, and the large card, `twitter:card` `summary_large_image`, the same `og:image` and `twitter:image` on teamrun.noldova.dev with `og:image:width` 2400 and `og:image:height` 1260, and the same `og:image:alt` and `twitter:image:alt`; the image they name must be a 2400 × 1260 PNG in the built site.

The "Docs" workflow, `.github/workflows/docs.yml`, runs on each push to `main`, as the UI kit's does: it builds the site with the organization's shared `docs-image.yml`, at the `.github` repository's version its `uses:` line pins, whose image keeps no request log, running `npm-retry ci --no-audit --no-fund && npm run build:docs`, where the shared workflow's `npm-retry` runs `npm ci` again after a dropped connection, into the image `ghcr.io/noldova-com/teamrun-angular-docs`, tagged with the commit, then moves the image's `latest` label to it, which the sandbox follows.
The header shows the latest version [CHANGELOG.md](CHANGELOG.md) names as released at that commit.

The "Deploy" workflow, `.github/workflows/deploy.yml`, run on `main` with `staging` or `production` and a TeamRun release tag, such as `teamrun-0.0.10`, reads that release in noldova-com/downloads, takes the one teamrun commit its "Built from" line names, checks that `main` holds it, and takes the image tagged with the release tag.
The release's first staging deploy builds that image with the shared `docs-image.yml` at the release's commit, running `npm run set-version` with the tag's version before `npm run build:docs` unless the commit's `version.json` already names it, as the version PR's own commit does, so the header shows the release's version even where the commit's own image shows the one before it.
Staging's deploys run one at a time, so only one builds, and once staging's label has moved, its deploy tags the image `<tag>-approved`.
Production never builds: it takes only the image tagged `<tag>-approved`, and refuses a release staging hasn't approved.
It then waits on the `deploy-staging` or `deploy-production` environment, and moves that label to it, which staging or production follows; it refuses to run while the environment doesn't exist, since a run would create it unprotected:

```sh
gh workflow run deploy.yml -f environment=staging -f tag=teamrun-<version>
```

It runs on its own after each release: once Release TeamRun in noldova-com/releases has published, it sends this repository the `teamrun-released` repository dispatch with the release's tag, and "Deploy the release", `.github/workflows/deploy-release.yml`, runs "Deploy" for staging, then for production only once staging has passed, so the docs reach production with no step from anyone.
When that first deploy fails, starting "Deploy the release" by hand on `main` with the same tag, `gh workflow run deploy-release.yml -f tag=teamrun-<version>`, deploys staging and then production again.
Starting "Deploy" by hand, as above, moves one environment's label only, such as to deploy a release again or to move a label back.

The site counts visits to its production, teamrun.noldova.dev, with Cloudflare Web Analytics, which sets no cookie and stores nothing in the browser.
`VisitCounter`, started once as the app starts, adds Cloudflare's beacon, `https://static.cloudflareinsights.com/beacon.min.js`, to the page's head as a deferred script with the site's token, from the site's own script in the browser and on that host only: the prerendered pages hold no script of Cloudflare's, and staging, the sandbox and local runs load none.
The host, the beacon's address and the token, which every page that loads the beacon publishes, are `VisitCounterResources`' values, and Cloudflare's automatic setup, which would add the beacon itself, stays off for the site.

## Releases

Noldova builds, signs and publishes the official installers from this repository's source at one commit: it builds TeamRun's packages there, installs `app/` from those archives and packages the app, and publishes no package to a registry.
Anyone can build the app from the same source, as [Building from source](#building-from-source) and [Starting the app](#starting-the-app) say.
`npm run build` builds the packages, `@noldova/teamrun` and the TeamRun packages it depends on, `@noldova/teamrun.runtime`, `.core`, `.protocol`, `.providers`, `.services`, `.window` and `.cli`, and writes one archive per package under `src/` to `_packages/`, each holding `LICENSE`, the package's `license`, the version and the commit as its `gitHead`; it compares each archive with the files its package's own `scripts/build.ts` copies in, failing on any difference, and `npm run install:app` installs the app from those archives.
The version, which the root `version.json` holds, is set by a version pull request before the release: it runs `npm run set-version -- <version>` on `main`, and the release builds that pull request's merge commit, whose app manifest already names the version; the release sets no version itself and checks that the manifest's version is the one it releases.
Before that pull request, `npm run profile:opening` compares how fast chats open with the last release, as [Opening times before a release](#opening-times-before-a-release) says, and a clear slowdown holds the release like a bug.
Review every database step marked over 10 seconds before shipping.
The version pull request also retakes the docs screenshots, so the docs show the release's look: `npm run docs:shots` on a Linux test machine is the one command for all of them, light and dark.
It runs as the end-to-end job runs `test:e2e`, under `dbus-run-session` with an unlocked keyring, since its specs open the app's window and keep secrets, and it brings its own 2560×2000 screen under Xvfb, since a smaller one folds the docks the shots show and leaves no room for the taller window the Edit teammate shot needs.
It builds the packages, installs and builds the app, runs the window's docs-shot specs and the app's, which write every shot's light and dark files to `src/noldova.teamrun.docs/public/screenshots/`, and fails when a step fails or a picture there wasn't taken, naming each.
The two computer use shots, `computer-use-card` and `computer-use-page`, are the one exception: computer use runs on macOS only, so the Linux run says it leaves them out, and the same command on a macOS test machine takes those alone.
They show macOS's own icons and text smoothing, so they compare only between Macs with the same macOS version, and are retaken when what they show of TeamRun changed.
At its end it lists the pictures that differ from the ones in the last commit and puts old and new side by side in `_build/docs-shots/index.html`, which is looked at before the pull request merges; the pull request commits the changed ones, which `_build/docs-shots/new/` holds.
Every shot is at least as wide as the text column of a docs page, 46rem, which is 1472 pixels at the shots' double scale, so the pages show it with no empty side.
A whole window, or a page or dialog of the app that is wider than that, keeps its width, and the pages fit it to the column.
The two `DocsShot` fixtures, the window's and the app's, widen what they frame to that before the picture, so a spec sets no width for it.
A menu, a small dialog, tabs and the like keep a size of their own: `src/noldova.teamrun.docs/src/own-size-shots.json` names each with its reason, and the Docs shots check fails for a narrower picture without one.
A picture of chat rows or of a panel ends as far under the last thing it shows as it starts above the first, so it has no empty strip.
No text touches a picture's edge: the fixtures give a frame without a border of its own the space a chat's row has around it, and a picture of a chat stands on the chat's own background.
`npm run docs:shots:compare` makes that comparison alone, and `npm run docs:shots:compare -- <folder>` compares with another run's pictures in a folder instead.
Two runs on the same commit give the same bytes in every picture, and `npm run docs:shots -- --twice` proves it: it takes all of them twice, building again in between since the changed pictures make the first build stale, and fails on any difference.
The comparison allows none, so a picture that differs by chance is a fault in its spec, which is fixed there.
The browser smooths a rounded corner's edge by a shade differently when it redraws only a part of the window, so the app is started with `--disable-partial-raster` for its pictures, and the window's fixture draws the dark look once before the first one.
For that, the app's shots show the same date and time, seconds worked, temporary folder and chat id in every run, which `docs-words.ts` writes into the page right before each picture.
A spec whose picture shows an age or running seconds counts them from a fixed clock, or from a date that is always as far back.
The script uses Node.js's own modules alone, and writes the version in `version.json`, the root, `src/`, `app/` and window app `package.json` files, `src/noldova.teamrun/module.json` and both lockfiles, where it also renames the archives of this repository's packages, such as `noldova-teamrun.runtime-<version>.tgz`, and leaves other packages' pins alone.
In [CHANGELOG.md](CHANGELOG.md) it puts `## <version>` under the `## Unreleased` heading, which stays empty, and moves into it every entry under [changes/](changes/README.md), the file of its own each pull request adds, its sections in Added, Changed, Deprecated, Removed, Fixed and Security order, and deletes the files.
It refuses a version that isn't `major.minor.patch` or isn't newer than `version.json`'s, a release with no entry under `changes/`, an entry file it can't read as one, a line under `## Unreleased`, and a file that doesn't hold the current version where it expects it, before it writes anything.
For a release built from a commit that didn't name its version, `npm run set-version -- <version> <released commit>` names it on `main` afterwards and moves only the entry files that commit held, leaving later ones under `changes/`; matching is by file name, so an entry edited after the release still moves with it.
The build stamps the root `package.json`'s version on every package, and the release compares `app/package.json`'s with the version it builds; since `set-version` moves only the files that hold `version.json`'s version, the Version file check fails while any `package.json` it writes, or `src/noldova.teamrun/module.json`, holds another.
`npm run build`, and with it `npm test`'s Packages check, refuses a package under `src/` that isn't marked `"private": true` or that has a `publishConfig`, so no package can be published to a registry by mistake.

### Keys after an update on a Mac

`npm run check:update` shows whether an installed TeamRun still reads the keys and sign-ins it saved once it is updated to the new version, without a question from macOS:

```bash
npm run check:update -- <the last release's .pkg> <the new .pkg>
```

macOS gives a Keychain entry only to an app with the signature that made it, so only the signed and notarized packages can show this, and the check refuses any other.
It runs between signing and publishing a release that moves Electron or changes how the app is signed, on a Mac with Apple silicon and on an Intel Mac, and the release isn't published when it fails.
It starts the last release, saves a made-up key as the token for outside sessions, quits, puts the new app in the same place and starts it; the new app must accept that key, and refuse another one, within a minute.
Everything stays in a temporary folder that the check removes at the end, also when it fails or is stopped with Ctrl+C, once every program of the app in it has ended: both unpacked apps, the app's data and device folders, and a home folder with a Keychain of its own, so the Mac's own Keychain, its Applications folder and another TeamRun's data stay as they are.
The app opens its window meanwhile, so the Mac needs a signed-in desktop.

### Data after a release

Once a release is out, a pull request adds the data that release saves, which `UpdatesTests` opens with the version being built to show that an update keeps it.
That data can't exist before the release's commit does, so the Update data check asks for it only from the next release's version pull request on.

1. On a Linux machine, run `npm run update-data -- <released version>` in a checkout where `npm ci` ran.
   The command takes the one commit that the version's release in noldova-com/downloads names in its "Built from" line, as "Deploy" does, so a commit that only names the same version is never used.
   It fetches that commit into a temporary folder, puts this checkout's `UpdateDataMaker` into its tests, builds it and lets it fill a sample with a fake provider, so every release makes its own data with its own code.
   Only once the whole sample is packed does it replace the version's folder.
   One run at a time makes a version: if a run is stopped midway, the next one says where the old folder is and what to delete.
2. Commit the folder it writes, `src/noldova.teamrun.runtime/tests/data/updates/<version>/`, with the database packed as `teamrun.sqlite.gz`, the version and its commit in `release.json` and, in `contents.json`, everything that release itself read back from it.
   Keep the folders of 0.0.1, 0.0.10, 0.0.20 and the last two releases, since the check asks for the first three always and for the second of the last two until the next version pull request, and delete the folder of the release before them.
3. Run `npm run build`, since the new files make the build stale, then `npm test -- --filter UpdatesTests`: what the newest version reads from the data must be what `contents.json` says, and a second start must change nothing more.

The sample holds made-up names alone.
0.0.1 was built before this repository was public, from a commit it doesn't hold, so its data comes from the repository's first commit with TeamRun's source, which names version 0.0.1 and which the command holds.
Two things differ from the folder the release wrote: the paths it saved start with the temporary folder it ran in, which the test replaces with its own, and the `.git` folder of a chat without a project is left out, since Git can't commit one inside another repository.
A release whose data the newest version doesn't keep is a bug of the update and gets an issue; its folder is never changed to make the test pass.

`npm run build --silent -- --list-copies` builds nothing and prints one line per file the build copies into a package from outside its folder: the source's path from the repository's root, the package's name and the file's path in the package, separated by tabs and with `/` between folders, then a last line `end of copies`, which it prints even when nothing is copied.
It lists the root `LICENSE`, the package's `README.md`, the module files the TeamRun package ships, and every file a package's own `scripts/build.ts` names with `--inputs`.

[CHANGELOG.md](CHANGELOG.md) says what each version changed.
Alongside it, the version pull request adds the release's notes for people who use the app to the documentation site's Changelog, `src/noldova.teamrun.docs/src/pages/changelog.md`, newest first: `## <version>`, an italic date line, a one-line summary, then points that each start in bold.
They go in that pull request, since the docs tests require the page's top version to be the latest one CHANGELOG.md names as released; the website's Changelog link opens that page.

`desktop.supportedTargets` in `app/package.json`, the targets an official build calls supported, lists Linux x64 and arm64, Windows x64 and arm64, and macOS x64 and arm64.
The installed app checks `desktop.product.updateFeed` in `app/package.json`, `https://updates.teamrun.noldova.com/`, for updates.
Before an official release, a Windows x64 computer runs the end-to-end specs in its desktop session with `TEAMRUN_E2E_HIGH_CONTRAST=1`, which adds the real High Contrast check of `high-contrast.spec.ts`, after `install:app` and `build:app`.

## Checks

Every pull request into `main` must pass both checks before it merges.

| Check | What it verifies |
|---|---|
| Check / Linked issue | The organization's shared check, which `.github/workflows/require-linked-issue.yml` calls from its `check` job, named "Check": the PR description has a standalone `Issue: #N`, `Issue #N` or closing reference, such as `Closes #N`, that names an issue in this repository. |
| All targets | The shared build and test, with every target's job and the end-to-end test on each target, the Angular tests and app on every target with the merge of their parts, the docs site's tests, and the unsigned package passed. |

The "Module range" workflow, `.github/workflows/module-range.yml`, checks that TeamRun still builds and passes its tests with the newest Noldova Desktop that `src/noldova.teamrun/module.json` accepts.
It runs on each pull request into `main`, each night and by hand, through Noldova Desktop's shared `module-range.yml` at the Desktop version its `uses:` line pins.
That workflow moves every `@noldova/desktop.*` package to the newest version in the range and runs `npm run build`, which builds and type-checks the packages.
It then runs the runtime's package tests and the window's Angular specs: `npm test -- --filter @noldova/teamrun.runtime --filter noldova.teamrun.window/`.
The bottom of the range is the version the packages pin, which "Build and test" covers.
A failing nightly run opens or updates an issue, and the workflow isn't a required check.

The "Build and test" job calls the organization's shared `build-and-test.yml` workflow at the `.github` repository's version its `uses:` lines pin, which a pin PR moves, and runs each target in a job of its own, such as "Build and test / Windows x64": it builds and runs `npm test -- --skip-test-details --skip-coverage-details` with `NOLDOVA_SEPARATE_TEST=angular`, which leaves the Angular tests and coverage out.
On `main`, macOS x64, the slowest runner, runs its checks in 2 parts, jobs of their own side by side: "Build and test / macOS x64 (1 of 2)" runs `npm test -- --shard=1/2`, every check with half of the package tests, and part 2 the other half alone.
Each part keeps its tests' totals and coverage, `_build/package-part`, as an artifact, and "Merge the parts of macOS x64" takes both on Linux x64 and runs `npm run test:merge -- <folder> 2`, which builds the packages and checks the coverage of both together, and refuses coverage exclusions, as a whole run does.
Each part also keeps its commit, a hash of its uncommitted changes and of `src`'s untracked files, and the names of every package test it discovered and ran, and the merge fails unless both ran the commit that is checked out with the changes it has, and every test ran in exactly one part.
Its end-to-end jobs, one for each part of a target's tests, such as "End-to-end test (Windows x64, 1 of 5)", run the [end-to-end test](#end-to-end-test).
On every target, "<target> / Angular tests and app", from this repository's `.github/workflows/angular-tests.yml`, which "Build and test" calls once for each target, installs and builds, runs `npm run test:angular`, and then installs and builds the app.
It runs them in parts, jobs of their own side by side: macOS x64 in 4, macOS arm64 and Windows arm64 in 3, and Linux x64, Linux arm64 and Windows x64 in 2.
The shared workflow's own "Separate test" job is skipped, by its `separate-test-elsewhere` input, so "All targets" requires these jobs itself.
Part 1, such as "macOS x64 / Angular tests and app, 1 of 4", runs `npm run test:angular -- --shard=1/4`, which also runs the Failure screenshots check, and installs and builds the app; each later part, such as "macOS x64 / Angular tests, 2 of 4", runs only its share of the Angular tests.
Each part keeps its blob report, `_build/angular-blob.json`, as the artifact `angular-blob-<target>-<part>` for a day, which a re-run of that part replaces, so "Re-run failed jobs" merges the re-run part with the parts that passed before, and "<target> / Angular tests' parts merged", on the same kind of runner, or on a macOS arm64 one for macOS x64, whose own runners take about three times as long for it, starts when that target's own parts have passed, whatever the other targets still run, takes every part's report and runs `npm run test:angular -- --merge <folder>`, which merges the parts' tests and coverage and checks the coverage thresholds `src/angular.json` gives, as a whole run does.
When a part's machine loses its network as the report is uploaded, the part waits up to 10 minutes and uploads it once more.
If the download fails, the merge job downloads all reports once more into a fresh folder.
It fails if the second download fails or if any expected report is missing or empty.
"Docs site tests" installs and builds on Linux x64, then runs `npm run test:docs`, which builds the [documentation site](#documentation-site) and runs its tests, their report check and the built-site check; the site is static and the same on every system, so it runs on Linux only, and when its tests fail it keeps their report, `_build/docs-tests.json`, and the failed specs' screenshots as its artifact `docs-tests-<attempt>` for 14 days.
The jobs run side by side, so the run takes about the longest of them, not their sum.
`NOLDOVA_SEPARATE_TEST` takes `angular` or nothing, and `npm test` refuses any other value before it runs a check.
Each job runs on the GitHub-hosted runner its target's `runs-on-*` output names, from the organization's shared `versions.yml` workflow, which the `.github` repository's README explains under "Shared settings".

Every pull request run, a draft's too, runs Linux x64, Windows x64 and macOS arm64, and every push to `main` adds Linux arm64, Windows arm64 and macOS x64, on GitHub's hosted ARM runners for the ARM64 targets.
Each run's concurrency group is the workflow and the pull request's number or the ref, and a pull request's newer run cancels an older one.
Each long step of the Angular tests and app job has its own time limit, about twice its slowest time, so a step that runs out fails with its name, and the job's limit only backs them up; each of the shared workflow's jobs has one limit, 55 minutes, which its `timeout-minutes` input sets.
The unsigned package job never signs and gets no secret; only an official build signs.

A target's job in the shared workflow builds the packages with `npm run build`, which first installs the dependencies, the Angular project's among them, with `npm ci`, and runs every check but the Angular tests with `npm test`.
With the organization's `pipelines` tool, `@noldova/tools.pipelines.github` 0.0.29, it checks that the toolchain is the Node.js and npm `versions.yml` names, 26.14.0 with 11.21.3, that `.gitattributes` holds `* text=auto eol=lf`, that every tracked text file uses LF line endings and ends with exactly one newline, and, after the tests, that they left every tracked file unchanged.
The Angular tests and app job checks the toolchain itself and installs the dependencies with `npm ci`, which `npm run install:root` runs through `scripts/installs/root-install.ts --with-scripts`, which only leaves out `--ignore-scripts`, whether or not the root has `node_modules`, again after a stalled read or a reset connection as the build's root install does, before `npm run build`.
Every install takes its packages, Noldova Desktop's and the modules' among them, from npm's public registry; while the repository is private, `versions.yml` also points the `@noldova-com` scope at GitHub's registry with the run's token, which the shared jobs' `packages: read` permission allows and which no TeamRun package uses.
The shared jobs keep Playwright's Chromium headless shell between runs with `actions/cache`, keyed by the runner and the `playwright-core` versions the lockfiles lock, so the Angular tests' `playwright install --only-shell chromium` downloads it only on a miss; the Angular tests and app job downloads it on every run, as before.
Every npm the job runs, Noldova Desktop's `npm ci` of the app's Angular project among them, has `npm_config_ignore_scripts` set, so no package's install script runs.
None of the packages with install scripts needs one: esbuild, `@parcel/watcher`, lmdb and msgpackr-extract load the binary of their platform's optional package, fsevents and node-pty load the binaries their packages ship, and `@parcel/watcher`'s script builds only when asked to build from source.
The builds and the tests use what the two installs installed: `npm run build`, and `npm test`'s Angular tests, fail when the Angular project isn't installed, or was installed before the root's `package-lock.json` last changed.
The Node.js and npm versions the jobs check are the ones the root `package.json` pins in `engines` and `packageManager`.

`npm run build` first runs `npm ci --ignore-scripts --no-audit --no-fund` in the root when the root has no `node_modules`, as on a fresh checkout, which `scripts/installs/root-install.ts` does, running it again when npm's log shows a read that stalled, a connection that was reset or one that went idle (`error code ETIMEDOUT` or `ECONNRESET` with `error syscall read` or `error network aborted`, or `error code EIDLETIMEOUT`), which npm doesn't retry: after printing npm's last requests, up to three more times, 5, 30, then 60 seconds after the run before, and no more once the next run would start more than 10 minutes after the first, which it then says; it fails at once on any other error; it then compares the root's `node_modules` with `package-lock.json`, as the paragraph below says; it then builds and installs the packages, and nothing for the tests: it compiles each package under `src/` with `tsc`, after the packages it depends on, into `_build/packages/<folder name>`, packs it with `npm pack` into `_packages/` and installs it from there: it writes the archive's files into the package's folder in the root's `node_modules` itself.
npm ends without an error when the download or the unpacking of an optional package fails, or when its `engines` refuse this Node.js or npm, and leaves that package out, such as the program of Claude Code or Codex for the machine's own system, which the tests start.
So the root install, `npm run build`'s and `npm run install:root`'s alike, looks in `node_modules` for every optional package `package-lock.json` locks for this system, processor and C library, and passes over those only a package for another system needs.
When one is missing, it names it, prints the lines of npm's log about it and runs `npm ci` once more; when it is still missing, the install fails, naming it.
`npm run build` makes that comparison too when the root already has `node_modules`, as in a release, whose shared workflow runs `npm ci` itself.
`npm run install:app` runs its `npm ci` in `app/` the same way: it runs again after the same network errors, with the same pauses and limit, and makes that comparison for `app/node_modules` and `app/package-lock.json`.
The build runs no `npm install`: one at the root reads and writes the whole tree, the `src/` workspace's packages among them, and asks the registry about the packages' peers, so it took minutes on a slow disk and waited whenever the registry did.
Packages that don't depend on each other compile at the same time, as many at once as the machine's processors, each as soon as the packages it depends on are packed and installed, so `cli` and `window` compile beside `core`, `providers` and `runtime`.
Each package is packed and installed as soon as it has compiled, into a folder and an archive no other package writes, so its install and archive are the same as when the packages built one after another.
It prints each package's line, `built` or `reused`, as it finishes, so the lines come in the order the packages finish; when one package fails, it starts no other package, lets those already compiling finish, and fails with the first failure, which names its package.
Before it compiles a package, it holds each dependency and peer dependency the package asks for, such as the runtime part's Noldova Desktop packages, against the one copy the root's `node_modules` holds, so one the root lacks, or holds at another version, fails the build, naming it, except an optional peer the root lacks.
It also fails, naming the field, when a package's `package.json` has a `bin`, `optionalDependencies`, `bundleDependencies` or an install script, none of which the build's own install handles, while npm reads them where the app installs the package.
It replaces the package's whole installed folder, so no file an earlier build left stays there, and tries the removal again when another program briefly holds a file, as a virus scanner on Windows does.
It takes out of the root's `node_modules` a TeamRun package the checkout no longer has, and leaves every other package and the workspaces' links as they are; an archive an earlier build left in `_packages/` that isn't current is packed again before it is installed.
Before it builds anything, when the Angular project in `src/` is installed, it runs the Angular cdk copies check: `npm ls @angular/cdk --all --json --long --workspace src`, run in the root, must list one installed folder, whether hoisted to the root's `node_modules`, nested under a package or under `src/node_modules`, and the build fails, naming every copy's version and folder, when it lists more, or none.
The UI kit pins `@angular/cdk` exactly, so a version of its own in `src/package.json` that differs from the kit's makes npm nest a second copy under the kit without any warning, and the kit's overlays and focus handling would run from one copy and the app's from the other.
`npm test`'s Angular cdk copy rules check, among the checks that build, runs that check on small trees of `package.json` files in a temporary folder, laid out as the root's install lays out its `src/` workspace and installing nothing: it passes one shared copy at the root, and fails a copy of another version under the kit, a second copy of the same version, a copy of the Angular project's own in `src/node_modules`, no copy, a root `package.json` npm can't read and an npm that prints no list, with the output it expects for each.
The checks that read syntax trees, such as Concept files, parse each file with TypeScript's parser, `ts.createSourceFile` in `scripts/structure/syntax-tree.reader.ts`, in their own process, reading its syntax only, with no types.
`npm test` runs the checks that read in a Node process of its own, `scripts/reading-stage.ts`, which writes one result for each to `_build/reading-checks.json` and exits before the checks that build start: Node keeps the memory the syntax trees took until its process exits, and `npm test` would otherwise carry it through the build, the package tests and the Angular tests.
Its output goes to `npm test`'s and to `_build/reading-checks.log`; `npm test` stops it after 5 minutes, and when it is stopped, ends with an exit code other than 0 or on a signal, or ends without a result for each check, every one of them fails, the line after its output says which, with its exit code or signal, and the checks that build don't run.
A filtered run, and `npm test -- documents`, still run them in `npm test`'s own process.
The Dependency pins check holds a shipped package's peer dependencies, as it holds its dependencies, at the root `package.json`'s pins and the root lockfile's versions, which the build's install no longer compares.
A peer on one of the packages Noldova Desktop shares with every module, its own, context's and the kit's, may instead take a range of the one form `>=<lowest> <first refused>`, ending at the next minor below 1.0, or the next major from 1.0, that includes the pin of the project that installs it, the root's, or `src/`'s for the window part, and that project's lockfile then locks that pin.
Angular stays at one exact version until Noldova Desktop takes a range on a window part's Angular peers.
A module declaration under `src/`, `module.json`, must name `noldovaDesktop` in that form, from a version to the next minor below 1.0, or the next major from 1.0, and every TeamRun package's peers on Noldova Desktop's packages must take that same range.
The Type-only packages check, among the checks that read, fails when the app's lockfile has a package that `app/package.json` names in `desktop.packaging.typeOnlyPeers` as anything but a peer, since the app would then ship it: `@anthropic-ai/sdk`, whose types the providers use and whose code nothing loads.
The OnPush strategies check, among the checks that read, fails on any `changeDetection` key whose value isn't `ChangeDetectionStrategy.Eager` in a `.ts` or `.mts` file the repository holds, naming its file and line, as ui-components' own check does: OnPush is every component's default since Angular 22, so a component leaves the strategy out, and writes one only to choose Eager, with the reason.
It fails, too, when it finds no such file.
The Pre-install imports check, among the checks that read, follows the imports of `scripts/set-version.ts` and `scripts/installs/root-install.ts`, which run before `npm ci`, through every file of their own they import, statically, by re-export or dynamically, and fails on any import that isn't a `node:` module or one of their own files, naming the file, the module and the entry point, and on a file it can't read.
The Update data check, among the checks that read, fails when `src/noldova.teamrun.runtime/tests/data/updates/` misses the contents or the database of 0.0.1, 0.0.10, 0.0.20 or the release before the newest one in `CHANGELOG.md`, naming the release and the command that makes it, as [Releases](#releases) says.
The Version file check, among the checks that read, fails when a file that `set-version` writes, `src/noldova.teamrun/module.json` or a `package.json`, the root's, `src/`'s, `app/`'s or the window app's, holds another version than the root `version.json`, naming the file, and fails, naming the file, when any of them is missing, isn't JSON or holds no version string.
It holds the TeamRun packages a package under `src/` names at `__VERSION__`, which the build stamps, and those `app/package.json` names at the root `package.json`'s version, which `npm run install:app` installs from the build.
It also fails when a shipped package lists one of the packages Noldova Desktop shares with every module, its own, context's and the kit's, among its dependencies rather than its peer dependencies, since Noldova Desktop's build refuses an app whose module brings a second copy of one.
A test imports what the package exports by the package's name, and the package's internal files by their path under `src/`; in the compiled tests that path leads to the installed package, so a test and the package share one copy of each file.
A test of an internal file also imports by path the exported classes it hands to that file's members, since TypeScript holds the package's declaration of a class and its source as two types.
It stamps the root `package.json`'s version into each package's manifest, and its `teamrun.protocolVersion`, which it requires, into the `__PROTOCOL_VERSION__` placeholder of a package's compiled `resources.js`.
It copies the root `LICENSE` into each package, with the package's own `README.md` and `module.json` when it has them.
It rebuilds only what changed since the last build, counting both versions as inputs, and says which packages it built and which it reused.
A package that takes `@angular/core` as a peer dependency, the window part, is an Angular package: its own `scripts/build.ts` compiles it with the Angular compiler of the project in `src/`, in partial compilation mode, as Noldova Desktop's window build needs, and ships its `src/api` declarations.
The TeamRun packages it depends on are the ones the build installs at the root, which the Angular project, as the root's workspace, loads too, and it counts `src/package.json` and `src/tsconfig.json` among the package's inputs.
It counts those installed packages among the package's outputs, so an install that removed them, such as `npm ci` after a build, leaves the package stale and the next build installs them again.
`npm test` runs the same build as its Packages check, which reuses what is current.
Its Same archives check, after the Packages check, builds `@noldova/teamrun.cli` and `@noldova/teamrun.window` again, at the same time, though they are current, and fails unless each packs the same archive as before, byte for byte by its sha512, and every other package is reused, which `@noldova/teamrun` is only when the archives of the two it depends on are the same; a failure names the package and both hashes.
So every target shows that a package built in a different order packs the same archive as one the build reused.
Its Copy list check, after the Packages check, runs `npm run build --silent -- --list-copies` and fails unless the output ends with `end of copies` after at least one line, and every line before it holds three fields separated by tabs: a source that is in the repository, the name of a package under `src/`, and a path in the package, both paths relative with `/` between folders.
Each listed file must also be in that package's archive in `_packages/`, byte for byte the same as its source.
Its Package tests and coverage check fails when a package's build is missing or stale; otherwise it compiles each package's tests into `_build/tests/<folder name>`, reusing those that are current, and runs every package's tests through `scripts/checks/package-test-entry.ts`, which drives `@noldova/context.testing`'s test runner, in as many processes at once as the machine has cores, at most 4, or as `NOLDOVA_TEST_SHARDS` says.
Each process takes the next test file not yet taken by creating its marker in `_build/test-claims/`, so every file runs once, in one process.
The processes take the files with the most seconds in `src/package-test-times.json` first, so no long file is left for the end, and each prints a file that took 5 seconds or more with its time; measure the longest ones again from a run's log when the parts' times drift apart.
A process takes test files for up to a fifth of the 10-minute limit, 120 seconds, given in `NOLDOVA_TEST_CLAIMING_MILLISECONDS`, and after its first file takes none once that time has passed; when a file not run alone is still untaken, its result then says it stopped taking them, and a new process takes its place, so no process runs much longer than that share and its last file, however slow the machine.
A file its package lists in `noldova.isolatedTests` instead runs alone, in a process of its own, as [Global mocks](#global-mocks) says: before its place starts processes that take test files, each place runs the next listed file not yet run, until none is left, and the processes skip the listed files, so the listed files share the places' time rather than adding a place of their own; the check then merges the processes' totals, skipped tests and failed tests into `_build/`.
Such a process loads its one file alone, not every package's test files, so it spends no time finding tests it won't run.
The tests of a file run one at a time, each within 30 seconds, or 75 seconds for a test in the `ProcessListing` category, which waits on real process listings: two listings of up to 30 seconds each, as a stop on Windows runs, and its setup and grace, or, for a tree ended through context's process tree, its lister's start, which context 0.0.20 waits up to 45 seconds for, and the end, which those tests limit to 10 seconds.
A test in the `SystemTool` category, which runs a real tool of the system, such as macOS's stand-in Git, which runs `xcrun` and took up to 11 seconds on its first call on loaded macOS x64 runners, has 60 seconds, two of the product's own 30-second limits for one Git call: a call that hangs fails on the product's answer rather than the test's limit, with room for the test's other calls, and a core spec checks that the category's limit still covers two Git calls.
When one exceeds its limit, its process stops there, counts the tests it took and didn't start as unreached and fails.
The entry gives a running test its limit in `NOLDOVA_TEST_BUDGET`, and a providers spec checks that the longer limit still covers two listings and the stop grace, so raising the listing timeout alone fails.
The run fails too when its process doesn't exit within a second of the last test, naming the resources the tests left open, with each program still open and the test that started it, and the check stops a run that doesn't end within 10 minutes, such as one a test blocks without awaiting.
When a test process ends before writing its result, or the check stops it at its limit, the check says how it ended, its exit code or its signal, and which test was running or last ended in which process, as each process writes each test it starts and ends to its own `_build/test-progress-<n>.txt`.
When a test process fails though every test it ran passed, such as one that left a program open, the check names it once all processes have ended, with its exit code and what it left open, which the process writes to its own `_build/test-unclosed-<n>.txt`.
It does so when another process is stopped at its limit too, and `--rerun-failed`, which runs only failed tests again, doesn't make up for such a process, so the check stays failed.
A process that finds every test file already taken says that it ran none, and doesn't fail for it.
A process that fails before its first test prints the whole error, with its stack, code and cause, and when Node couldn't load a module while the process was finding its test files, the error names that module's address.
Its Angular tests and coverage check installs the browser the Angular tests run in, with Playwright, and runs the Angular project's specs with `ng test`, Vitest in a headless Chromium, and writes the full output to `_build/angular-tests.log`.
Before each run it clears `node_modules/.vite` and gives the run a key of its own in `NOLDOVA_PRE_BUNDLE_RUN`, and a plugin in the Vitest config sets the cache folder of the tests' project to `node_modules/.vite/<key>`, so Vitest pre-bundles under `node_modules/.vite/<key>/vitest/` and a process left from an earlier run that still writes its pre-bundle can't write into this run's.
It's a plugin because Angular's builder makes the tests' project from the config's plugins, `test`, `optimizeDeps` and `resolve` only, so a top-level `cacheDir` never reaches it.
`ng test` run by hand, without the key, keeps Vitest's own folder, `src/node_modules/.vite/vitest/`, under the Angular project's own `package.json`.
`src/vitest.config.mts` sets `test.api.port` to a port the system gives as free, from `scripts/angular/free-test-ports.ts`, because Vitest's browser server otherwise takes 63315, which Windows can reserve; a reserved port is refused, not in use, so listening fails with `EACCES` and Vite doesn't move on to the next port, and Vitest ignores port 0, so it can't ask the system for a free port itself.
`FreeTestPorts` listens on port 0, and keeps the port it gets only when the next one is free too, since the browser server takes the next port; otherwise it asks again, up to 20 times.
It never takes 65533 or 65534 as the first of the two, so no test server listens on 65534: Windows gives local ports one after another, and when it finds 65534 in use it goes on to 65535 and refuses that connection with `ERR_NO_BUFFER_SPACE`, which stopped the tests' first page once ([#3442](https://github.com/noldova-com/teamrun/issues/3442)).
Its tests listen on real ports and replace only the port the system gave with 65533 or 65534, so they show the pair it gives, those two refused and a failure to listen it passes on; a next port in use, refused or past the last one, the 20 tries running out and a probe with no port aren't shown.
A port the system gives is never one it reserves, and each run gets its own, so two runs on one machine, the docs tests' run among them, or a server left from an earlier run, no longer push the test page off a fixed port; the docs config and the Failure screenshots check's own config take their ports the same way.
It also sets `test.api.host` to 127.0.0.1, which Angular's builder gives the browser project too, so both servers listen there and the test page loads from `http://127.0.0.1` on the browser server's port, with no name for the browser to resolve, as `src/noldova.teamrun.window/tests/test-server-address.spec.ts` checks; the Failure screenshots check's own config sets the same host.
On `localhost` the servers listened on `[::1]` alone, the address Node takes first for that name on Windows, as a Windows test machine showed, and on GitHub's Windows runners a spec file at times failed to load with "Failed to fetch dynamically imported module"; which address the browser had tried isn't recorded.
A plugin of the same config, `scripts/angular/kept-connections.ts`, keeps both servers' idle connections for 10 minutes, past any gap between a run's requests, where Node's default is 5 seconds, as `src/noldova.teamrun.window/tests/test-server-connections.spec.ts` checks on the server the test page loads from; the docs config loads it too, checked by a spec of the same name under `src/noldova.teamrun.docs/tests`.
With the default, the server closed most of the browser's connections between spec files, and the browser opened new ones: a whole Angular run on the Windows test machine opened 84, the server closing 60 of them about 5 s after their last request, where it now opens 30, all at the page's start.
On Windows 11 each new connection takes a random local port, which at times fails, and a spec file importing the module it was for then failed to import (#460).
Chromium closes a connection it has used after 5 minutes idle, so the server never closes one first.
At the browser's first request for one of the dependencies Vite pre-bundled for it, under the Vitest cache's `deps/`, the run records each pre-bundled file's size and SHA-256 in `_build/angular-pre-bundle.json`, then parses each script; one with a parse error fails every request for a pre-bundled file at once, naming that file, so no spec runs on a broken pre-bundle.
Each check writes one line to the run's output, with the folder, its file count and the scripts parsed; a folder or a record it can't read or write is logged in one line and lets the requests through, so a file-system error never fails a run.
Each spec file's code is compared as Angular's builder served it and as Vite's transforms leave it: one whose transformed code imports a relative module the served code doesn't fails at once, naming both codes' size and SHA-256 and keeping both in `_build/angular-spec-transforms/`, and at the end of the run the check records each spec file's two digests in that folder's `record.json` and writes one line with their count; a file it can't write is logged and never fails a run.
When the Angular tests fail in one of their parts, whether that job builds the app or not, it keeps the dependencies Vitest pre-bundled for the browser, `node_modules/.vite`, that record, `_build/angular-spec-transforms/`, the Angular tests' own output, `_build/angular-tests.log`, and the failed specs' screenshots, `src/.vitest/attachments/`, as its artifact `angular-pre-bundle-<target>-<part>-<attempt>` for 14 days, the part and the run attempt making each name its own, so a pre-bundle the browser refused can be read and set beside what the run found at its first request.
When a spec test fails, Vitest saves a screenshot of the page under `src/.vitest/attachments/failure-screenshots/<spec file>/`, named after the browser and then the test's full name, so it starts with `chromium-`.
When a test may run again, as with `NOLDOVA_TEST_RETRY=1`, the name also ends with `-<repeat>-<retry>`, so each try keeps its own screenshot.
A name past the 255 bytes a file name may take on macOS, Linux and Windows would fail with `ENAMETOOLONG` and lose the screenshot, and a shorter one of about 200 bytes still makes a path in the artifact too long to unpack on Windows, so `src/vitest.config.mts`, the documentation site's `vitest.config.mts` and the Failure screenshots check's fixture put the kit's `ShortScreenshotNames.screenshot`, from `@noldova/ui.components.angular/testing/node`, in place of Vitest's own screenshot command, `__vitest_screenshot`.
It cuts every name longer than its cut form, 121 bytes for a `.png`, to its first 100 bytes, never inside a character, with a hyphen, the first 16 hexadecimal digits of the full name's SHA-256 hash and the same extension, so the artifact's paths stay short enough to unpack anywhere, and prints `Screenshot of "<long file name>": <path>` in the run's output, so the test's full name stays beside the screenshot; a shorter name stays as it is.
Vitest then copies each screenshot to the attachments folder's root under a SHA-1 of its path, which the artifact keeps as well.
The command keeps Vitest's own timing, right after the failed test and before its `afterEach` hooks clean the page up, and does what Vitest's does after the name: the Playwright provider's `__vitest_takeScreenshot` takes the screenshot.
Two checks guard it, since it leans on two of Vitest's internal command names:
- The Failure screenshots check, `scripts/checks/failure-screenshot-check.ts`, which runs before the Angular tests, runs Vitest's browser mode on `src/noldova.teamrun.window/tests/fixtures/failure-screenshot/` with the Angular project's Vitest, whose one test fails with a title past 255 bytes, and fails unless the run saves one screenshot under the cut name in the `failure-screenshots/` folder, leaving Vitest's SHA-1 copy aside, and prints the long name beside its path, so it catches a Vitest that no longer sends its failure screenshot through `__vitest_screenshot`; its attachments go to `_build/failure-screenshot-check/`, under the repository, since Vitest saves a screenshot only inside the folders its server may serve.
  A fixture run that ran no test, as when its browser page can't open, fails with that reason rather than a missing screenshot.
  It runs first, after installing the Angular tests' browser itself, so its fixture's browser starts before the Angular tests' run loads the machine: once, on a GitHub-hosted Windows runner, a fixture started just after that run couldn't open its page, with `net::ERR_NO_BUFFER_SPACE`, Windows' error for running short of socket buffers or ports, and which of them ran short isn't measured.
  On Windows, a failed check also prints the machine's TCP connections by state from `netstat -an`, so a recurrence brings its numbers.
- `src/noldova.teamrun.window/tests/short-screenshot-names.spec.ts` fails if `__vitest_screenshot` or `__vitest_takeScreenshot` is renamed, or if `__vitest_takeScreenshot` stops giving back the image and its path.

Neither catches a change in what Vitest's own `__vitest_screenshot` does before or after calling the provider, such as a new option, so a Vitest update means comparing its `packages/browser/src/node/commands/screenshot.ts` with the kit's command, ui-components' `src/noldova.ui.components.angular/src/testing/node/short-screenshot-names.ts`.

When a test page doesn't connect to Vitest within `browser.connectTimeout`, 60 seconds by default, Vitest fails the run saying only `Failed to connect to the browser session "<id>" [<project>] within the timeout.`, so `src/vitest.config.mts` adds `scripts/angular/browser-session-diagnostics.ts`, which follows each session Vitest opens from the moment its page is made.
For a session that times out it logs, headed by the first step it missed, connecting or becoming ready, when its page was made, reached `domcontentloaded` and `load`, connected and became ready, or that it never did, the first 40 requests it was still loading, with a count of the rest, and the last 40 of its failed requests, console messages and page errors, with every `token=` value masked, since the tester's WebSocket address carries the run's API token and Chromium logs a failed WebSocket with its address.
The first failed request, console error or page error stays in the report even after 40 later messages, with the same masking.
Vitest receives its original opening promise, and a failure in page observation, logging or cleanup cannot replace the session error or stop the readiness callbacks.
Once a session has connected and is ready, or its opening ends otherwise, it stops listening to the page and keeps nothing more, so Playwright stops sending that page's requests and messages and a passing run logs nothing.
It leans on Vitest's internal `_browserSessions`, with its `createSession` and its sessions' `connected` and `ready`, and on the Playwright provider's `pages`, so a Vitest update means comparing its `packages/vitest/src/node/browser/sessions.ts` and `packages/browser-playwright/src/playwright.ts` with it; a run that keeps no `_browserSessions` logs that the diagnostics are off.

A test page whose main thread freezes runs nothing more, so its test never reaches its own time limit and the run waits until the job's limit, which prints only the results of the files that ended (#605).
So `src/noldova.teamrun.window/tests/running-tests.setup.ts` tells the Vitest process, through two browser commands that `src/vitest.config.mts` gives `scripts/angular/running-tests.ts`, when each test starts and ends, and Node keeps the time, where the frozen page can't stop it.
A test still running 60 s after it started is logged with its full name, file first, and then what its page did when asked to evaluate `true`: answered, so the test waits on something that never came; didn't answer within 10 s, so the page's main thread is busy or frozen; or failed, so the run has lost the page.
One that ends while its page is asked is logged as slow, not stuck.
The page probe only reports what it finds.
During the window's Angular tests, `scripts/angular/angular-activity.ts` writes one JSON object about every second to `_build/angular-activity.jsonl`.
Each records the UTC time, the Node timer's lateness, the largest page timer delay reported since the last sample, free memory in MiB, the percentage of processor time in use across the machine and the last count of Chromium browser and helper processes.
The count comes from the test browser's own process list through Playwright and is null if no answer arrived in the interval.
The largest page delay keeps the reporting test ID and its sample even if that test has already ended.
The active tests give their file and test ID, how long they have run and how long since the page last reported, in milliseconds.
Each page checks its timer every 250 ms.
The recorder observes requests and cancellations through the page's frame APIs without requesting frames itself.
It reports about once a second and at the end of the test, with the timer's greatest lateness, the number of requested frames that came, the longest frame wait including a pending one, and the names and elapsed times of outstanding browser commands.
The record leaves out command arguments and page content.
A passing run prints only the largest heartbeat delay and lowest free memory from this record.
On failure the log also shows the samples around the failing test, and the Angular job keeps the file with its other failure artifacts.
If the process exits before the run ends, the log shows the last five samples available.
These measurements leave all test limits unchanged.
`scripts/angular/test-hang-guard.ts` watches each file from Node in the window's Angular tests, in each part and in the docs site's Angular tests.
After two minutes without progress in a file, it names the file and the current test or hook when known, then fails the run even if other files are still running.
It also watches for silence before the first file and between files, and stops when the last file finishes, before coverage reporting.

The spec files that run in one browser session share its page's pointer, which stays where the last test left it, and whatever the next test draws under it shows its hover colours (#1501).
So `src/noldova.teamrun.window/tests/pointer-away.setup.ts` moves the pointer off the page before every test, and `pointer-away.setup.spec.ts` beside it fails when a test starts with the pointer over the page.

They share its focus too: a test that walks out of its page by Tab, or removes a frame that had the focus, leaves the browser without a focused document, and the next test's first Tab can then go past the specs' frame instead of into it (#1990).
So `src/noldova.teamrun.window/tests/page-focus.setup.ts` gives the frame the focus before every test, and `page-focus.setup.spec.ts` beside it fails when a test's first Tab doesn't reach its button.
After a mouse click the browser no longer counts a focus set by a script as the keyboard's, and draws no `:focus-visible` for it, also in the tests and spec files after that one (#2531).
So the same setup presses Shift before every test, and the same spec fails when a script's focus isn't counted as the keyboard's at a test's start.

A test that runs out of its time isn't stopped: the step it was at goes on, and so do the steps after it, in the next test's page, where the rest of a typed text came out as a key's name (#3073).
So `src/noldova.teamrun.window/tests/leftover-actions.setup.ts` lets a test end only once the user action it sent has ended, and after one that ran out of its time, or ended with an action still running, refuses further ones until the next test starts; `leftover-actions.setup.spec.ts` beside it fails when a timed-out test's typing or its next key reaches the next test.
A leftover step that first waits for something else, such as a timer, and acts once the next test has started, still reaches that test.
A suite's own `beforeAll` or `afterAll` that sends a user action works after a test that ended in time, and is refused too right after one that didn't, since the page can't tell the two apart.
It leans on Vitest's internal `__vitest_browser_runner__.commands.triggerCommand` and on its names of the user actions, so a Vitest update means comparing its `packages/browser-playwright/src/commands` with them.
`userEvent.type` asks the browser twice for each key, `userEvent.fill` once for the whole text, so a test that doesn't check the keys themselves fills its fields.

The package tests also check that everyday use reads no large table whole, so TeamRun stays as fast on a database of years as on a new one.
`DailyPathsTests` starts TeamRun on a small database, opens, scrolls, searches, sends, streams and deletes, records each SQL statement those steps run, and asks SQLite for its plan with `EXPLAIN QUERY PLAN`.
It fails on a statement that reads all of `messages`, `messageText`, `__changes`, `approvals`, `backgroundTasks`, `chatWakes`, `pages`, `pageVersions` or `runOutputs`, through an index or not, and names the step, the table and the statement.
Its `SMALL` list holds statements that use a specific index over a small subset of rows, such as open replies.
`WHOLE` allows the command-line `teamrun search` to read all index text for a short phrase so it misses no older messages.
The window tests exercise plain and spaced phrases, including a short word that cannot use trigrams.
Message searches use a descending integer rowid cursor and a batch limit, with FTS5 phrase constraints when possible.
A second test runs the clean-up that moves older data into its smaller form, and allows its questions about `__changes` and `pageVersions` only with a bound on the rows each reads.
The plan check also exercises the title cursor and the lookup of matching messages by rowid.
It checks the cursor cast in the SQL because a floating-point bound can make FTS5 revisit earlier rows without changing the reported plan.

Its Script tests check runs every `*.test.ts` file under `scripts/` and under a package's own `scripts/` folder with Node.js's own test runner, `node --test`: they cover the [profile readers](#profiling), whose output no run of the build or the tests shows, the [opening comparison](#opening-times-before-a-release)'s options, times, table and choice of release, which only a run before a release shows, the [update check](#keys-after-an-update-on-a-mac)'s options and its reading of a signature, for the same reason, the app install's lockfile comparison, whose refusals no passing install shows, `lock:app`'s release of moved pins, which only a pin move shows, the build's choice of archives to install, with the real `tsc` and `npm`, which only an archive left from an earlier build or a package the run hasn't reached shows, the root install's and the app install's further `npm ci` runs after a stalled read or a reset connection, their pauses and their 10-minute bound, which only a stalling or resetting registry shows, the build's schedule, whose limit and failure paths no passing build shows, the pre-bundle and spec transform checks, the Angular tests' parts and their merge, the Failure screenshots check, the browser session diagnostics, whose log only a page that never connects shows, the running-test report, whose log only a test still running after 60 s shows, the list of the programs a package test process still has open after its tests, which names each one and the test that started it and which only a program left open shows, the test server's connection keeper, the free test port pair, the OnPush strategies check, the Pre-install imports check, the Version file check, the Copy list check, the Pages boundary check and the other checks that read syntax trees, whose refusals no passing run shows, the syntax tree reader they share, the process the checks that read run in, whose failure no passing run shows, the pre-bundle run's own folder, which a single run can't tell from a shared one, the JSON field reader the scripts share, whose refusals no passing run shows, the list of outside packages that have a newer version, which only its own command shows, and the docs site's copy of the brand's marks, whose refusal no passing build shows, while the rest of the repository's scripts have no tests of their own, since the build and the test run prove them.
Its Script types check type-checks `scripts/profile/` as a project of its own, `scripts/profile/tsconfig.json`, which adds the browser's types that Playwright's types and the code the harness runs in the page need, and `scripts/live/` as another, `scripts/live/tsconfig.json`, which adds them for the types of TeamRun's packages its Antigravity check imports, whose MCP SDK names the browser's `HeadersInit`; the other scripts keep Node.js's types alone.
`npm test` runs the checks that only read the repository's files first, from Documents to Update data.
When one of them fails, it stops there, before the checks that build, compile or run tests, and names the ones it didn't run; the later checks run past each other's failures.

"All targets" also runs on every push to `main`.

`npm test -- documents` runs only the document checks, `npm test -- angular`, which `npm run test:angular` runs, only the Failure screenshots check and the Angular tests and coverage, and `npm run format:documents` puts each sentence of the Markdown documents on its own line.
`npm test -- --shard=<part>/<parts>`, with 2 to 8 parts, runs one part of the whole run: part 1 runs every check with its share of the package tests, and a later part its share alone.
The package tests' files are shared out by the seconds in `src/package-test-times.json`, longest first, each to the part with the least time so far, and a file it doesn't name counts as 0.025 seconds for each of its tests; part 1 gets 90 seconds less, the time of its other checks shared by the test processes; the last part runs the files that run alone.
A part checks no coverage: it keeps, in `_build/package-part/`, the different coverage entries of each file and a hash of the file, so the merge measures the same files.
`npm test -- angular --shard=<part>/<parts>`, with 2 to 8 parts, runs one part of the Angular tests: it hands each spec file, longest first, to the part with the least time so far, by the seconds in `src/angular-spec-times.json`, part 1 starting with 260 seconds for installing and building the app in its job, about 65 seconds of a part that runs four spec files at once, runs the part's files with the `part` configuration of `src/angular.json`, which keeps coverage, leaves out its thresholds and writes the blob report `_build/angular-blob.json`, and records the part's totals without the files the other parts run; only part 1 runs the Failure screenshots check.
That file holds the spec files that take 5 seconds or more, each with its average over the targets, and a file it doesn't name counts by its size, at 10 seconds for each 100,000 bytes, since most of them are short; the part's log says how many of its files count so.
When the parts' times drift apart, `npm run angular-times` writes the file again: with the GitHub CLI signed in, it takes each spec file's time from the test reports of `main`'s last three successful runs, which GitHub keeps for a day, and changes nothing when one is missing.
A run of the window tests, a merged one included, lists each passed test that took 7 seconds or more of the usual limit of 15, or the same share of a limit of its own, slowest for its limit first: in the log and, in CI, in the job's summary and as a warning on the run.
The list never fails the run, since a slow machine alone can fill it; a test that stays on it needs less to draw or a split, not a longer limit.
In CI a part runs four spec files at once, and three on Windows arm64, where waits failed with four: `angular-tests.yml` sets `VITEST_MAX_WORKERS`, since a spec file often waits for the next frame, and Vitest alone runs one fewer than the machine has processors.
`npm test -- angular --merge <folder>` merges the blob reports anywhere under the folder with Vitest's `--merge-reports` and `src/vitest.merge.config.mts`, and checks the merged run as a whole one: every spec file's result, the coverage thresholds and reporters `src/angular.json` gives, and the totals.
A part's coverage also lists the files it never loaded, which Vitest reads from their source rather than from the Angular build, so their statements and functions don't line up with another part's entries for the same file; before the merge, `scripts/angular/loaded-part-coverage.ts` leaves out such an entry wherever another part loaded the file, and keeps them where no part did, so such a file still counts as not covered.
`npm test -- --filter <text>` runs the checks that read whose titles hold the text, such as `--filter Concept` for Concept files and Concept folders, then the package tests that `@noldova/context.testing` selects by the text and the Angular specs whose paths hold it.
The Flake proof's `filter` splits on spaces, so there a title with a space is selected by one of its words.
A common word selects checks that read too: `names`, `files` or `values` runs Bucket names, Interface names, Concept files or Enum values beside the tests it selects.
`npm test`'s Reading check filters check, among the checks that read, checks that a filtered run selects from the same checks that read as the full run, and runs that selection over stand-in checks.
`--repeat <count>` runs the selection that many times and stops at the first failure, and `--rerun-failed` runs failed tests once more and records those that pass in `_build/flaky-tests.json`.
`--skip-test-details` leaves passing tests out of the package tests' report, and `--skip-coverage-details` leaves fully covered files out of their coverage table; failures, skips, incomplete files and the totals stay, and the shared build-and-test workflow passes both.
On GitHub's hosted Windows x64 runner the package tests also start a small PowerShell every 15 seconds while they run, to find why one there sometimes doesn't start (#1385).
One that isn't ready after 10 seconds gets a record in the job's log: the time since those tests started and the UTC time, its threads' stacks as module and function names only, the busiest processes by name, and whether Defender scans; a second record says when it came back, with the load read at that moment.
Every 5 seconds the watch also asks a lasting PowerShell of its own for the PowerShells the tests started, and records each that has been running for 15 seconds or more once: its age, its processor time and its threads' stacks.
It leaves out TeamRun's lasting sessions, which read their commands from standard input, and says when Windows doesn't list the PowerShells within 10 seconds.
At the end one line says how many of the watch's own got ready, and their median and longest time.
A reading that a tool couldn't take says so, and never shows as zero.
The watch makes no dump, downloads nothing, reads the stacks of three of its own and four of the tests' PowerShells a run at most, names 40 of the tests' at most, and ends with the tests.

### End-to-end test

The shared workflow runs the end-to-end test in a job of its own on each target the targets' jobs run, named such as "End-to-end test (Windows x64)", beside them, so a pull request's checks take no longer: Linux x64, Windows x64 and macOS arm64 for a pull request, and Linux arm64, Windows arm64 and macOS x64 too for a push to `main`.
`end-to-end-shards` splits each target's end-to-end test into parts, jobs of their own side by side, such as "End-to-end test (Windows x64, 1 of 5)", so that each part has about 10 minutes of tests or less, with the installs and builds before them on top: Linux in 3, Windows x64 in 5, Windows arm64 in 6, macOS arm64 in 3 for a pull request and 4 on `main`, whose runs add the docs shots' specs, and macOS x64, whose runner is the slowest, in 7.
A pull request runs only its own targets, so the expression names only those for it, since a target the end-to-end test doesn't run on would fail "Plan the parts".
Each part runs `npm run test:e2e -- --shard=<part>/<parts>`, which hands each spec file, longest first, to the part with the least time so far, by the seconds in `src/noldova.teamrun/tests/e2e/spec-times.json`.
Those are each file's median in `main`'s runs on each system and architecture, named as Node.js names them, such as `darwin-x64`, since macOS x64 takes about twice as long as macOS arm64, and some specs far longer on one system than on another; a spec that a system skips has 0 there.
A file with no time there, such as a new one, counts by its size, at the seconds for each byte the timed files take, and the part's log names it.
When the parts' times drift apart, `npm run end-to-end-times` writes the file again: with the GitHub CLI signed in, it reads the times from the logs of the end-to-end jobs of `main`'s last three successful runs, and changes nothing when one can't be read or a run lacks a target or a part.
Each part's job also builds the packages and the app, about 2 minutes on Linux, 2 to 3 on Windows, 3 on macOS arm64 and 5 on macOS x64.
A pull request's end-to-end job leaves out the docs-shots specs in `tests/e2e/docs-shots/`, which a push to `main` runs.
A pull request that changes one of them, an end-to-end fixture, their configuration or a picture in `src/noldova.teamrun.docs/public/screenshots/` also starts the `docs-shots.yml` workflow, which runs them once on Linux x64, Windows x64 and macOS arm64 with `npm run test:e2e:docs-shots` and saves no pictures.
It uses the shared Flake proof workflow, with `display` on Linux alone, so Windows and macOS keep the runner's own screen, as in the end-to-end job: some specs passed on a larger screen and failed there.
GitHub doesn't start that workflow for any other pull request, so it can't be a required check; read its result beside the others before merging.
`end-to-end-targets` takes the same list as `targets` through the YAML anchor `targets`, so a target added there is tested end to end too.
It builds the packages as a target's job does, then runs `npm run install:app && npm run build:app`, which the `end-to-end-prepare` input names; `build:app` downloads Electron's binary.
On Windows it also runs `npm run bundle:app`, since reading thousands of small files is most of an app's start there; a package that can't be bundled fails the job, and Linux and macOS test the separate files.
It then runs `npm run test:e2e`, on Linux under Xvfb with a session bus of its own, an unlocked keyring and a tray host, and on Windows and macOS in the runner's own desktop session, and stops the test three minutes before the job's 55 minutes run out, so its report is still kept.
On Linux the tray host owns `org.kde.StatusNotifierWatcher` and `org.freedesktop.Notifications` on that bus, as a Linux desktop with a tray does, so the app keeps running in the tray when its window closes; the tray test in `browser-restore.spec.ts` runs there rather than skips, and fails when the app finds no tray host.
`npm run test:e2e` runs `scripts/end-to-end-test.ts`, which first type-checks the specs and fixtures in `src/noldova.teamrun/tests/e2e/` with its own `tsconfig.json`, as strict as the app's code, then runs the specs with Playwright's test runner, from the Angular project's `playwright`, and writes its report to `_build/e2e/`, which a failed job keeps as the artifact `end-to-end-report-<target>-<attempt>`, such as `end-to-end-report-windows-x64-1`, for the days `versions.yml` keeps a run's artifacts.
Each spec starts the built app from `app/` with Electron, with a data folder, a device folder and a home folder of its own, and quits it through the app's command line.
A test may run five minutes, and the whole run 35, so a run that hangs ends well before the job's stop, which only kills the processes and names nothing.
On Linux the fixture starts the app with `--password-store=gnome-libsecret`, so a spec that keeps a secret, such as `github-sign-in.spec.ts`, needs an unlocked keyring on its session bus.
It also starts the app with `--open-sites-without-sandbox` there, because Playwright starts an Electron app with the engine's sandbox off, and the app opens sites only while it is on.
A Linux machine with no desktop session of its own, such as a test machine, has none, and under `xvfb-run` alone such a spec fails with "This computer couldn't keep the sign-in" (#1108).
Run the specs there as the end-to-end job does, on a session bus of their own with `gnome-keyring` unlocked on a new empty keyring in a temporary folder, which needs Xvfb, `xauth`, `dbus-daemon`, `gdbus` and `gnome-keyring-daemon`:

```bash
K=$(mktemp -d) && mkdir -p "$K/data/keyrings" && mkdir -m 700 "$K/control" && printf login > "$K/data/keyrings/default" && export K
npm run build && npm run install:app && npm run build:app
xvfb-run -a -s "-screen 0 1920x1080x24" dbus-run-session -- sh -c 'echo | XDG_DATA_HOME="$K/data" gnome-keyring-daemon --foreground --unlock \
  --components=secrets --control-directory="$K/control" >/dev/null & keyring=$!; gdbus wait --session --timeout 30 org.freedesktop.secrets \
  || { kill $keyring; exit 1; }; status=0; npm run test:e2e -- <filter> || status=$?; kill $keyring; wait; exit $status'
```

Each test writes its file, title and line to `_build/e2e/started-test.txt` as it starts and removes it once it ends, and once the run ends, a reporter of the run's own, `fixtures/leftovers-reporter.ts`, names the test it finds there, "The run ended while a test was still running", since a worker blocked in a test can't tell Playwright which test it runs, so Playwright names none.
Each command a fixture runs and waits for, such as git, `ps` or the app's command line, has a limit, 60 seconds unless it names its own, after which it is killed and the test fails naming the command and its limit, since a fixture that waits on a command blocks its worker, where the test's own timeout can't end it.
Playwright starts Electron as the leader of a process group of its own on Linux and macOS, which a worker killed in a test outlives, so the fixture records each app it starts in `_build/e2e/launched-apps/` until the app exits, and that reporter kills the group of each app still running that it recorded, and names it; on Windows the worker's process tree holds the app, and Playwright and the job kill the tree.
Each test attaches every file in the app's `logs` folder, such as `runtime.errors.log`, where the runtime records a main process it refused, and the previous start's `main.previous.log`, beside the Codex double's and the ACP registry double's logs; a failed test also prints them.
When a test ends, the fixture closes the app and fails the test unless the app exited with code 0, naming the code or the signal it ended with.
A spec whose tests all begin from the same chats makes them once: a worker fixture runs an app that prepares them and keeps its work folder as a `SavedWork`, and the `savedWork` option gives each test's app its own copy of it at the same path, as `history-jumps.spec.ts` does.
On each start it loads `tests/e2e/fixtures/crash-recorder.ts` with `-r`, which has Electron write a crash file into the test's temporary folder when one of the app's processes crashes, also at the end of its quit.
The fixture prints and attaches what `CrashDump` reads from that file as `crashes.txt`: the error code, the place in the program, the memory address, and the places in modules on the crashed thread's stack from its stack pointer on, as a module's name and an offset.
When the stack pointer lies outside the stack in the file, it lists that stack from its start and says that all of it may be leftovers of earlier calls.
For a place in Electron's program, the symbols that Electron publishes with each release, such as `electron-v45.8.2-win32-x64-symbols.zip`, give the function's name.
On Windows, the fixture's clean-up ends Electron's crash handler, which names the temporary folder, instead of waiting for it, once the app has ended.
On macOS and Windows, Electron's crash handler keeps the app's error output open while a program the app started still runs, and Playwright waits for that output, so the fixture lets go of it 200 ms after the app has exited at the latest.
The crash file itself is never attached and goes with the temporary folder, since it holds parts of the process's memory, on Windows and macOS its environment variables and on Windows also the computer's name, and this repository's artifacts are public ([#1753](https://github.com/noldova-com/teamrun/issues/1753)).
A test that leaves the app's runtime running with programs under it, such as one that ends while a reply still runs, fails, and the fixture names and ends what was left; such a test stops the work first, with `ChatDocks.quitAsync`.
The fixture gives the runtime 30 seconds after the app ended, as `ChatDocks.quitAsync` does, since Noldova Desktop allows it 28 for a stop; the wait ends as soon as the runtime has no programs left.
On Windows, where listing the processes takes about half a second, the clean-up of the temporary folder first looks whether the runtime still runs a program, and the fixture lists and waits for its programs only then.
A runtime left alone doesn't fail a test: when a test closes the app before it reached the runtime it started, that runtime stops by itself after about 20 seconds.
Each start maps every `.test` name to `127.0.0.1` with Chromium's `--host-resolver-rules`, so a spec can use a `.test` name that resolves to this computer; no other spec uses one.
Each start also turns off Chromium's random local port for each new connection on Windows, `--disable-features=TcpPortRandomizationWin`, as Playwright does in the Chromium it launches: a connect with such a port at times fails with `ERR_NO_BUFFER_SPACE`, so a page on a site on this computer showed Chromium's error page instead ([#450](https://github.com/noldova-com/teamrun/issues/450), noldova-com/desktop#315).
A spec that reads a folder the app changes at the same time, such as its data folder, reads it with `fixtures/live-folder.ts`, folder by folder: Node.js's own recursive read fails as a whole when a folder it listed is gone before it reads that one.
A folder that is gone holds nothing; one that Windows refuses with `EPERM`, as it does while a folder is being removed, counts as gone only when its parent no longer lists it, and any other error fails the spec.
In a spec that sets `test.use({ isAppTraced: true })`, now `computer-use.spec.ts`, the fixture records a Playwright trace of each start of the app, with screenshots and DOM snapshots; after a failed test it keeps the running app's trace as `trace.zip` in the test's folder under `_build/e2e/results/`, so the artifact holds it, and after a passed test it drops it.
A trace ends with its app, so for a test that quit or restarted the app only the last start's trace is kept, and an app that crashed or exited on its own before the test ended keeps no trace.
`npx playwright show-trace trace.zip` opens it.
With every spec traced, the job's test step took 3:03 in one run, past the 1:25 to 2:49 of main's 10 runs before it, so a spec turns tracing on only while it needs a timeline.
After a failed test on Linux and macOS the fixture first prints and attaches `machine.txt`: the load averages, the free memory, the swap and the ten busiest programs, each with its processor share and time, its age, its memory and its name, without its arguments or folder; on Linux only the first word of the name, since npm puts its arguments into it.
So a test that failed on a machine that became slow shows what took the machine, and a program's age tells one an earlier test left running from one of the machine's own.
macOS gives a program's processor share over the last minute at most, and Linux over the program's whole life.
Reading it stops after 10 seconds, and a listing that failed says why in its place.
On a GitHub-hosted Mac, `fixtures/machine-reporter.ts` also writes the same state every 30 seconds into `_build/e2e/machine-over-time.txt`, so the run's artifact shows what took the machine before the first test failed.
There, when Playwright still waits for an app's start after 60 seconds, the fixture records once per run, in `_build/e2e/hanging-start/`, what the start waits for, while it still hangs ([#2437](https://github.com/noldova-com/teamrun/issues/2437)).
`processes.txt` has the state of Electron and of the system services that a start can need, `stacks.txt` what `spindump` says each of them waits for, and `system-log.txt` their last five minutes in the system log, with the kernel's lines about the graphics card.
`window-server-threads.txt` has the threads of macOS's window server with each one's processor time.
`reports.txt` lists the reports macOS keeps in `/Library/Logs/DiagnosticReports`, and has the text of those about the graphics card and the window server.
A log or a reports file over 16 MB keeps its newest lines and starts with a line that says it was cut.
The entries of all other programs are cut out of the first three files and not in the threads' list, though a line in the system log can still name another program of that Mac, and so can a report's name.
Each reading is stopped after 85 seconds, and its file then keeps what came until then.
The start's limit stays as it is, the test doesn't wait for the recording, and what couldn't be read says why in its file and in the job's log.
When the recording shows that macOS's window server is stuck, each later start in the run first takes a new sample, and only when that one shows it too, the test fails at once instead of waiting for its start's limit.
Stuck means that the window server's main thread waits for the graphics card to take a command in every sample of both, at the same place, and that its processor time hasn't changed between them, which is at least a minute.
A slow start alone never counts, and neither does a slow graphics card that still works, since each wait that ends lets the thread run on.
Such a test's error names the window server and says that a rerun of the job is right: the job stays red, and nothing is run again by itself.
When the second sample shows no such wait, shows another one or can't be read, the test starts the app as always.
No other machine records this, since `spindump` and the whole system log need an administrator, and a person's own Mac holds more than a hosted one.
After each test the fixture attaches `web-views.txt`, which lists each window's web view guests, whether each is in the page, its web contents id, address, size and display, and every web contents with its type and address, and a failed test also prints it; a tab that shows no page with no error in the logs reads there as a guest with no web contents or one still at `about:blank`.
After a test that failed, ran out of time or didn't start it also attaches and prints `frames-<window>.txt`: how many frames each window's page drew in half a second, right before and right after its picture was taken, since taking it can make a stopped window draw again, with whether the window was visible, minimized or focused, and its place.
It says when a picture failed or none was taken, and all windows together get ten seconds.
A visible window that drew none may have stopped drawing, but the count is taken after the failure, so it doesn't prove why an earlier step timed out.
The home folder is the app's `HOME`, and on Windows also its `USERPROFILE`, with `APPDATA` and `LOCALAPPDATA` in its `AppData` folder.
When the test ends, even at its timeout, the app fixture closes the app, killing its process group when it doesn't close within 30 seconds; after a failure it stops what the test's command started and still runs; then it removes those folders.
On Windows, where a file a process holds open keeps its folder from being removed, it first waits up to 10 seconds for every process whose command line names the test's folder, such as Noldova Desktop's runtime, which ends shortly after the app's main process, and then stops any still running that started when the first listing saw it, through the process handle whose start time it compared, so a process that took a finished one's ID is left alone, and waits up to 5 seconds on that handle for it to end.
A holder whose handle gives another start time while the listing still shows it with its own is written as not stopped, and its children are left alone with it.
Once a holder has ended, whether it stopped it or found it already ended, it lists the processes the holder started and stops each that started no earlier than the holder and before any process that took the holder's ID, and theirs in turn, since such a child can keep a file in the folder open without naming it; an ended process starts nothing more, so that listing misses none.
It writes to the test's output what it stopped, each started process with the ID that started it, what it couldn't stop and why, and a listing that failed or ran past 60 seconds, after which the removal goes on.
When the removal still fails, its error names the processes that still name the folder, or says that listing them failed.
A process that holds the folder only as its current folder, with no command line naming it, isn't waited for or named; the one holder measured, Noldova Desktop's runtime, names it.
The chat-terminal specs check that quitting ends the runtime and every process under it: on Linux from `/proc`, and on Windows from one CIM process list per check, which finds the runtime by its command line; both match a process by its ID and start time.

Playwright emulates `forced-colors: none`, a light colour scheme and no contrast preference on every page by default, the app's window included, so the views' forced-colour checks emulate forced colours rather than read the system's setting.
`high-contrast.spec.ts` checks the real Windows setting: it clears that emulation, turns High Contrast on through the system, finds `(forced-colors: active)` matching with the page in the system's `Canvas` and `CanvasText`, turns it off and finds it no longer matching, then puts the setting back as it found it.
It changes a setting of the whole machine, so it runs only on Windows with `TEAMRUN_E2E_HIGH_CONTRAST=1`, which neither CI nor a plain `npm run test:e2e` sets; it runs on a Windows x64 computer, in its desktop session, before each official release, as [Releases](#releases) says.

A provider double stands in for Codex: `tests/e2e/fixtures/codex-double.ts`, which a `codex` script, or `codex.cmd` on Windows, first on the app's `PATH` runs, answers Codex's app-server requests, and for a prompt that starts with `run: ` opens a terminal and runs the rest of the prompt in it through TeamRun's MCP server, as an agent does; for the prompt `tools` it lists the tools that server offers the teammate, in its answer and its log; and for `navigate: <url>` it calls `browser_navigate` and logs whether the page opened or why not.
The chat-terminal specs send an sh command, or on Windows, where an agent's terminal opens PowerShell, a PowerShell one whose program is a child Windows PowerShell; the computer use spec turns it on where it has a backend, Windows and macOS, and checks it offers the computer tools, and elsewhere that it says it didn't start.
The home folder holds an empty `.codex/config.toml`, so the first launch finds the double's profile folder and signs it in, and no credential is written.
A GitHub double stands in for GitHub's device flow in the GitHub sign-in spec: `tests/e2e/fixtures/github-double.ts`, which the spec loads into Electron's main process with `-r`, since Playwright drops `NODE_OPTIONS` from the app's environment, and which adds itself to `NODE_OPTIONS` there so the runtime's processes load it too.
Desktop starts the runtime detached, and on macOS Electron run as Node then ignores `NODE_OPTIONS`, so the double also puts `--require` with itself on the runtime's command line, through `tests/e2e/fixtures/runtime-preload.ts`, which wraps the posix addon's `startDetached` in the main process.
It writes a line to its log as it loads in each process, and the spec waits for the runtime's before it signs in.
It answers the GitHub module's requests to github.com and api.github.com: a device code the spec names, "authorization pending" until the spec approves the code, then a token and a signed-in user; it answers any other address with 401 before the approval, and with 404 after it.
For the guide's picture of a failed check, it also answers a run, its jobs and the log of a step, which it gives from GitHub's log host, and only to a request that carries no token.
It logs each request, and refuses and logs one to any other host but loopback, so the spec never reaches GitHub or needs an account; the spec also catches the links the app opens, so no browser opens.
On macOS the fixture starts the app with `--use-mock-keychain`, so saving the token never waits on a Keychain prompt.
An ACP registry double stands in for the live ACP registry in every spec: `tests/e2e/fixtures/acp-registry-double.ts`, which the fixture loads with `-r` after a spec's own doubles on each start and which reaches the runtime the same two ways.
It answers the registry's address with `tests/e2e/fixtures/acp-registry.json` and each icon that file lists with `tests/e2e/fixtures/acp-registry-icon.svg`, and refuses and logs any other request to the registry's host, whether through `fetch` or a TLS connection such as `https.get` makes, so no spec waits on the network for the registry.
It also answers the addresses the browser's ad blocking downloads its filter lists and scriptlets from with 503, so in every spec those downloads fail and nothing is blocked; a spec that needs blocking puts its own rules in place before it starts the app, with `StoredFilters.writeAsync` of `tests/e2e/fixtures/stored-filters.ts`.
`acp-registry-double.spec.ts` reads the lists' addresses from the pinned Browser module, so a Browser version with a list the double doesn't answer fails there.
The fixture reads that log once the app has ended, and a spec that passed fails when the log holds a refused request; the log is attached to each spec's results as `acp-registry.log`.

### Antigravity latest

The "Antigravity latest" workflow, `.github/workflows/antigravity-latest.yml`, runs each day at 05:17 UTC and when a member starts it, with only `contents: read`, on the Linux x64 runner the organization's shared `versions.yml` names.
It builds TeamRun, then `node scripts/live/antigravity-latest-check.ts` reads this computer's manifest from Google's Antigravity CLI update feed as the app does, installs that CLI with TeamRun's own installer and its checks, starts `agy acp` with TeamRun's ACP client and checks that `initialize` reports the manifest's version and that, with no account signed in, `session/list` answers `-32000`, then reports whether `session/new` asks for a sign-in too; anything else fails the run, so a CLI that breaks TeamRun shows red before a person meets it.

### Outside packages

The "Outside packages" workflow, `.github/workflows/outside-packages.yml`, runs each Monday at 06:43 UTC and when a member starts it.
Its first job, with only `contents: read`, runs `npm run outside-packages`, which reads the version of every package that isn't Noldova's from the `package.json` files, and of Grok's and Cursor's programs from the providers' `resources.ts`, asks npm, x.ai and cursor.com for the newest stable one, and lists what is behind.
Its second job, with only `issues: write`, keeps that list in one open issue, "Outside packages are behind": it opens the issue when something is behind and none is open, rewrites its list after that, and closes it when nothing is behind but what must wait.
A package that another one holds back is in `OutsidePackagesCommand.HOLDS` with the reason; the list names it apart, and it opens no issue by itself.

### Flake proof

The "Flake proof" workflow, `.github/workflows/flake-proof.yml`, calls the organization's shared flake proof, which the `.github` repository's README describes under "Proving flakes", pinned to a full commit SHA; it runs an npm script, `npm test` by default, many times on the organization's runners, the ones the organization's shared `versions.yml` names, as "Build and test" does, to show that a fix holds a flaky test steady.
A member starts it by hand, and each job builds once and then runs the tests in a loop:

```bash
gh workflow run flake-proof.yml --ref <branch> -f "filter=--filter <text>" -f runs=10 -f jobs=2 -f "targets=linux-x64 windows-x64"
```

An end-to-end spec runs as the end-to-end job runs it: `npm run build`, then `install:app` and `build:app` once per job, then `test:e2e` under Xvfb on a 1920×1080 screen and `dbus-run-session` with an unlocked keyring, on Linux x64; its filter is the spec's file and line as Playwright takes it:

```bash
gh workflow run flake-proof.yml --ref <branch> -f script=test:e2e -f "prepare=install:app build:app" -f display=true -f "filter=<file>.spec.ts:<line>" -f runs=10 -f targets=linux-x64
```

On Windows the end-to-end job also bundles the app, so a proof there takes `-f "prepare=install:app build:app bundle:app"`, and leaves `display` off.

| Input | What it takes | Default |
|---|---|---|
| `ref` | The branch, tag or commit to test. | The branch the run starts on. |
| `filter` | The arguments the script takes, separated by spaces, such as `--filter <text>` for `npm test`; empty runs the whole suite. | Empty. |
| `script` | The npm script each run runs, such as `test:e2e` for the end-to-end specs. | `test` |
| `prepare` | npm scripts each job runs once, after `npm run build` and before the runs, separated by spaces, such as `install:app build:app`, which `test:e2e` needs. | Empty. |
| `display` | On Linux, runs each run under `xvfb-run` on a 1920×1080 screen and `dbus-run-session`, with `gnome-keyring` unlocked on a new empty keyring, as the end-to-end job runs `test:e2e`, for a script that opens windows or keeps a secret. On GitHub's Windows and macOS runners it sets the screen to 1920×1080, which the end-to-end job doesn't, so leave it off there for a spec that depends on the screen's size. | `false` |
| `runs` | The runs per target, 1 to 200, shared among the jobs, each of which stops after 120 minutes. | 10 |
| `jobs` | The parallel jobs per target, 1 to 4, so that CI keeps runners free. | 2 |
| `targets` | The targets, separated by spaces, from `linux-x64`, `linux-arm64`, `windows-x64`, `windows-arm64`, `macos-x64` and `macos-arm64`. | `linux-x64 windows-x64` |

Each job's summary gives its runs, passes and failures, its log shows the last 60 lines of each failed run, and the failed runs' logs are kept as the job's artifact for the days the shared settings name, 1 for a private repository.

The first job, "Concurrency group", stops the run at once with one line when `script` is `test:e2e` and `prepare` doesn't name both `install:app` and `build:app`, since without the app the end-to-end specs' type check can't find Electron and every run fails in seconds with errors that point at the specs.
The flake-proof job's concurrency group is named by `ref` and the first 16 hex digits of the SHA-256 of `script`, `prepare`, `display` and `filter`, which a first job, "Concurrency group", works out, since GitHub refuses a run whose group is over 400 characters before it starts, as a filter that names several tests in full makes it.
Runs that differ in any of those go side by side, such as the whole `npm test` suite and the whole `test:e2e` suite on one `ref`; a second run of the same `ref` and the same four shows its first job done and waits at its flake-proof job until the first run ends.

### Coverage

`npm test` measures the coverage of every package, and fails below this requirement.

| Scope | Requirement |
|---|---|
| Every package under src/ but the Angular packages | 100% of executable production code, measured by the package tests through the coverage analysis of `@noldova/context.testing`. |
| The Angular packages, and the module package's `src/api/window.ts` | 100% of statements, branches, functions and lines, measured by the Angular tests, as `src/angular.json` requires. |

The module package's window entry re-exports the window part, which loads only in the Angular project, so the package tests' measure leaves that one file to the Angular tests.
No package excludes a file from coverage, and the check fails a package whose manifest lists coverage exclusions.

### Time per test file

As the organization's [testing standard](https://github.com/noldova-com/.github/blob/main/standards/TESTING.md) asks, measured on Linux x64, a unit test file finishes in under 1 second, and a component spec file's median test in under 100 milliseconds.
The times of Core's files come from one run of each file alone on one Linux x64 machine, chosen from a run of all of Core's test files.
In each file whose tests run the app's services, opening and closing the databases takes at most a third of the time; the rest is the work under test.
Only the maintainer accepts a unit test file over 1 second; these are the accepted ones and those awaiting acceptance:

| File | Time on Linux x64 | Why it takes longer |
|---|---|---|
| `scripts/packages/tests/package-build.test.ts` | 9.6 s on Linux x64, 4.2 s on macOS and 5.5 s on Windows, one run each | Awaiting the maintainer's acceptance. Its seven tests build small packages in a temporary folder with the real `tsc` and `npm`, as `npm run build` does, since what they check is which archives the build packs, installs and takes out; each `tsc` and `npm` start takes 0.3-1 s, and the second and fourth tests build twice. |
| `src/noldova.teamrun.core/tests/services/chats/chats.service.test.ts` | 2.5 s | Its 78 tests store chats and messages in the SQLite database on disk; the slowest fill a chat with saved run outputs, or with thousands of search index rows or messages. It runs isolated, since four of its tests stand in for `node:fs`'s copy and removal. 5 take over 0.1 s, the slowest 0.7 s. |
| `src/noldova.teamrun.core/tests/services/database-context.test.ts` | 3.3 s | Its 40 tests fill a database, free its pages and run the reclaim, with the app's own settings, where every commit waits for the disk. 7 take over 0.1 s, the slowest 0.7 s. |
| `src/noldova.teamrun.core/tests/services/dispatch/request-dispatcher.test.ts` | 1.1 s | Its 117 tests each open a database on disk and send the dispatcher a request that reads or changes it. One takes over 0.1 s: 0.1 s. |
| `src/noldova.teamrun.core/tests/services/engine/agent-stops.test.ts` | 1.6 s | Its 35 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.5 s. |
| `src/noldova.teamrun.core/tests/services/engine/chat-engine.test.ts` | 3.6 s | Its 132 tests run replies through the engine, some on real Git repositories. 3 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/chat-wakes.test.ts` | 4.5 s | Its 105 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 2 take over 0.1 s, the slowest 0.1 s. |
| `src/noldova.teamrun.core/tests/services/engine/child-runs.test.ts` | 2.6 s | Its 120 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/git-ignores.test.ts` | 1.7 s | Its 22 tests run Git on real repositories; the slowest waits out a 0.5 s Git time limit. 2 take over 0.1 s, the slowest 0.6 s. |
| `src/noldova.teamrun.core/tests/services/engine/kept-replies.test.ts` | 2.6 s in 1 run on a Linux x64 test machine | Awaiting the maintainer's acceptance. Its 56 cases run replies through the engine, and each reply stores its progress in the SQLite database on disk. 5 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/many-moves.test.ts` | 4.1 s, the median of 3 runs on a Linux x64 test machine | Awaiting the maintainer's acceptance. Its one test stores 6,000 messages in the SQLite database on disk, 600 in each of ten chats, and then moves the ten teammates at once, since only long chats show how long the runtime is held (#3428). |
| `src/noldova.teamrun.core/tests/services/engine/mcp-tool-calls.test.ts` | 1.6 s | Its 39 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.3 s. |
| `src/noldova.teamrun.core/tests/services/engine/mode-gate-paths.test.ts` | 2.2 s | Its 68 tests each open a database on disk and send a path's request through the mode gate, some with a reply that runs. 2 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/outside-messages.test.ts` | 1.2 s | Its 21 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 3 take over 0.1 s, the slowest 0.4 s. |
| `src/noldova.teamrun.core/tests/services/engine/own-compactions.test.ts` | 2.0 s | Its 37 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 5 take over 0.1 s, the slowest 0.3 s. |
| `src/noldova.teamrun.core/tests/services/engine/permission-asks.test.ts` | 2.3 s | Its 46 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 3 take over 0.1 s, the slowest 0.3 s. |
| `src/noldova.teamrun.core/tests/services/engine/reply-order.test.ts` | 1.8 s | Its 22 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 4 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/reply-run.test.ts` | 2.7 s | Its 149 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 2 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/reply-senders.test.ts` | 1.7 s in 1 run on a Linux x64 test machine, 1.8 s on Windows | Its 16 cases each run several replies in two or three chats through the engine, and each reply stores its progress in the SQLite database on disk. Nine take over 0.1 s on Windows: 0.2 s at most. |
| `src/noldova.teamrun.core/tests/services/engine/reply-sustain.test.ts` | 3.1 s | Its 78 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 2 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/reply-turns.test.ts` | 1.1 s | Its 23 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 4 take over 0.1 s, the slowest 0.2 s. |
| `src/noldova.teamrun.core/tests/services/engine/send-planner.test.ts` | 2.6 s | Its 39 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk; the slowest is a loop of messages between two chats past a hundred hand-offs. 3 take over 0.1 s, the slowest 1.5 s. |
| `src/noldova.teamrun.core/tests/services/engine/teammate-hand-offs.test.ts` | 2.2 s | Its 71 tests run chains of teammates' turns, and each turn stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.1 s. |
| `src/noldova.teamrun.core/tests/services/engine/unreached-lines.test.ts` | 0.7 s to 0.9 s in 2 runs on Linux x64 test machines, 1.2 s to 2.9 s in 3 runs on Windows | Its 22 cases each run two to four replies in two or three chats through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.1 s. |
| `src/noldova.teamrun.core/tests/services/engine/urgent-sends.test.ts` | 2.73 s, the median of 3 runs on hosted Linux x64 | The maintainer accepts it (#1966). Each of its 34 tests runs several replies through the engine while an urgent message arrives, and each reply stores its progress in the SQLite database, where every commit waits for the disk; none is slow alone, most take 0.06-0.13 s. |
| `src/noldova.teamrun.core/tests/services/engine/waiting-sends.test.ts` | 2.1 s | Its 64 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.4 s. |
| `src/noldova.teamrun.core/tests/services/engine/wake-turns.test.ts` | 2.2 s | Its 90 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. One takes over 0.1 s: 0.1 s. |
| `src/noldova.teamrun.core/tests/services/long-texts.test.ts` | 1.1 s in 1 run on a Linux x64 test machine; 1.4 s on macOS x64 and 2.3 s on Windows, one run each | The maintainer accepted it. Its one test starts a Node program that loads the core package and searches three texts of 4.5 million characters each with pattern optimization off, as V8 leaves it in a process with much compiled code. |
| `src/noldova.teamrun.core/tests/services/message-compaction.test.ts` | 1.8 s | Its 18 tests open a database with the app's own settings, where every commit waits for the disk, and five store 24 messages, which the compaction takes in several steps. 6 take over 0.1 s, the slowest 0.5 s. |
| `src/noldova.teamrun.core/tests/services/messages/message-shortening.test.ts` | 2.5 s, the median of 3 runs on `ubuntu-24.04`; 3.4 s on macOS | Accepted for now. Each of its cases opens a new SQLite database, some a second one to stand for the next start, and that takes most of its time, as every commit waits for the disk; those that start a real worker thread take 0.4-0.5 s more each. |
| `src/noldova.teamrun.core/tests/services/messages/messages.service.test.ts` | 4.0 s | Its 110 tests store chats and messages in the SQLite database on disk and read them; the slowest reads replies past the real limit of 128 MiB, and others read values longer than one range. 7 take over 0.1 s, the slowest 1.0 s. |
| `src/noldova.teamrun.core/tests/services/messages/missing-values-repair.test.ts` | 3.9 s in 1 run on a Linux x64 test machine | Awaiting the maintainer's acceptance. Each of its 13 cases stores replies in the SQLite database on disk, removes their values and brings them back. All take over 0.1 s, the slowest 0.8 s. |
| `src/noldova.teamrun.core/tests/services/messages/stored-values.test.ts` | 1.4 s | Its 64 tests store, reclaim and read messages in the SQLite database on disk, one of them 60 replies. 3 take over 0.1 s, the slowest 0.3 s. |
| `src/noldova.teamrun.core/tests/services/person-flags/person-flags.service.test.ts` | 1.3 s | Its 16 tests run replies through the engine, and each reply stores its progress in the SQLite database on disk. 3 take over 0.1 s, the slowest 0.3 s. |
| `src/noldova.teamrun.providers/tests/fixtures/urgent-chats.test.ts` | 2.3 s, the median of 3 runs on a Linux x64 test machine; 1.7 s on macOS and 2.1 s on Windows | Awaiting the maintainer's acceptance. Each of its two cases starts a Node program that loads the engine and opens a SQLite database, since what they check is what a run writes when it ends in the middle of a step. |
| `src/noldova.teamrun.providers/tests/services/acp/acp-adapter.test.ts` | 3.9-4.5 s | Each turn starts its own fake agent process, about 35 in all, one for each capability, config-option and stop-reason case. |
| `src/noldova.teamrun.providers/tests/services/acp/acp-sub-agents.test.ts` | 3.4-5.1 s in 6 runs on Linux x64; 2.1 s summed on Linux CI, 2.1 s on macOS and 4.6 s on Windows | Awaiting the maintainer's acceptance. Its kept-sub-agent cases run Grok turns on a fake agent process and start a real process tree for each sub-agent's task; 16 of its 48 cases take over 0.1 s, and the five that end what a kept sub-agent started, when it is stopped, its chat is deleted, the adapter shuts down, the provider signs out or Grok exits, take 0.3-0.45 s each while they wait for that tree to end. |
| `src/noldova.teamrun.providers/tests/services/acp/acp-tasks.test.ts` | 11.3-19.5 s in 6 runs on Linux x64; 7.0 s summed on Linux CI, 7.2 s on macOS and 28.0 s on Windows | Awaiting the maintainer's acceptance. Its cases run Grok turns with background tasks on fake agent processes, and each task starts a real process tree that a stop, a deleted chat or a shutdown ends; 32 of its 38 cases take over 0.1 s, and the slowest, which stop a task when the adapter shuts down or close a deleted chat's kept Grok processes, take 0.4-1.0 s while they wait for those processes to end. |
| `src/noldova.teamrun.providers/tests/services/antigravity/antigravity-adapter.test.ts` | 2.2-2.8 s in 6 runs | Each of its 23 cases but one starts its own fake agent process, 50-110 ms each, and its turn-and-resume and chosen-model cases start two; its listings start none. Its hanging-sign-in turn waits out a 0.5 s sign-in timeout, 0.6-0.7 s. |
| `src/noldova.teamrun.providers/tests/services/antigravity/antigravity-installer.test.ts` | 1.5 s | Each install runs a fake tar, a Node.js script, as a process, and its cancel and time-limit cases start a sleeping program and end it; on Windows x64, where starting and ending a process is slower, it takes 2.6-3.0 s. |
| `src/noldova.teamrun.providers/tests/services/claude/claude-adapter.test.ts` | 29.8 s summed in 1 run on Linux x64; 77.6 s on macOS and 38.6 s on Windows | The maintainer accepts it (#1864). Its past-400 test runs the real Claude Code for more than 400 steps, 8.6-9.5 s on Linux x64, 7.9-11.0 s on macOS and 10.0-11.3 s on Windows, since only such a run shows that no limit stops an Unlimited reply. On GitHub's macOS x64 runner it takes 20-26 s alone and 67-68 s under load, nearly all of it Claude Code's own work, so the test ends the reply only after 30 s without a new step, and its own limit of 5 minutes only catches a hang. Most of its other 275 cases are quick, but 36 of all 277 take over 0.2 s on Linux x64, among them the others that start the real Claude Code; one of those took 27.8 s of the macOS run. |
| `src/noldova.teamrun.providers/tests/services/codex/codex-adapter.test.ts` | 2.7-5.1 s in 6 runs on Linux x64, alternating with runs of main, measured with 41 cases | Each of its 59 cases starts its own fake app-server process. Its sign-in page test takes 128-203 ms, over 0.2 s in 1 of the 6 runs, and what remains in it is its fake app-server's start. Its listing test holds an account read for 250 ms, the request limit its model list shares, which keeps the model list from timing out first on a loaded Windows machine. |
| `src/noldova.teamrun.providers/tests/services/copilot/copilot-adapter.test.ts` | 8.5-14.6 s in 6 runs on Linux x64, alternating with runs of main | Awaiting the maintainer's acceptance. Each of its 72 cases starts its own fake agent process, and most start two or three, for Copilot's listing, sign-in check and turns; each listing first starts the fake headless server, and the fallback cases then list over ACP too. Its two hanging-listing tests take 194-311 ms, over 0.25 s in 2 of the 6 runs, and what remains in them is their fake processes' starts. |
| `src/noldova.teamrun.providers/tests/services/grok/grok-adapter.test.ts` | 3.4-4.9 s in 6 runs on Linux x64, alternating with runs of main | Each of its 37 cases starts its own fake agent process, and each start takes about twice as long while other runs load the machine. |
| `src/noldova.teamrun.providers/tests/services/image-data.reader.test.ts` | 1.3 s in 1 run on a Linux x64 test machine; 0.6 s on macOS and 2.1 s on Windows, one run each | Awaiting the maintainer's acceptance. One of its three tests starts a Node program that loads the providers package with pattern optimization off, as V8 leaves it in a process with much compiled code; the other two take 0.02 s together. |
| `src/noldova.teamrun.providers/tests/services/local/local-commands.test.ts` | 2.5 s, the median of 10 runs on hosted Linux x64; 5.0 s, the median of 10 on hosted Windows x64, 4.7-8.4 s | The maintainer accepts it (#1761). Eleven of its 53 cases start one or two real shells, since what they check is how a command starts, writes, ends and is stopped with what it started; they take most of the time, about 0.3 s for each PowerShell start on Windows. The other cases play their commands without a shell. |
| `src/noldova.teamrun.providers/tests/services/local/local-plan.test.ts` | 2.05 s, the median of 3 runs on hosted Linux x64; 6.0 s in 1 run on Windows x64, and 12.5 s in 1 run on hosted macOS x64 | Awaiting the maintainer's acceptance. Most of it is starting real MCP servers. The silent server's two cases each start one twice and wait for each process to end, which shows that a stopped or replanned reply starts no third one. |
| `src/noldova.teamrun.providers/tests/services/local/local-shell.test.ts` | 0.01 s, the median of 10 runs on hosted Linux x64; 4.7 s, the median of 10 on hosted Windows x64, 4.1-5.0 s | The maintainer accepts it (#1980). On Windows five of its 27 cases start real shells, two each, and three in one, for Windows PowerShell and PowerShell 7 at the same time, since only a real shell shows which module answers and what a command gives when its modules can't load. No two share a shell, since each checks a shell's own exit code, a fresh `$Error`, or the modules or language mode it started with. The other cases start none. |
| `src/noldova.teamrun.providers/tests/services/long-texts.test.ts` | 1.7 s in 1 run on a Linux x64 test machine; 2.3 s on macOS x64 and 3.1 s on Windows, one run each | The maintainer accepted it. Its one test starts a Node program that loads the providers package and reads three texts of up to 9 million characters each with pattern optimization off, as V8 leaves it in a process with much compiled code. |
| `src/noldova.teamrun.providers/tests/services/pi/pi-adapter.test.ts` | 1.2 s, the median of 3 runs without coverage on a Linux x64 test machine; 1.3 s on macOS and 2.3 s on Windows, one run each | The maintainer accepts it (#2038). Its 131 tests run a fake Pi inside the tests' process. Only the six that check Pi's folder, its environment, the key of a stopped sign-in check, its stop and its close start real processes, 0.1-0.2 s each on Linux x64. |
| `src/noldova.teamrun.providers/tests/services/process/powershell-session.test.ts` | 0.4-1.1 s in 3 runs on Linux CI; 2.3-6.0 s in 3 on Windows CI, whose runners were loaded | Awaiting the maintainer's acceptance. Each of its fake-shell tests starts one to three Node shells, 20-400 ms each, and on Windows its tests in the `ProcessListing` category each start a real PowerShell, which takes 1-2 s with its listing's C# type. |
| `src/noldova.teamrun.providers/tests/services/urgent-messages.test.ts` | 0.94 s with its seven tests, the median of 3 runs on a Linux x64 test machine; 1.02 s with its first four, the median of 3 runs on hosted Linux x64 | The maintainer accepted it with its first four tests (#1966). Each of its seven tests, two of them with two cases, runs the real engine with its SQLite database and starts fake provider processes, since they check an urgent or steered message's whole way from one chat into another's running reply. The cases share one migrated database, of which each opens its own copy. |
| `src/noldova.teamrun.runtime/tests/services/daily-backup-repair.test.ts` | 2.2 s in 1 run on a Linux x64 test machine | Awaiting the maintainer's acceptance. Both runs of its test store a reply in the SQLite database on disk, copy the database, and run the repair's comparison as a Node.js process of its own, 1.1 s and 1.2 s. |
| `src/noldova.teamrun.runtime/tests/services/runtime-part.test.ts` | 10.8-21.8 s in 6 runs on Linux x64; 7.1 s summed on Linux CI, 11.1 s on macOS and 49.8 s on Windows | Awaiting the maintainer's acceptance. 29 of its 82 cases take over 0.1 s, 9.0 s of the fastest run's 10.8 s: each provider kind's background-command case starts and ends a real process tree, 0.45-0.53 s each, its endpoint commands run in each mode, its teammate chains run to their hand-off limit, and its rewinds restore files with Git. |
| `src/noldova.teamrun.runtime/tests/services/stopped-backup-notice.test.ts` | 1.9 s in 1 run on a Linux x64 test machine | Awaiting the maintainer's acceptance. Each of its three tests opens a new SQLite database on disk, 0.6-0.7 s each. |
| `src/noldova.teamrun.window/tests/app/services/chat-store.service.spec.ts` | 2.2-4.4 s in 3 runs on Linux x64 beside the other slow files; 2.7 s on Windows x64 | The maintainer accepts it (#3). Its 364 tests take 5-10 ms each in the middle, and none is slow alone; the file is over a second by their number. |
| `src/noldova.teamrun.window/tests/fixtures/page-stalls.fixture.spec.ts` | 1.6 s in each of 3 runs on Linux x64 and 1 on Windows x64 | Awaiting the maintainer's acceptance. It blocks the page for 1.3 s and for 0.3 s, to show that the stall recorder names a long task and a timer it held at least a second late, and names nothing for a shorter block. |

These component spec files' median test is over 100 milliseconds, measured on the test machines from vitest's own times; the maintainer accepts the history's, and the rest await the maintainer's decision:

| File | Median test on Linux x64 | Why it takes longer |
|---|---|---|
| `src/noldova.teamrun.window/tests/app/components/history/history.component.spec.ts` | 84-132 ms in 3 runs of the file alone on Linux x64, and 123-275 ms beside the other slow files, while other runs loaded the machine; 103-133 ms on Windows x64 | The maintainer accepts it (#3). Its median test, alone on Linux x64, spends 2 ms in setup, 20-28 ms opening a chat's first page and rendering its rows, and 14-22 ms settling; 36-40 ms of those, about 2.5 frames, is waiting for frames, since a settle needs one frame to see the list's rows move and one to see them stay. The kit's settled signal for its list, from [ui-components#465](https://github.com/noldova-com/ui-components/issues/465), saves none of them: waiting for it in place of the frame loop took the median test from 132 ms to 143 ms, alone on Linux x64, and failed 14 of the 114 tests, since the list says it has settled before the history's own steps are done, such as restoring a reopened chat's place, keeping the reader's place, drawing the slots after a paint and keeping the feed's end when a row grows, so a settle still needs the frame that sees the history stay put. Its 4 tests over 10,000 messages test the history at that size. |
| `src/noldova.teamrun.window/tests/app/components/organization-add-teammate-dialog/organization-add-teammate-dialog.component.spec.ts` | 196-444 ms in 2 runs on Linux x64; 200 ms on macOS arm64 and 473 ms on Windows x64 | Awaiting the maintainer's acceptance. It runs with reduced motion, so a closed dialog's backdrop leaves at once rather than after its 400 ms fade; the rest is the browser's real pointer and keyboard, which open the kit's dialog, click and type in it, as a person does. |
| `src/noldova.teamrun.window/tests/app/components/organization-department-dialog/organization-department-dialog.component.spec.ts` | 133-506 ms in 2 runs on Linux x64; 168 ms on macOS arm64 and 450 ms on Windows x64 | Awaiting the maintainer's acceptance. It runs with reduced motion, so a closed dialog's backdrop leaves at once rather than after its 400 ms fade; the rest is the browser's real pointer and keyboard, which open the kit's dialog, click and type in it, as a person does. |
| `src/noldova.teamrun.window/tests/app/components/organization-add-teammate.directive.spec.ts` | 356-1,106 ms, its one test, in 2 runs on Linux x64; 455 ms on macOS arm64 and 1,149 ms on Windows x64 | Awaiting the maintainer's acceptance. It runs with reduced motion, so a closed dialog's backdrop leaves at once rather than after its 400 ms fade; the rest is the browser's real pointer and keyboard, which open the kit's dialog, click and type in it, as a person does. |
| `src/noldova.teamrun.window/tests/app/components/organization-teammate-search/organization-teammate-search.component.spec.ts` | 317-722 ms in 3 runs on Linux x64 beside the other slow files; 248 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests click, type and clear the search through the browser's real pointer and keyboard. |
| `src/noldova.teamrun.window/tests/app/components/organization-details/organization-details.component.spec.ts` | 244-457 ms in 3 runs on Linux x64 beside the other slow files; 178 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests move the browser's real pointer over the details to show their tooltips. |
| `src/noldova.teamrun.window/tests/app/components/organization-type-dialog/organization-type-dialog.component.spec.ts` | 196-468 ms in 3 runs on Linux x64 beside the other slow files; 172 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests type and clear the type's name through the browser's real keyboard. |
| `src/noldova.teamrun.window/tests/app/components/organization-type-choice/organization-type-choice.component.spec.ts` | 165-428 ms in 3 runs on Linux x64 beside the other slow files; 126 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests click and type through the browser's real pointer and keyboard. |
| `src/noldova.teamrun.window/tests/app/components/organization-view/organization-view.component.spec.ts` | 98-208 ms in 3 runs on Linux x64 beside the other slow files; 92 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests wait, with `Wait.until`, for the message flow drawn on the Tree, which they check. It keeps motion: under reduced motion the flow overlay draws nothing, on purpose, so its flow tests would have nothing to check. |
| `src/noldova.teamrun.window/tests/app/components/outside-connection-view/outside-connection-view.component.spec.ts` | 86-167 ms in 3 runs on Linux x64 beside the other slow files; 66 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests click through the browser's real pointer. |
| `src/noldova.teamrun.window/tests/app/components/organization-card/organization-card-folder.spec.ts` | 83-160 ms in 3 runs on Linux x64 beside the other slow files; 85 ms on Windows x64 | Awaiting the maintainer's acceptance. Its tests move through the card with the browser's real keyboard. |
| `src/noldova.teamrun.window/tests/app/components/history/history-light-rows.spec.ts` | 183-316 ms in 10 runs of the file alone on Linux x64 | Awaiting the maintainer's acceptance. Most of its tests open a whole chat and compare every light row with its full row, in place, look, words and roles. |
| `src/noldova.teamrun.window/tests/app/components/history/history-long-run.spec.ts` | 332-672 ms, its one test, in 2 runs on Linux x64 beside the other history files; 164 ms on macOS arm64 and 561 ms on Windows x64 | Awaiting the maintainer's acceptance. It opens a chat of 80 replies under one name, draws over 30 of them, and adds one more. |
| `src/noldova.teamrun.window/tests/app/components/history/history-gradual-result.spec.ts` | 39.8 s summed in 1 run on a Linux x64 test machine beside five other files; 16.5 s on macOS, one run | Awaiting the maintainer's acceptance. Each of its twenty-one tests opens a chat with a sub-agent result of 2,000 or 3,500 paragraphs and follows the view frame by frame until the whole result is drawn. |
| `src/noldova.teamrun.window/tests/app/components/history/history-sent-buttons.spec.ts` | 1.1 s in a run on Linux x64 beside other files; 1.1 s on macOS arm64 and Windows x64 | Awaiting the maintainer's acceptance. Most of its tests move a real pointer from a sent message's box to each of its buttons and along them, 4 to 12 px at a time, since a jump over the gap wouldn't show buttons lost on the way. |
| `src/noldova.teamrun.window/tests/app/components/covered-edge.spec.ts` | 1.0-1.1 s in 3 runs of the file alone on Linux x64; 1.0-1.1 s on macOS arm64 | Awaiting the maintainer's acceptance. Most of its tests scroll a list and read its picture back at two zooms and four fractions of a pixel, since the fault they look for shows only in what is painted. |
| `src/noldova.teamrun.window/tests/app/components/history/history-message-marks.spec.ts` | 185-189 ms, the mean of its ten tests, in 3 runs of the file alone on Linux x64 | Awaiting the maintainer's acceptance. Each test opens a chat and draws its messages with the real Markdown, then waits for the history to settle, since a mark must say what the drawn page shows. |
| `src/noldova.teamrun.window/tests/app/components/history/history-view-first.spec.ts` | 168 ms, the mean of its two tests, in a run on Linux x64 beside other files; 152 ms on macOS arm64 | Awaiting the maintainer's acceptance. Each of its two tests opens a chat of 40 long messages and reads every painted frame until all its rows are drawn. |
| `src/noldova.teamrun.window/tests/app/components/history/history-finished-steps.spec.ts` | 115 ms, the median of its sixteen tests, in a run on Linux x64 beside the other history files | The maintainer accepted it. Each test opens a chat with a working reply, and those on a step's end follow every painted frame, since no step may be missing or shown twice in one. |
| `src/noldova.teamrun.window/tests/app/components/request-out-of-sight/request-out-of-sight.component.spec.ts` | 254-363 ms, the mean of its twenty-four tests, in 3 runs on Linux x64 beside other files; 278 ms on Windows x64 | The maintainer accepted it. Each test opens a chat of dozens of messages with a real message box, and most follow every painted frame, since nothing in the chat may move. |
| `src/noldova.teamrun.window/tests/app/components/request-out-of-sight/request-out-of-sight-below.spec.ts` | 348-374 ms, the mean of its tests, in 10 runs of the file alone on Linux x64 | The maintainer accepted it. Each test opens a chat of dozens of messages with a real message box and requests of several teammates, and most follow the painted frames. |
| `src/noldova.teamrun.window/tests/app/components/history/history-copied-rows.spec.ts` | 228 ms, the mean of its tests, in a run on Linux x64 beside other files, and 635 ms in one on a slower machine; 176 ms on macOS arm64 | The maintainer accepted it. Each test opens a chat with the real Markdown, opens everything in it that opens, one kind after another, and after each compares every row's words for a copy with what a selection of the drawn row holds. |
| `src/noldova.teamrun.window/tests/app/components/history/history-copied-selection.spec.ts` | 446 ms, the mean of its six tests, in a run on Linux x64 beside other files; 223 ms on macOS arm64 and 597 ms on Windows x64 | The maintainer accepted it. Four of its six tests open a chat of 400 messages and select from its start to its end, since the rows between must be neither drawn nor all loaded. |
| `src/noldova.teamrun.window/tests/app/components/history/history-pressed-line.spec.ts` | 307 ms, the mean of its tests, in a run on Linux x64 beside five other files; 284 ms on macOS arm64 | The maintainer accepted it. Each test opens a chat with a running reply, presses the live step's line and reads its place in the next five painted frames and once the view has settled, since only real painted frames show whether the line moved. |
| `src/noldova.teamrun.window/tests/app/components/history/history-line-first-opening.spec.ts` | 217 ms, the mean of its three tests, in a run of the file alone on Linux x64 | The maintainer accepted it. Each of its three tests opens a chat of 50 to 80 messages, reads its earlier page and opens it again, since the space it checks was wrong only until the chat was opened again. |
| `src/noldova.teamrun.window/tests/app/components/history/history-opens-in-frames.spec.ts` | 442 ms, the mean of its eight tests, in a run on Linux x64 beside one other file; 260 ms on macOS arm64 | The maintainer accepted it. Each test opens a chat with a long reply and follows the painted frames in which the reply's parts come in, since only those show whether anything in view moves. |
| `src/noldova.teamrun.window/tests/app/components/history/history-line-opens-in-frames.spec.ts` | 224 ms, the mean of its twelve tests, in a run on Linux x64 beside one other file; 218 ms on macOS arm64 | The maintainer accepted it. Each test opens a chat with a line of 120 commands and follows the painted frames in which the commands come in, since only those show whether anything in view moves. |

These Window tests take over 1 second:

| Test | Time on Linux x64 | Why it takes longer |
|---|---|---|
| `history.component.spec.ts`: "counts all 10,000 messages from its first page…" | 1.5 s | It opens over 10,000 messages and reads earlier pages. |
| `history.component.spec.ts`: "keeps the thumb where it is dragged…" | 2.4 s | It drags the scrollbar's thumb in 24 steps to the top and back, four frames each. |
| `history.component.spec.ts`: "scrolls 150 messages up under a wheel…" | 2.4 s | It scrolls 150 messages up frame by frame, reading at least two pages on the way. |
| `history.component.spec.ts`: "waits out a chat's late measurements frame by frame…" | 1.2 s | It lets a one-second `Wait.until` give up while the list's measurements are held, to show that the earlier one-second wait for the last rows fails when they come late. |
| `history-message.component.spec.ts`: "reveals a working reply's text at the streaming pace in the kit's bursts…", both cases | 1.3 s and 2.3 s | It reveals the text at the streaming pace, in the kit's bursts at least 48 ms apart, with batches six frames apart. |
| `conversation.component.spec.ts`: "loads the code languages replies use most once the window is idle…" | 1.1 s | It waits for the idle preload to compile the preloaded languages. |
| `conversation-members.component.spec.ts`: "shows each avatar's name, provider, model and effort in its tooltip…" | 1.3 s | It hovers each avatar with the real pointer and waits for its tooltip. |
| `providers-view.component.spec.ts`: "names each shown window's full figure and reset in its tooltip…" | 1.1 s | It hovers each usage window with the real pointer and waits for its tooltip. |
| `background-tasks-view.component.spec.ts`: "shows a cut command in full in its tooltip…" | 1.1 s | It hovers a cut command and Clear with the real pointer and waits for each tooltip. |
| `history-waiting-words.spec.ts`: "leaves out the text first, then From…", six cases, and "keeps the time worked whole on an open line…", four cases | 1.4 s to 1.6 s | Each draws the chat at about 80 widths, 4 px apart, and measures the row at every one. |
| `history-ended-rows.spec.ts`: "shows a cut name or department in full in a tooltip…" | 1.0 s | It hovers eleven cut names, departments and labels with the real pointer and waits for each tooltip. |
| `history-gradual-result.spec.ts`: all twenty-one tests | 1.1 s to 3.4 s in 1 run beside five other files | Each opens a chat with a sub-agent result of 2,000 or 3,500 paragraphs and follows the view frame by frame until the whole result is drawn. |
| `history-sent-buttons.spec.ts`: "holds them from the box down to their lower edge…", nine cases | 1.1 s to 1.2 s | Each moves the real pointer about 40 times, a few pixels at a time, and presses every button. |
| `covered-edge.spec.ts`: "cover the list's outermost pixels from outside it" and "show nothing of the line's steps above its name…", two cases | 1.0 s to 1.2 s | Each opens a chat of 30 messages, opens a line of its steps and reads the list's picture back eight times. |
| `history-copied-rows.spec.ts`: "says the commands, sub-agents and reminders…", "says who else worked on a line…", "says messages from other chats…", two cases each, "says the files a reply edited…" and "says a reply's pictures…" | 0.3 s to 1.4 s in a run beside other files; 1.0 s to 4.4 s in one on a slower machine | Each opens up to eight kinds of parts one after another and compares every row's words with the drawn ones each time. |
| `history-copied-selection.spec.ts`: the four tests with 400 messages | 0.5 s to 0.7 s in a run beside other files; 0.6 s to 1.3 s on Windows x64 | Each selects from the start of a chat of 400 messages to its end. |
| `docs-shot.fixture.spec.ts`: "widens the view also when frames come so slowly…" | 2.2 s | It gives each of the first three looks at a width 40 drawn frames, so the layouts together take longer than the second the earlier wait had. |
| `wait.fixture.spec.ts`: "waits for a file's read to show its text, also while the page is held for two seconds" | 2.0 s; 2.0 s on macOS arm64 and 2.7 s on Windows x64 | It holds the page for two seconds on purpose, as [Fixed pauses](#fixed-pauses) says. |

### Timing tests

These tests pass or fail by a time; each names itself a timing test in its message.
Only a product limit or a change in how the time grows with the input is worth one.

| Timing test | Limit | Why that time, and what a busy machine does to it |
|---|---|---|
| `mention-resolver.test.ts`: "reads a long text in one pass whatever is in it", six texts, and "finds a name between long runs of marks in one pass" | 2 s | Each reads about a million letters. The six texts take 23 to 554 ms on the test machines, so one about three times slower still passes; a search whose time grows with the square of the length hadn't ended after 10 minutes. |
| `many-moves.test.ts`: "never holds the runtime long while many teammates with long chats move at once" | 200 ms | `HeldRuntime` writes a line in the log from there on. It counts the thread's own processor time, so other programs on a busy machine add none; the longest hold was 58 to 70 ms on Linux, 315 ms while the replies still started all in one go, and 16,412 ms on a Mac before the chats were read in small steps. |
| `handover.test.ts`: "chooses the turns of a very long chat in time with their number and names those between them" | 2 s | It chooses among 20,000 turns, which took 66 ms on a test machine, so one thirty times slower still passes. The limit is there for a time that grows with the square of the turns' number. |

### Fixed pauses

Tests wait for an event or a promise that the code under test gives.
The Test waits check refuses a fixed pause in any test file this table doesn't list, and a listed file that no longer pauses.
A row that names a call after the file, as "`file`, only `call`", lets that file pause with that one call alone; the check refuses any other pause in the file, on that line too, and a second row for the same file.

| Test file | Why it pauses |
|---|---|
| `src/noldova.teamrun/tests/e2e/fixtures/runtime-freeze.ts` | It holds the runtime's thread while the test's file exists, 100 ms at a time, so the runtime answers nothing, as when it hangs. |
| `src/noldova.teamrun.core/tests/services/programs/program-output.test.ts`, only `setTimeout(() => flood.end(), 1)` | The timer is what the test checks: it must run while a flood of output goes on, and it ends the flood. |
| `src/noldova.teamrun.providers/tests/fixtures/fake-claude.fixture.ts` | When a test tells it to hang, the fake Claude Code stays alive for at most a minute, so the test can time out against it. |
| `src/noldova.teamrun.providers/tests/fixtures/fake-codex-app-server.fixture.ts` | When a test tells it to, the fake app-server stays alive for at most a minute after its input closes, so the test reaches the stop grace; or it answers a turn's start late, so the test can interrupt first; or it holds a `--version` read until the test releases it, for at most a minute; or it holds `initialize` unanswered, for at most a minute, until the adapter stops it; or it ends a background task 20 ms after listing it, so the command outlives its turn. |
| `src/noldova.teamrun.providers/tests/fixtures/wait.fixture.ts` | Between checks of a condition, and in `delay`, which the delta stream test uses to show that a flushed stream reports nothing more, the Copilot adapter test to show that an unanswered session delete logs nothing before its grace elapses on its timer, the Pi auth file test to show that a change waits while Pi's lock is held, and the Pi API keys test to show that closing waits for a release and a drop under way. |
| `src/noldova.teamrun.providers/tests/services/process/abort-timer.test.ts` | Past the timers' 10 ms, to show that disposed timers never fire. |
| `src/noldova.teamrun.runtime/tests/fixtures/process-trees.fixture.ts` | Between checks, 50 ms apart, of a background task's process tree: until it has written its pid file, and until its pids are gone after a Stop, a chat's delete or a shutdown, which no event reports. |
| `src/noldova.teamrun.runtime/tests/fixtures/updates/sample-clock.fixture.ts`, only `setTimeout(resolve, milliseconds)` | The update test waits for a sample's chats to settle until 20 seconds after the test started; if their work never ends, this timer ends the wait, so the test names the release and the chat before the runner's limit. Its own test steps a clock instead. |
| `src/noldova.teamrun.runtime/tests/services/mcp-http-endpoint.test.ts` | Gives a tool call at most 5 seconds to be aborted after its connection drops, so the test fails with that reason rather than at the runner's timeout. |

The check reads each test file with the TypeScript parser and treats these as fixed pauses, never text in strings or comments:

- importing `setTimeout`, `scheduler` or the whole module from `timers/promises`;
- `scheduler.wait(`, `Atomics.wait(`, `Atomics.waitAsync(` and `waitForTimeout(`;
- `setTimeout(` with a named callback or a number as its delay, and a `new Promise` whose executor starts with `setTimeout(`.

Run a test or one-off check that starts a real agent only on a test machine, in an account set up for these tests.
Give the agent a fresh home and a separate working folder outside the checkout.
Use `ProviderSandbox` in `src/noldova.teamrun.providers/tests/fixtures/provider-sandbox.fixture.ts` for the environment and process starter, including version checks.
Use only commands that are harmless if executed, and refuse every request except the exact ones the test names.
`RecordingTurnListener.allowOnce` matches the native request kind and the full payload once, even when two requests have the same summary.
A test of a simulated provider that needs a different default must set it explicitly.
Skip checks that need a sign-in and never copy one into a test.

A providers test that waits for a real program it started doesn't judge by a clock, since a busy machine starts programs late.
It waits with `RealProgram.untilAsync`, from `src/noldova.teamrun.providers/tests/fixtures/real-program.fixture.ts`, until the program did its step, and fails at once if the program can't start or ends first, with its exit code and its errors.
`RealProgram.resultAsync` does the same for a result the test awaits, unless the test stopped the program itself.
`Wait.reachAsync`, from the `wait.fixture.ts` beside it, waits the same way where the test has no program to watch, such as for a process to be gone.
Where a test host starts the programs, its `programs.untilAsync` does this for all of them, and a program that ends well or was asked to stop doesn't fail the wait.
Where the wait belongs to the one program a client starts, `programs.untilFromOneAsync` also fails when that program ends well.
The tests with the real Claude Code and the real Codex name each step they wait for, with the steps before it, and give it no time either.
`programs.reachAsync` is for a test that makes a program fail on purpose.
In the runtime package, `ProcessTrees` waits this way for the process trees of a chat's commands.
The fake ACP agent, `fake-acp-agent.fixture.ts`, imports no TeamRun package, not even through another fixture: the adapter tests start it hundreds of times, and each start would load the package again, which takes about a second on Windows.
If the runner's limit ends the test first, the run writes at its end what each open wait waited for, and whether its program still ran or how it ended, with its errors.

The Window specs wait for a condition with `Wait.until`, from `src/noldova.teamrun.window/tests/fixtures/wait.fixture.ts`, which checks it every millisecond.
Its limit, a second unless the test sets another, counts only the time in which the page runs: a gap between two timer turns counts for 20 ms at most, so a task that holds the page doesn't use the wait up (#2252).
The time of the wait's own checks counts in full.
Past the limit, the page also gets two frames, each with a turn, before the wait may give up.
On a busy machine the browser can leave out frames for over a second while timers still run, and the history draws its first rows only once the browser has given it the list's size, which comes with a frame (#3003).
A wait that fails says in its message how long the page was held, so a real freeze still shows.
It ends after 10 seconds at the latest, or 2 seconds past a limit over 8 seconds, so with the limits up to 10 seconds it always ends before a test's default 15 seconds.
A test that measures how fast something appears reads the clock itself and never takes `Wait.until`'s limit for it.
One test waits its whole second on purpose: the history spec's "waits out a chat's late measurements frame by frame…" expects a `Wait.until` to give up while the list's measurements are held, to show that the earlier one-second wait for the last rows fails when they come late; nothing else changes the rows while they are held, so load doesn't change its outcome.
The check doesn't count that wait as a fixed pause, so the table above doesn't list the file.
`Wait.changed`, from the same fixture, checks again on each change in the document instead, and fails with the check's own error after 10 seconds; the composer spec waits with it for a picked image, whose `FileReader` the browser doesn't order against timers.
Its test in `wait.fixture.spec.ts`, beside the fixture, keeps the page busy for two seconds while a file is read, to show that a page held for longer than the second `Wait.until` gives doesn't fail the wait (#1603); a loop holds the page, which the check doesn't count as a fixed pause either.
That spec also replaces the page's timers with Vitest's, in its tests of `Wait.changed`'s and `Wait.settled`'s limits and of the timers they leave, so none waits a limit out, and puts the real ones back after each test.
The check refuses `vi.waitFor` in any file under `src/noldova.teamrun.window/tests` but that fixture, naming its file and line, since `vi.waitFor` checks every 50 ms and so costs a whole 50 ms each time its first check fails.
It refuses the name `waitFor` itself, outside strings and comments, so that a `waitFor` taken from `vi` or reached through another name is refused too, and a `"waitFor"` used as a key: `vi["waitFor"]`, and a quoted or computed key in a destructuring declaration, parameter or assignment, such as `const { ["waitFor"]: retry } = vi`.
A string that only holds the word is plain text, which it allows.
It fails when that fixture is missing or no test file is under that folder, since the rule would then check nothing.
On every run, the check also tries the rule on ten samples of its own: a call in a Window spec, a `waitFor` taken from `vi`, `vi["waitFor"]`, and `waitFor` taken under a computed key, under a quoted key and in an assignment, which it refuses; the call in `wait.fixture.ts`, a call inside a string, a call inside a comment and the word as a string, which it allows.
It fails when one doesn't hold.

Core's tests wait for a condition with `CoreHost.until`, from `src/noldova.teamrun.core/tests/fixtures/core-host.fixture.ts`, which checks it again each time a fixture records a change, and has no time limit of its own.
Given the work that should make the condition true, such as the engine's runs or a request's promise, it fails as soon as that work ends without it, naming both.
Every fixture that records a change tells the wait, so a new fixture that a test waits on tells it too, and `change-signal.test.ts`, beside it, shows each one does.

### Wait times from the environment

Only tests set these variables; unset, or set to anything but a positive whole number, the real wait stays.

| Variable | What it sets |
|---|---|
| `TEAMRUN_GIT_TIMEOUT_MS` | Milliseconds a reply's Git check of the ignored changes may run, 30,000 otherwise; `git-ignores.test.ts` sets it to show that a Git that never answers ignores nothing. |

### Timing parameters

These parameters take the operation that sets a timing no product boundary controls, defaulting to the real one, so a test reaches each of its paths without waiting it out; no production caller passes them.

| Parameter | Why no product boundary controls it |
|---|---|
| `ProcessTree`'s `contextTree`, in `src/noldova.teamrun.providers/src/services/process/process-tree.ts` | Whether context's process lister is ready in time, and whether a tree outlasts the end's limit, depend on how fast the machine starts and lists processes. context offers no way to make a read or an end fail, so `process-tree.test.ts` passes one whose read and ends throw, to show that each failure is logged and the kill falls back. |
| `MessageShortening`'s `createPreparer`, in `src/noldova.teamrun.core/src/services/messages/message-shortening.ts` | When a worker thread answers, and whether it fails, depend on the machine: the database shows only what the swap left. `message-shortening.test.ts` passes one that answers, fails or waits when the test says so; the app keeps the worker. |
| `WorkerMessagePreparer`'s `endLimit`, in `src/noldova.teamrun.core/src/services/messages/worker-message-preparer.ts` | How long a worker that has begun takes to end depends on the message and the machine. A real one can outlast the wait's limit, `Resources.workerEndLimit`, 5 seconds by default, but no message does so reliably on every machine. `worker-message-preparer.test.ts` passes 1 ms with a worker whose end is never told, to show that closing goes on without it. |
| `RuntimePart`'s `databaseTimer`, in `src/noldova.teamrun.runtime/src/services/runtime-part.ts` | The module's database shows what the clean-up and the search index have done, but can't shorten the pauses `StepPace` makes between their steps. `runtime-part.test.ts` passes a timer without pauses; the app keeps Node's timer. |

### Global mocks

The package tests run at the same time in one process, so a test that mocks a global mocks it for every test running alongside it: a mocked `setTimeout` stops their timers, and the runner's own per-test timeout with them.
Tests get times and such functions through injected values instead, as `ProviderTimings` gives the providers' timings, and mock only those.
The Global mocks check refuses, outside strings, in every test file under `src/` and `scripts/`:

- `mock.timers`, or `timers` destructured from it as in `const { timers } = t.mock`, on `node:test`'s `mock`, a test context's `mock`, or a name `mock` is imported as, destructured as or assigned to, as in `import { mock as m }`, `const { mock: m } = t`, a parameter `({ mock: m }) =>`, `const m = t.mock`, `const m: MockTracker = t.mock` or `m = t.mock`; the forms below follow those names too;
- `mock.method`, `mock.property`, `mock.getter` and `mock.setter` on a global object, written as its first argument either alone or after `globalThis.`, as in `mock.method(globalThis, "fetch")`, `mock.method(process.stdout, "write")`, `mock.property(process, "platform", "win32")` or `mock.getter(Date, "now")`;
- `mock.method` on an export of one of Node's built-in modules, such as `node:fs`, `fs/promises` or `node:timers`, which each process loads once: on a name the file imports, requires or awaits from the module, or on the module's `require(...)` or `await import(...)` itself, alone or as in `(await import("node:fs")).promises`.

The global objects it names are `globalThis`, `global`, `window`, `self`, `process`, `console`, `Date`, `Math`, `JSON`, `Reflect`, `Intl`, `performance`, `crypto`, `navigator`, `Buffer`, `Promise`, `Object`, `Array`, `Number`, `String`, `Symbol`, `Error`, `URL`, `AbortController`, `AbortSignal`, `EventTarget` and `WebAssembly`.
The check reads names, not bindings, so a test's own variable named like a global, such as `const process = new FakeChildProcess()`, is refused too when the test mocks it; give it another name.
The check fails, too, when it finds no test file.

A spec that must replace a function of `node:fs` or `node:fs/promises`, for a path real files can't reach on every system, such as a copy held partway, a removal failing with `EBUSY` or a count of reads, runs in a process of its own instead.
Its package lists it in its `package.json`, as a path under its `tests` folder, in `noldova.isolatedTests`, such as `"noldova": { "isolatedTests": ["services/engine/attachment-store.test.ts"] }`; the Package tests check then runs it alone, as [Checks](#checks) says, and the spec restores each mock in `finally`.
The check allows `mock.method` on an export of `node:fs` or `node:fs/promises` in a listed file only, and fails on a listed file that is no test file or mocks no such function, so the list can't go stale.

## License

TeamRun is licensed under the [MIT License](LICENSE).
Its third-party packages keep their own licenses, which their packages carry.

The app carries these third-party files, each under its own license:

- `app/assets/dictionaries/en-US-10-2.bdic`, the en-US Hunspell dictionary from SCOWL, under the terms in `en-US-SCOWL.txt` beside it, built in the form the Hunspell dictionaries' `HUNSPELL-DICTIONARIES-COPYING.txt` covers: GPL 2.0, LGPL 2.1, MPL 1.1 or LGPL 3.0.
- `app/assets/licenses/third-party`, the license texts of `@xterm/addon-serialize` and `@xterm/headless` (MIT, the xterm.js authors), which the app ships and whose packages carry no license file of their own.

The AI providers, Angular, Azure DevOps, Electron, GitHub, Hunspell, Linux, macOS, npm, Vitest, Windows and the other product names used here are names of their owners.

## Trademarks

The code is under the MIT License, while the names "TeamRun" and "Noldova" and their logos are not: the MIT License grants no right to them.
A build from this code that is published by anyone but Noldova uses another name and its own logo.
