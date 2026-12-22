### Changed

- **Codex's background commands wake the teammate:** when a command that Codex left running in the background ends, the teammate starts a reply with its result, as Claude Code and Grok do (#1881).
  It doesn't when you stopped the command or the reply that waited on it, or when the running reply already learned of the end.
- **Stopping a Codex reply ends the command it just started:** a command that the stopped reply still waited on no longer runs on unseen (#1881).
