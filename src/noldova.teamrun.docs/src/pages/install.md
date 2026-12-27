# Install

TeamRun runs on Windows, macOS and Linux.
Download it from [teamrun.noldova.com/download](https://teamrun.noldova.com/download/), which shows the files for each system.

## What your computer needs

| System | Oldest version | Processors |
|---|---|---|
| Windows | Windows 10 on x64, Windows 11 on ARM64 | x64 and ARM64 |
| macOS | macOS 13 Ventura | Apple silicon and Intel |
| Linux | Debian 11, Ubuntu 20.04, or another distribution with glibc 2.31 or newer | x64 and ARM64 |

Windows 10 on ARM64 isn't supported.

## Windows

1. Download the `.exe` for your processor, x64 or ARM64.
2. Open it and follow its steps.
   The installer is signed.

## macOS

1. Download the `.pkg` installer, or the `.zip` that holds the app, for Apple silicon or Intel.
2. Open the `.pkg` and follow its steps, or unzip the app and move it to Applications.
3. The app is signed, notarized and stapled, so macOS opens it without a warning.

## Linux

Two kinds of package are offered, each for x64 and ARM64:

- **.deb:** for Debian, Ubuntu and the distributions based on them.
  Install it with your package manager, such as `sudo apt install ./TeamRun-<version>-linux-x64.deb`.
- **AppImage:** a single file, for other distributions.
  Make it executable, then open it.

On Ubuntu, choose the .deb: on Ubuntu 24.04 and later, the AppImage normally runs without Chromium's sandbox, which helps keep web pages away from the rest of your computer, and the .deb keeps it on.
Without it, sites don't open in TeamRun, and neither do the pages and canvases teammates show you; a notice there says what to do.

Both are signed for TeamRun's update feed with TeamRun's own key, which the app checks before it installs an update; there is no signature to check by hand.
To check a download, compare it with its `.sha256` file, which sits beside it on the release.

## Checking a download

Every file on a release has a `.sha256` file beside it with the file's SHA-256 hash.
Compute your download's hash, then compare the result with the hash in that file.
In these examples, put your file's version in place of `<version>`; [the download page](https://teamrun.noldova.com/download/) shows them with the newest one.

Windows, in PowerShell

```powershell
Get-FileHash .\TeamRun-<version>-windows-x64.exe -Algorithm SHA256
```

macOS, in Terminal

```zsh
shasum -a 256 TeamRun-<version>-macos-arm64.pkg
```

Linux, in a terminal

```bash
sha256sum TeamRun-<version>-linux-x64.deb
```

## Updates

TeamRun looks for a newer version by itself, and a newer version downloads in the background.
Installing it waits for you: choose **Restart to update**, in the status bar or the tray's menu.
The update stays ready across restarts until you do, and closing TeamRun never installs it.

Settings' **Check for updates** chooses when it looks:

- **Automatically**, the default: 30 seconds after TeamRun starts, then every 10 minutes.
  Checking by hand moves the next check 10 minutes on.
- **Only at start**: once, 30 seconds after TeamRun starts.
- **Only when I ask**: only when you choose Check for updates.

Before installing an update, TeamRun checks the file's size and SHA-512 hash, and offers only a newer version.
On Windows it also checks that the update is signed by TeamRun's publisher, and on Linux that the AppImage or `.deb` is signed with TeamRun's own key.
A copy installed from the `.deb` asks for an administrator's password to install each update, for which it needs `pkexec`.
macOS asks for one too when TeamRun was installed for the whole Mac and your account can't replace it.

### Quitting or updating while work runs

Quitting TeamRun, or choosing **Restart to update**, asks first while work still runs: a reply, or work outside one.
The question lists up to five items of that work, naming each task, sub-agent and wake by its teammate, then says how many more there are:

- a reply;
- a chat rewinding or moving to a project;
- a provider installing, a sign-in or a search for providers;
- a background task or a sub-agent;
- a wake still waiting for a command, a sub-agent, another chat's replies or its chat's folder;
- a command running in a terminal;
- a checkpoint being saved, restored or deleted, or a checkpoint store's housekeeping, such as "Saving a checkpoint of site.";
- a Git write still running, such as "Git: Rebasing in site".

**Stop the work and quit** (or **Stop the work and update**) ends that work first; a checkpoint being saved is cancelled and leaves no checkpoint.
**Wait, then quit** (or **Wait, then update**) waits for it to end, and you can still stop it while it waits.
**Cancel** keeps TeamRun open.

What an update check sends is on [Privacy and network](privacy.md).

## Uninstall

Uninstalling removes the app and keeps your chats and settings, so they're there if you install TeamRun again.

### Uninstall on Windows

1. On Windows 11, open **Settings › Apps › Installed apps**, choose **⋯** beside TeamRun, then **Uninstall**.
   On Windows 10, open **Settings › Apps › Apps & features**, choose TeamRun, then **Uninstall**.
2. Confirm.
3. If TeamRun is still running, the uninstaller asks to close it: choose **OK**.

### Uninstall on macOS

1. Choose **TeamRun › Quit TeamRun**.
2. Move TeamRun from Applications to the Trash.

If you chose **Install command in PATH**, its link stays; remove it with `sudo rm /usr/local/bin/teamrun`.

### Uninstall on Linux

First choose **File › Quit** in TeamRun's window, or **Quit TeamRun** in the menu of its tray icon.

- **.deb:** run `sudo apt remove teamrun`.
- **AppImage:** delete the file.

### What stays

- **TeamRun's data folder**, `.noldova/teamrun` in your home folder: your chats, teammates, settings and attachments, and the folders of chats without a project, with the files made there.
- **A small folder for this computer's own settings:** `%LOCALAPPDATA%\Noldova\TeamRun` on Windows, `~/Library/Application Support/Noldova/TeamRun` on macOS, `~/.local/state/noldova/teamrun` on Linux, or `$XDG_STATE_HOME/noldova/teamrun` if you set that variable.
- **On macOS, one settings file:** `~/Library/Preferences/com.noldova.teamrun.plist`.

To remove these too, delete them after uninstalling.
That deletes your chats for good; the project folders you opened in TeamRun aren't touched.
Delete only TeamRun's own folders, not the Noldova folder around them, which can hold other Noldova apps' files.
If you saved [API keys](settings.md#api-keys) in TeamRun and don't want to keep them, remove them in Settings before you uninstall.
