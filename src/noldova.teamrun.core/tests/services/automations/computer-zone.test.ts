/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class ComputerZoneTests {
  @TestMethod
  public readsTheZoneFreshAndLetsTheDatesFollow(): void {
    const script = `import { ComputerZone } from "@noldova/teamrun.core";
      const zone = new ComputerZone();
      const read = () => [zone.read(), new Date(0).getHours()].join(" ");
      const own = read();
      process.env.TZ = "Asia/Tokyo";
      const tokyo = read();
      process.env.TZ = "UTC";
      const utc = read();
      delete process.env.TZ;
      console.log(JSON.stringify([tokyo, utc, own === read(), "TZ" in process.env]));`;
    const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "TZ"));

    const run = spawnSync(process.execPath, ["--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8", env: environment });

    Assert.areEqual(JSON.stringify(["Asia/Tokyo 9", "UTC 0", true, false]), run.stdout.trim(), run.stderr);
  }
}
