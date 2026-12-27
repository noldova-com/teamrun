# Computer use

Computer use lets a teammate see your screen and use your apps: click, type, scroll and read windows, as you would.
It's a preview, on Windows and macOS only, and it's off until you turn it on.

## Turn it on

In Settings, turn on **Computer use (preview)**.
Every teammate, on every provider that takes TeamRun's tools, then gets the computer use tools, also in a chat that started before.

Linux has no computer use.

## You stay in charge

- **A teammate asks first.**
  To see the screen, or to use an app, it asks with a card that offers **Allow in this chat**.
  That access then stays for that teammate in that chat; another chat asks again.
- **The card says what you allow.**
  It names the app, its program and who it's from: its publisher, **App Store** or **Microsoft Store** for an app known only by the store it came from, or **unknown** when nobody signed it or its signature can't be confirmed.
  An app that is part of the system has no **From** line.
  **What it can do** is one of **See it only**, **Click and scroll only**, or **Click, type and use keys**.
- **It always asks.**
  Even in an unrestricted mode, access to the screen or an app always waits for you.
- **You can see it working.**
  While a teammate controls the screen, a border in TeamRun's accent colour goes around every display.
  **Show a border while an agent uses the computer**, in Settings, on by default, turns it off.

![A teammate asks to control TextEdit, with its risk and reason, and Allow in this chat or Deny](/screenshots/computer-use-card.png)

## What stays off limits

Some programs can never be allowed, so a teammate can't use them even if you'd like it to:

- TeamRun itself.
- The system's settings, and on Windows its security settings and the registry editor.
- Password managers, and authenticator apps that show one-time codes.
- The system's own questions for permission or a password, and the lock screen.
- On-screen keyboards and emoji panels.
- Well-known clipboard managers, launchers, and programs that type or click for you.

On Windows, a teammate can't click or type in a program that runs as administrator either, even one you allowed, unless TeamRun runs as administrator too.

Others can be allowed only in part:

- **Terminals and code editors take only left clicks and scrolling.**
  A teammate can't type or press keys there, or use the right mouse button.
- **Web browsers and some trading programs can only be seen.**
  A teammate can't click or type in them.

TeamRun knows the well-known programs of each kind, not every one.
For any other program a teammate asks as usual, so read the card before you allow it.
The card of a terminal, of Finder and of File Explorer says **High risk**, since such an app reaches files and other apps beyond its own windows.

## See and revoke access

Choose **Manage computer use** in the View menu, or in Settings › TeamRun.
The **Computer use** page lists **What chats may control**: each **App**, and the screen, with its **Chat** and when it was **Allowed**.

- The bin button, **Revoke**, on an app's row takes back that app: the chat's next input to it is refused.
- On the screen's row, it takes back the screen: the chat's next session asks for it again.

If that can't be saved, such as on a full disk, a notification says so: the access is gone now, but it may come back after a restart.

Deleting a chat, or forgetting its project, takes back its access too.

![The Computer use page: the screen, TextEdit and Calculator allowed for one chat, each with its Revoke button](/screenshots/computer-use-page.png)

## Codex

Codex's own computer use and browser tools are turned off in TeamRun, so a Codex teammate uses TeamRun's.
