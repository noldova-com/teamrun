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
  it("reads each PowerShell's number, age and processor time, and no other process", () => {
    const text = String.raw`
"(PDH-CSV 4.0)","\\HOST\Process(node)\ID Process","\\HOST\Process(powershell)\ID Process","\\HOST\Process(powershell#1)\ID Process","\\HOST\Process(pwsh)\ID Process","\\HOST\Process(node)\Elapsed Time","\\HOST\Process(powershell)\Elapsed Time","\\HOST\Process(powershell#1)\Elapsed Time","\\HOST\Process(pwsh)\Elapsed Time","\\HOST\Process(powershell)\% Processor Time","\\HOST\Process(powershell_ise)\ID Process"
"12/20/2026 19:00:00.000","10.000000","20.000000","30.000000","40.000000","99.5","31.25","2","15.5","101.5","50"
Exiting, please wait...`;

    assert.deepEqual(RunningShell.listOf(text), [new RunningShell("powershell", 20, 31.25, 101.5), new RunningShell("powershell", 30, 2, null), new RunningShell("pwsh", 40, 15.5, null)]);
  });

  it("leaves out a PowerShell whose number or age it couldn't read, and reads nothing from a failure's text", () => {
    const text = String.raw`"(PDH-CSV 4.0)","\\HOST\Process(powershell)\ID Process","\\HOST\Process(powershell)\Elapsed Time","\\HOST\Process(pwsh)\ID Process","\\HOST\Process(pwsh)\Elapsed Time","\\HOST\Process(pwsh#1)\ID Process","\\HOST\Process(pwsh#1)\Elapsed Time"
"12/20/2026 19:00:00.000","20"," ","-1","5","0","5"`;

    assert.deepEqual([text, "", "Error: No valid counters."].map(t => RunningShell.listOf(t)), [[], [], []]);
  });
});
