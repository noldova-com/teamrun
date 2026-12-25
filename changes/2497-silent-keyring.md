### Fixed

- **Waiting for the Keychain:** when the Keychain on a Mac, or the keyring on Linux, takes long to answer, TeamRun says so, and goes on by itself once it does (#2497).
  Before, it could say that you're signed out of GitHub or Azure DevOps, and its start waited for the answer.
