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
  @TestData("queued", false, false)
  @TestData("started", true, false)
  @TestData("completed", false, false)
  @TestData("cancelled", false, true)
  @TestData("discarded", false, true)
  @TestData("refused", false, true)
  public readsWhatClaudeCodeSaysOfAMessage(state: string, isStarted: boolean, isDropped: boolean): void {
    const read = ClaudeMessageState.of(SdkMessages.messageState("u-1", state));

    Assert.areEqual(JSON.stringify(["u-1", state, isStarted, isDropped]), JSON.stringify([read?.uuid, read?.state, read?.isStarted, read?.isDropped]));
  }

  @TestMethod
  public readsNothingFromAFrameWithoutItsFields(): void {
    Assert.isNull(ClaudeMessageState.of(SdkMessages.messageState(1, "started")));
    Assert.isNull(ClaudeMessageState.of(SdkMessages.messageState("u-1", null)));
  }
}
