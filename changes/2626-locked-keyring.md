### Fixed

- **Waiting for the keyring:** a reply that needs a saved secret, the API keys page and the Outside sessions page say after two seconds that they wait for the Keychain on a Mac, or the keyring on Linux, and go on by themselves once you've answered it (#2626).
  Stop ends such a reply at once.
