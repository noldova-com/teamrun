/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { posix } from "node:path";
import { PassThrough } from "node:stream";
import { mock } from "node:test";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CliCommandException } from "@noldova/desktop.cli";
import { CliPart } from "@noldova/teamrun.cli";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class AppImageAskCommandTests {
  @TestMethod
  @TestData("41 (A name) S 4 ) S 23 0 0", "/editor", "41,23")
  @TestData("41 (TeamRun) S 23 0 0", null, "41,23")
  @TestData("41 (TeamRun) S 35 0 0", "/TeamRun.AppImage", "41,23")
  @TestData("41 (TeamRun) S 1 0 0", null, "")
  @TestData(null, null, "")
  public async cancelsWhenTheRelayOrItsCallerEnds(stat: string | null, executable: string | null, expected: string): Promise<void> {
    const context = new RecordingCliContext();
    const probes: number[] = [];
    const input = new PassThrough();
    const environment = { APPIMAGE: "/TeamRun.AppImage", APPDIR: posix.dirname(posix.resolve(process.execPath)), ELECTRON_RUN_AS_NODE: "1" };
    await new CliPart(environment, input, "linux", {
      ppid: 41,
      kill: pid => {
        probes.push(pid);
        if (pid === 23)
          throw Object.assign(new Error("Caller ended"), { code: "ESRCH" });
        return true;
      }
    }).activateAsync(context);
    const read = mock.method(fs, "readFileSync", (path: string) => {
      if (path === "/proc/35/stat")
        return "35 (TeamRun.AppImage) S 23 0 0";
      Assert.areEqual("/proc/41/stat", path);
      if (Object.isNull(stat))
        throw new Error("The relay has ended.");
      return stat;
    });
    const link = mock.method(fs, "readlinkSync", (path: string) => {
      Assert.areEqual(executable === "/TeamRun.AppImage" ? "/proc/35/exe" : "/proc/23/exe", path);
      if (Object.isNull(executable))
        throw new Error("Access denied");
      return executable;
    });
    syncBuiltinESMExports();
    try {
      const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.ask", { teammate: "Alice", text: "-" },
        AbortSignal.timeout(5000)), CliCommandException);
      Assert.areEqual("Cancelled", failure.code);
      Assert.areEqual(expected, probes.join(","));
      Assert.areEqual(0, context.requests.length);
    }
    finally {
      link.mock.restore();
      read.mock.restore();
      syncBuiltinESMExports();
      input.destroy();
    }
  }
}
