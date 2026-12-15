/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SenderEnvironment } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class RemoveFlagCommandTests {
  @TestMethod
  public async removesTheFlagUnderTheTurnsToken(): Promise<void> {
    const context = await RecordingCliContext.activateAsync(SenderEnvironment.of("token-1"));
    context.answer("teamrun.personFlagRemove", () => null);

    const removed = await context.runAsync("teamrun.removeFlag", { flagId: "f1" });

    Assert.areEqual("Removed flag f1.", removed.text);
    Assert.areEqual(JSON.stringify([{ senderToken: "token-1", flagId: "f1" }]), JSON.stringify(context.payloadsOf("teamrun.personFlagRemove")));
  }
}
