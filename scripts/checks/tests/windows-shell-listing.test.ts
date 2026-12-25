/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { describe, it } from "node:test";

import { ToolReading } from "../tool-reading.ts";
import { WindowsShellListing } from "../windows-shell-listing.ts";

describe("WindowsShellListing", () => {
  const listingOf = (script: string, limit?: number): WindowsShellListing =>
    new WindowsShellListing(spawn(process.execPath, ["-e", script], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true }), limit);

  it("reads each listing up to its end, also when it comes in pieces, and nothing of the one before", async () => {
    const listing = listingOf("let n = 0; process.stdin.on('data', () => { n++; process.stdout.write(`${n} 20000 1 command pwsh.exe\\r\\ne`, () => process.stdout.write('nd\\r\\n')); })");
    try {
      const signal = new AbortController().signal;

      assert.deepEqual([await listing.readAsync(signal), await listing.readAsync(signal)],
        [new ToolReading("1 20000 1 command pwsh.exe\r\nend\r\n", true), new ToolReading("2 20000 1 command pwsh.exe\r\nend\r\n", true)]);
    }
    finally {
      listing.stop();
    }
  });

  it("says that a silent listing took too long", async () => {
    const listing = listingOf("process.stdin.resume()", 50);
    try {
      assert.deepEqual(await listing.readAsync(new AbortController().signal), new ToolReading("", false, true));
    }
    finally {
      listing.stop();
    }
  });

  it("ends a reading at once when the listing ends by itself or can't start, and so does every later one", async () => {
    const ended = listingOf("process.stdin.once('data', () => process.exit(1))");
    const missing = new WindowsShellListing(spawn("teamrun-no-such-program", [], { stdio: ["pipe", "pipe", "ignore"] }));
    const signal = new AbortController().signal;

    assert.deepEqual([await ended.readAsync(signal), await ended.readAsync(signal), await missing.readAsync(signal)], Array.from({ length: 3 }, () => new ToolReading("", false)));
  });

  it("stops a reading when the tests end", async () => {
    const listing = listingOf("process.stdin.resume()");
    const ending = new AbortController();
    try {
      const reading = listing.readAsync(ending.signal);
      ending.abort();

      assert.deepEqual(await reading, new ToolReading("", false, false, true));
    }
    finally {
      listing.stop();
    }
  });
});
