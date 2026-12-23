/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";

@TestClass
export class UrgentChatsTests {
  @TestMethod
  @TestData(false, "chats.untilAsync('the reply', () => new Promise(() => undefined))", "waiting for the reply; no database call is open; running replies: 0; the log: ")
  @TestData(true, "chats.sendUrgentAsync('Stop')",
    "reading the settings for the urgent message; open database calls: transaction (begun, no statement runs); SELECT ")
  public async nameTheStepAndTheOpenDatabaseCallsWhenTheRunEndsInTheMiddle(holdsATransaction: boolean, step: string, told: string): Promise<void> {
    using directory = new TemporaryDirectory();
    const url = new URL("./urgent-chats.fixture.js", import.meta.url).href;
    const script = `import { setImmediate } from "node:timers/promises"; import { UrgentChats } from ${JSON.stringify(url)};
      const chats = await UrgentChats.createAsync(null);
      const { connection } = chats.context.database;
      if (${String(holdsATransaction)})
        await new Promise(resolve => void connection.runInTransactionAsync(() => { resolve(); return new Promise(() => undefined); }));
      void ${step};
      await setImmediate();
      process.exit(1);`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"],
      env: { ...process.env, TMPDIR: directory.path, TEMP: directory.path, TMP: directory.path } });
    let errors = "";
    run.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [ended] = await once(run, "close");

    Assert.areEqual(1, ended);
    Assert.isTrue(errors.startsWith(`A test still waited: ${told}`), errors);
  }
}
