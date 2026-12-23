/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { TerminalSecrets } from "@noldova/teamrun.providers";

@TestClass
export class TerminalSecretsTests {
  @TestMethod
  public masksAWritesKeysOnlyWhileItsTerminalsLastReportSaysItWaitsForASecretAndKeepsACallMaskedOnceItWas(): void {
    const secrets = new TerminalSecrets();
    const write = { terminal_id: "t1", keys: "hunter2\r" };
    const before = secrets.inputOf("c0", "terminal_write", write);
    secrets.note({ terminal_id: "t1", is_awaiting_secret: true });
    secrets.note({ terminal_id: "t2", is_awaiting_secret: "yes" });
    secrets.note(null);
    const masked = secrets.inputOf("c1", "terminal_write", write);
    const repeated = secrets.inputOf("c7", "terminal_write", { ...write, explanation: "Sends hunter2" });
    const explained = secrets.inputOf("c8", "terminal_write", { ...write, explanation: "Signs in" });
    const run = secrets.inputOf("c2", "terminal_run", { terminal_id: "t1", command: "hunter2" });
    const other = secrets.inputOf("c3", "terminal_write", { terminal_id: "t2", keys: "ls\r" });
    const noKeys = secrets.inputOf("c4", "terminal_write", { terminal_id: "t1" });
    const notObject = secrets.inputOf("c5", "terminal_write", ["t1"]);
    secrets.note({ terminal_id: "t1", is_awaiting_secret: false });
    const again = secrets.inputOf("c1", "terminal_write", write);
    const after = secrets.inputOf("c6", "terminal_write", write);

    Assert.areEqual(JSON.stringify([
      write,
      { terminal_id: "t1", keys: CoreResources.maskedSecret },
      { terminal_id: "t1", keys: CoreResources.maskedSecret, explanation: ProtocolResources.hiddenSummary },
      { terminal_id: "t1", keys: CoreResources.maskedSecret, explanation: "Signs in" },
      { terminal_id: "t1", command: "hunter2" },
      { terminal_id: "t2", keys: "ls\r" },
      { terminal_id: "t1" },
      ["t1"],
      { terminal_id: "t1", keys: CoreResources.maskedSecret },
      write
    ]), JSON.stringify([before, masked, repeated, explained, run, other, noKeys, notObject, again, after]));
  }
}
