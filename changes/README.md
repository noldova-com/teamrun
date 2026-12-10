# Changelog entries

**Scope:** The entries of pull requests that change what a person gets, until a release moves them into [CHANGELOG.md](../CHANGELOG.md).

A pull request that changes what a person gets adds its entry here as one file and never edits CHANGELOG.md, so open pull requests don't conflict over one file.
The file is named after the issue the pull request resolves, `<issue>.md`, or `<issue>-<word>.md` for a second entry of the same issue, such as `781.md`.
Its first line names the section, `### ` and one of Added, Changed, Deprecated, Removed, Fixed and Security, then an empty line, then the entry as CHANGELOG.md writes one: a line starting `- ` with the change's name in bold, and each further sentence on a line of its own, indented two spaces.

```markdown
### Fixed

- **Large chats open quickly:** a chat with hundreds of long replies no longer waits several seconds for its Plan tab (#756).
  It no longer holds the chat's history and its other tabs until it ends.
```

`npm run set-version` moves every entry here into the new version's section of CHANGELOG.md, its sections in the order above and each section's entries by issue number, and deletes the files, as the [README](../README.md#releases) says.
The Documents check refuses an entry file with another name, an unknown section or no entry, and any line under CHANGELOG.md's `## Unreleased`.
