/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { RunningShell } from "../running-shell.ts";

describe("RunningShell", () => {
  it("reads each PowerShell's number, age, processor time and whether it's a lasting session, and nothing from any other line", () => {
    const text = "20 31250 1500 command powershell.exe\r\n30 2000 0 session PowerShell.exe\r\n40 15500 100 command pwsh.exe\r\n50 1 1 command node.exe\r\n60 - 1 command pwsh.exe\r\nAccess denied: abc123\r\nend\r\n";

    assert.deepEqual(RunningShell.listOf(text), [new RunningShell("powershell", 20, 31.25, 1.5, false), new RunningShell("powershell", 30, 2, 0, true), new RunningShell("pwsh", 40, 15.5, 0.1, false)]);
    assert.deepEqual(RunningShell.listOf(""), []);
  });
});
