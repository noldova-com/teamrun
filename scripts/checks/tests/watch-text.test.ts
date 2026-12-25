/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ToolReading } from "../tool-reading.ts";
import { WatchText } from "../watch-text.ts";

const debuggerText = String.raw`
Symbol search path is: C:\Users\someone\symbols
CommandLine: powershell.exe -Secret abc123
0:000> cdb: Reading initial command '~*kn 30;lmt;q'

.  0  Id: 41c.70c Suspend: 1 Teb: 00000059\`14548000 Unfrozen "secret name"
 # Child-SP          RetAddr               Call Site
00 00000059\`1467d588 00007ffc\`5dd9a34e     ntdll!NtAlpcSendWaitReceivePort+0x14
01 00000059\`1467d590 00007ffc\`21b9b5d1     clr!Thread::DoAppropriateWait+0x8f
*** WARNING: Unable to verify checksum for C:\Windows\assembly\NativeImages\System.ni.dll
02 00000059\`1467d5a0 00007ffc\`21b9b5d1     System_ni+0x1a2b
03 00000059\`1467d5b0 00007ffc\`21b9b5d1     0x00007ffc\`21b9b5d1
   1  Id: 41c.990 Suspend: 1 Teb: 00000059\`1454a000 Unfrozen
 # Child-SP          RetAddr               Call Site
00 00000059\`1467d588 00007ffc\`5dd9a34e     C:\Users\someone\file.txt token
start             end                 module name
00007ffc\`60240000 00007ffc\`60450000   ntdll      (pdb symbols)          C:\sym\ntdll.pdb Mon Jan  1 00:00:00 2024 (8791C9D5)
00007ffc\`50240000 00007ffc\`50241000   unused     (deferred)             Mon Jan  1 00:00:00 2024 (11111111)
OS Thread Id: 0x70c (0)
        Child SP               IP Call Site
000000591467d588 00007ffc60242da4 [HelperMethodFrame_1OBJ: 000000591467d588] System.Threading.WaitHandle.WaitOneNative(System.Runtime.InteropServices.SafeHandle, UInt32)
PARAMETERS: password = hunter2
PEB at 0000005914547000
    CurrentDirectory:  'C:\Users\someone\work\'
    CommandLine:  '"C:\Windows\powershell.exe" -Secret abc123'
    Environment:  000001f2a1b20000
        ACTIONS_RUNTIME_TOKEN=abc123
        COMPUTERNAME=SECRETHOST
        USERNAME=someone
        USERPROFILE=C:\Users\someone
000001f2\`a1b20000  "USERNAME=someone"
000001f2\`a1b20040  41 00 42 00 43 00 3d 00-61 00 62 00 63 00 31 00  A.B.C.=.a.b.c.1.
quit:`.replaceAll("\\`", "`");

class WatchSamples {
  public static load(...values: readonly (number | string)[]): ToolReading {
    return new ToolReading(String.raw`
"(PDH-CSV 4.0)","\\SECRETHOST\Process(node)\% Processor Time","\\SECRETHOST\Process(node#1)\% Processor Time","\\SECRETHOST\Process(MsMpEng)\% Processor Time","\\SECRETHOST\Process(_Total)\% Processor Time","\\SECRETHOST\Process(MsMpEng)\IO Data Bytes/sec"
"12/20/2026 19:00:00.000",${values.map(t => `"${t}"`).join(",")}
Exiting, please wait...
The command completed successfully.`, true);
  }

  public static event(id: number): string {
    return `Event[0]:\n  Date: 2026-12-20T19:00:00.1230000Z\n  Event ID: ${id}\n  User Name: someone\n`;
  }
}

