/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AcpSentCalls } from "@noldova/teamrun.providers";

@TestClass
export class AcpSentCallsTests {
  @TestMethod
  public addsOnlyWhatTheRequestLeavesOutOrHasEmptyFromWhatItsStepSaid(): void {
    const calls = new AcpSentCalls();
    calls.note("a", { sessionUpdate: "tool_call", toolCallId: "a", title: "Edit a.ts", kind: "edit", status: "pending", rawInput: { path: "a.ts" },
      content: [{ type: "diff", path: "a.ts", oldText: "a", newText: "b" }] });
    calls.note("a", { sessionUpdate: "tool_call_update", toolCallId: "a", status: "in_progress", rawInput: null, locations: [{ path: "a.ts" }] });

    const bare = calls.complete("a", { toolCallId: "a" });
    const own = calls.complete("a", { toolCallId: "a", title: "Write a.ts", rawInput: {}, content: [], locations: " " });
    const other = calls.complete("b", { toolCallId: "b", title: "Run" });

    Assert.areEqual(JSON.stringify({ toolCallId: "a", title: "Edit a.ts", kind: "edit", rawInput: { path: "a.ts" },
      content: [{ type: "diff", path: "a.ts", oldText: "a", newText: "b" }], locations: [{ path: "a.ts" }] }), JSON.stringify(bare));
    Assert.areEqual(JSON.stringify({ toolCallId: "a", title: "Write a.ts", rawInput: { path: "a.ts" }, content: [{ type: "diff", path: "a.ts", oldText: "a", newText: "b" }],
      locations: [{ path: "a.ts" }], kind: "edit" }), JSON.stringify(own));
    Assert.areEqual(JSON.stringify({ toolCallId: "b", title: "Run" }), JSON.stringify(other));
  }

  @TestMethod
  public forgetsAStepOnceItEndsOrIsDroppedAndEveryStepOnClear(): void {
    const calls = new AcpSentCalls();
    const request = { toolCallId: "a" };
    for (const id of ["a", "b", "c", "d"])
      calls.note(id, { title: id, rawInput: { id } });

    calls.note("a", { status: "completed" });
    calls.note("b", { status: "failed" });
    calls.forget("c");
    const forgotten = ["a", "b", "c"].map(t => JSON.stringify(calls.complete(t, {})));
    const kept = calls.complete("d", request);
    calls.clear();

    Assert.areEqual(JSON.stringify(["{}", "{}", "{}"]), JSON.stringify(forgotten));
    Assert.areEqual(JSON.stringify({ toolCallId: "a", title: "d", rawInput: { id: "d" } }), JSON.stringify(kept));
    Assert.isTrue(request === calls.complete("d", request));
  }
}
