### Fixed

- **Checkpoints leave the app's databases alone:** on Linux and macOS, a checkpoint, a comparison or a restore of a folder that holds TeamRun's own database files no longer opens them, which could drop the lock that protects them from other programs (#2644).
