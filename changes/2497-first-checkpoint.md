### Changed

- **The first checkpoint of a big project is faster:** it takes about half as long (#2497).
  For 1,000 MiB of text, it took 5 seconds instead of 10 on macOS, 10 instead of 17 on Windows, and 5 instead of 12 on Linux.
  A new project's checkpoints can take more disk space at first, until TeamRun cleans them up in the background.
