/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ComputerZone } from "@noldova/teamrun.core";

import { RecordingLog } from "../../fixtures/recording-log.fixture.js";

@TestClass
export class ComputerZoneTests {
  @TestMethod
  public async readsTheZoneANewProcessHasAndLeavesThisOneAsItWas(): Promise<void> {
    const environment = { ...process.env };
    const zone = new ComputerZone(null, process.execPath, environment);
    const own = (): string => `${String(process.env["TZ"])} ${new Date(0).getHours()}`;
    const before = own();
    const read: string[] = [];
    for (const name of ["Asia/Tokyo", "UTC"]) {
      environment["TZ"] = name;
      read.push(await zone.readAsync());
    }

    Assert.areEqual("Asia/Tokyo,UTC", read.join());
    Assert.areEqual(before, own());
  }

  @TestMethod
  public async keepsTheZoneItHasAndSaysSoWhenItCannotReadOne(): Promise<void> {
    const log = new RecordingLog();

    Assert.areEqual(Intl.DateTimeFormat().resolvedOptions().timeZone, await new ComputerZone(log, "no-such-program").readAsync());
    Assert.areEqual(1, log.lines.filter(t => t.startsWith("The computer's time zone couldn't be read: ")).length);
  }
}
