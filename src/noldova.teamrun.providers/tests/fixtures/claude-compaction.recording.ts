/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { FakeQueryStep } from "./fake-claude-query.fixture.js";
import { SdkMessages } from "./sdk-messages.fixture.js";
import { StampedStep } from "./stamped-step.fixture.js";

const session = "s-531";
const model = "claude-haiku-5-5";
const reply = "eight. It is the number of bits in a byte.";
const boundary = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const summary = "This session is being continued from a previous conversation that ran out of context.";

export class ClaudeCompactionRecording {
  public static readonly atReplyStart: readonly FakeQueryStep[] = [
    SdkMessages.sessionState(session, "running"),
    SdkMessages.init(session, "none", null, []),
    SdkMessages.status(session),
    { ...SdkMessages.status(session), status: null, compact_result: "success" },
    { ...SdkMessages.compactBoundary(session, boundary), compact_metadata: { trigger: "auto", pre_tokens: 8902, post_tokens: 1722 } },
    {
      ...SdkMessages.user("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", [{ type: "text", text: summary }]),
      session_id: session,
      isSynthetic: true
    },
    new StampedStep(SdkMessages.messageStart(session, "cccccccc-cccc-4ccc-8ccc-cccccccccccc")),
    new StampedStep(SdkMessages.assistant("cccccccc-cccc-4ccc-8ccc-cccccccccccc", [SdkMessages.text(reply)], model)),
    new StampedStep(SdkMessages.success(session, reply)),
    SdkMessages.sessionState(session, "idle")
  ];
}
