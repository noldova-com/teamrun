### Fixed

- **Waiting for the keyring:** a reply that needs a saved secret, the API keys page and the Outside sessions page say after two seconds that they wait for the Keychain on a Mac, or the keyring on Linux, and go on by themselves once you've answered it (#2626).
  Stop ends such a reply at once.
- **Saved sign-ins on websites:** when the Keychain on a Mac, or the keyring on Linux, stays locked, the browser keeps your saved sign-ins for a later start (#2626).
  Until then sites open without them, and a line above the page says so.
- **Secrets on more Linux desktops:** on a desktop such as Sway or LXQt, TeamRun can keep secrets while the keyring is open, where it refused before (#2626).
