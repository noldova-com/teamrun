/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { ClaudeMessageState } from "../../src/models/claude-message-state.js";
import { SdkMessages } from "../fixtures/sdk-messages.fixture.js";

@TestClass
export class ClaudeMessageStateTests {
  @TestMethod
  @TestData("queued", false, false, false)
  @TestData("started", true, false, false)
  @TestData("completed", false, true, false)
  @TestData("cancelled", false, false, true)
  @TestData("discarded", false, false, true)
  @TestData("refused", false, false, true)
  public readsWhatClaudeCodeSaysOfAMessage(state: string, isStarted: boolean, isCompleted: boolean, isDropped: boolean): void {
    const read = ClaudeMessageState.of(SdkMessages.messageState("u-1", state));

    Assert.areEqual(JSON.stringify(["u-1", state, isStarted, isCompleted, isDropped]),
      JSON.stringify([read?.uuid, read?.state, read?.isStarted, read?.isCompleted, read?.isDropped]));
  }

  @TestMethod
  public readsNothingFromAFrameWithoutItsFields(): void {
    Assert.isNull(ClaudeMessageState.of(SdkMessages.messageState(1, "started")));
    Assert.isNull(ClaudeMessageState.of(SdkMessages.messageState("u-1", null)));
  }
}
