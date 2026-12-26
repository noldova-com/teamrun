/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeyringWait } from "../../../src/app/models/keyring-wait";

describe("KeyringWait", () => {
  it("names what each system asks the person with, and keeps the reading text on Windows, which asks for nothing", () => {
    expect(["MacIntel", "Linux x86_64", "Win32"].map(t => KeyringWait.textOf(t, "Reading…"))).toEqual([
      "Waiting for the macOS Keychain. Look for its window, and answer it.",
      "Waiting for the system's keyring. Look for its window, and answer it.",
      "Reading…"
    ]);
  });
});
