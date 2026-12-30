/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { AngularActivity } from "../angular-activity.ts";
import { MachineSample } from "../machine-sample.ts";

describe("the Angular activity record", () => {
  it("counts only the test browser's processes and forgets a failed count", async () => {
    const machine = new MachineSample();
    let calls = 0;
    let closed = 0;
    machine.observe({
      newBrowserCDPSession: async () => ({
        send: async method => {
          assert.equal(method, "SystemInfo.getProcessInfo");
          if (++calls > 1)
            throw new Error("browser closed");
          return { processInfo: [{}, {}] };
        },
        detach: async () => { closed++; }
      })
    });
    assert.equal(machine.read().browsers, null);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(machine.read().browsers, 2);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(machine.read().browsers, null);
    assert.equal(closed, 1);
  });

  for (const state of ["passed", "failed"]) {
    it("keeps the page's last gap and prints the samples only on failure: " + state, t => {
      const folder = mkdtempSync(path.join(tmpdir(), "angular-activity-"));
      t.after(() => rmSync(folder, { recursive: true }));
      const file = pathToFileURL(path.join(folder, "part.jsonl"));
      const lines: string[] = [];
      const recorder = new AngularActivity(file, line => lines.push(line));
      recorder.onTestRunStart();
      recorder.start("id", "chat.spec.ts");
      recorder.sample("id", { frames: 3, frameMs: 64, gapMs: 12345, commands: ["__vitest_screenshot 521ms"] }, true);
      recorder.onTestCaseResult({ id: "id", result: () => ({ state }) });
      recorder.onTestRunEnd([], [], state);
      const data = readFileSync(file, "utf8").trim().split("\n");
      assert.match(data.join("\n"), /"pageGapMs":12345/u);
      assert.match(lines[0] ?? "", /largest heartbeat gap 12345 ms, lowest free memory \d+ MiB/u);
      if (state === "failed") {
        assert.deepEqual(lines.slice(1), data);
        assert.match(lines.join("\n"), /chat.spec.ts.*"frames":3.*__vitest_screenshot 521ms/u);
      } else {
        assert.equal(lines.length, 1);
      }
    });
  }

  it("still reports an early failure when it cannot write its file", () => {
    const lines: string[] = [];
    const recorder = new AngularActivity(pathToFileURL(tmpdir()), line => lines.push(line));
    recorder.onTestRunStart();
    recorder.onTestRunEnd([], [new Error("a file failed to load")], "failed");
    assert.equal(lines.filter(line => line.includes("Could not write")).length, 1);
    assert.ok(lines.some(line => line.includes("nodeGapMs")));
  });
});
