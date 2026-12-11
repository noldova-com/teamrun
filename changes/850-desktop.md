### Changed

- **Noldova Desktop:** TeamRun ships Noldova Desktop 0.0.43, ui-components 0.0.73 and Angular 22.3.3: a module can keep the computer from idle sleep, which Prevent sleeping uses, a tab chosen for the first time keeps the tab left in sight until its own content renders, a tab held or hidden that way is hidden from assistive technology too, a web view's page already at an address reports its state when it binds, and on Windows a program that exited no longer keeps its record until its part stops (#850, #917).
- **Terminal:** a terminal draws at 12 pixels by default, as the code editor does, and `terminal_run` gives a shell that is still starting up to 29 seconds (#850).