describe("WatchText", () => {
  it("keeps only threads, functions and the versions of the modules they're in, and no path, command line, value or address", () => {
    assert.deepEqual(WatchText.stacksOf(debuggerText), ["Thread 0", "  ntdll!NtAlpcSendWaitReceivePort+0x14", "  clr!Thread::DoAppropriateWait+0x8f", "  System_ni+0x1a2b",
      "  (code without a name)", "Thread 1", "  (code without a name)", "Thread 0, PowerShell's own code", "  System.Threading.WaitHandle.WaitOneNative", "Module ntdll 8791C9D5 210000"]);
  });

  it("lets nothing out of an environment block, a command line or a path with a person's name in it, also from a debugger's output of nothing else", () => {
    const secrets = ["someone", "abc123", "hunter2", "SECRETHOST", "TOKEN", "USERNAME", "Users", "-Secret", "secret name"];
    const alone = debuggerText.split("\n").filter(t => secrets.some(u => t.includes(u)) && !t.includes(" Id: "));

    assert.deepEqual(secrets.filter(t => !debuggerText.includes(t)), []);
    assert.deepEqual(secrets.filter(t => WatchText.stacksOf(debuggerText).join("\n").includes(t)), []);
    assert.equal(alone.length, 11);
    assert.deepEqual(WatchText.stacksOf(alone.join("\n")), ["  (code without a name)"]);
  });

  it("says so when it found threads but none of their calls", () => {
    const ended = ".  0  Id: 41c.70c Suspend: 1\n   1  Id: 41c.990 Suspend: 1 Teb: 00000059`1454a000 Unfrozen\n";

    assert.deepEqual(WatchText.stackLinesOf(new ToolReading(ended, true)), ["None of its threads' calls could be read; it may have ended before."]);
  });

  it("reads no stack from a text without one", () => {
    assert.deepEqual(WatchText.stacksOf("Access is denied. C:\\Users\\someone"), []);
  });

  it("says why no stack was read, without the debugger's own words", () => {
    assert.deepEqual([new ToolReading("Access is denied.", true), new ToolReading("Access is denied.", false), new ToolReading("", false, true), new ToolReading("", false, false, true)]
      .map(t => WatchText.stackLinesOf(t)), [["Its stacks couldn't be read."], ["Its stacks couldn't be read: the debugger failed."],
      ["Its stacks couldn't be read: the debugger didn't finish within 60 s."], ["Its stacks couldn't be read: the tests ended before the debugger finished."]]);
  });

  it("keeps the stacks read before the debugger failed, ran out of time or was stopped, says they are incomplete, and lets none of its own words out", () => {
    const partial = ".  0  Id: 41c.70c Suspend: 1\n00 00000059`1467d588 00007ffc`5dd9a34e     ntdll!NtWaitForSingleObject+0x14\nError: C:\\Users\\someone\\dump token abc123";
    const read = [new ToolReading(partial, true), new ToolReading(partial, false), new ToolReading(partial, false, true), new ToolReading(partial, false, false, true)]
      .map(t => WatchText.stackLinesOf(t));
    const stack = ["Thread 0", "  ntdll!NtWaitForSingleObject+0x14"];

    assert.deepEqual(read, [stack, [...stack, "These stacks are incomplete: the debugger failed."], [...stack, "These stacks are incomplete: the debugger didn't finish within 60 s."],
      [...stack, "These stacks are incomplete: the tests ended before the debugger finished."]]);
    assert.deepEqual(["someone", "abc123", "Error", "dump"].filter(t => read.flat().join("\n").includes(t)), []);
  });

  it("adds up the processes of one name, leaves out the total and the machine's name, and says what Defender uses", () => {
    assert.deepEqual(WatchText.loadOf(WatchSamples.load(150, 60.4, 99, 400, 5_242_880)), ["Most processor, 100% is one core: node 210%, MsMpEng 99%", "Most read and written: MsMpEng 5.0 MB/s",
      "Defender's own process: processor 99%, disk 5.0 MB/s"]);
    assert.deepEqual(WatchText.loadOf(WatchSamples.load(0, 0, 0, 0, 0)), ["Most processor, 100% is one core: none", "Most read and written: none", "Defender's own process: processor 0%, disk 0.0 MB/s"]);
    assert.deepEqual(WatchText.loadOf(new ToolReading("Error: No valid counters.", true)), ["The processes' load couldn't be read."]);
  });

  it("tells a counter it couldn't read from one that read zero, and a reader that failed from one that read", () => {
    assert.deepEqual(WatchText.loadOf(WatchSamples.load(150, 60.4, 99, 400, "")), ["Most processor, 100% is one core: node 210%, MsMpEng 99%", "Most read and written: not read",
      "Defender's own process: processor 99%, disk not read"]);
    assert.deepEqual(WatchText.loadOf(WatchSamples.load(0, " ", -1, 0, 0)), ["Most processor, 100% is one core: none", "Most read and written: none", "Defender's own process: processor not read, disk 0.0 MB/s"]);
    assert.deepEqual(WatchText.loadOf(WatchSamples.load("", "", "", "", "")), ["Most processor, 100% is one core: not read", "Most read and written: not read",
      "Defender's own process: processor not read, disk not read"]);
    assert.deepEqual([new ToolReading("Error: secret detail", false), new ToolReading("", false, true)].map(t => WatchText.loadOf(t)),
      [["The processes' load couldn't be read: typeperf failed."], ["The processes' load couldn't be read: typeperf didn't finish within 60 s."]]);
  });

  it("leaves the watch's own debugger and readers out of the busiest processes", () => {
    const own = String.raw`"(PDH-CSV 4.0)","\\HOST\Process(cdb)\% Processor Time","\\HOST\Process(typeperf)\% Processor Time","\\HOST\Process(wevtutil)\% Processor Time","\\HOST\Process(git)\% Processor Time","\\HOST\Process(cdb)\IO Data Bytes/sec"
"12/20/2026 19:00:00.000","14","2","1","3","629145"`;

    assert.deepEqual(WatchText.loadOf(new ToolReading(own, true)), ["Most processor, 100% is one core: git 3%", "Most read and written: none",
      "Defender's own process: processor not read, disk not read"]);
  });

  it("says whether Defender is scanning, from the last scan its log names", () => {

    assert.deepEqual([WatchSamples.event(1000), WatchSamples.event(1001), WatchSamples.event(1002), ""].map(t => WatchText.scanOf(new ToolReading(t, true))), ["Defender is scanning since 2026-12-20T19:00:00.1230000Z.",
      "Defender isn't scanning; its last scan ended at 2026-12-20T19:00:00.1230000Z.", "Defender isn't scanning; its last scan ended at 2026-12-20T19:00:00.1230000Z.", "Defender's log names no scan."]);
    assert.deepEqual([new ToolReading("Failed to read the log: access denied", false), new ToolReading("", false, true)].map(t => WatchText.scanOf(t)),
      ["Defender's log couldn't be read: wevtutil failed.", "Defender's log couldn't be read: wevtutil didn't finish within 60 s."]);
  });
});
