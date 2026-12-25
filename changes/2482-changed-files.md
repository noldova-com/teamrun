### Fixed

- **Files you changed stay when a stopped rewind goes on:** when TeamRun stopped during a rewind and finishes or undoes it later, it no longer deletes or overwrites a file you edited, replaced or added since (#2482).
  A version that can't go back to its place is in the folder "Files not put back".
  A project folder you deleted meanwhile no longer comes back.
