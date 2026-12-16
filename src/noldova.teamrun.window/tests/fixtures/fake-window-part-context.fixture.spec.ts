/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { MethodName } from "@noldova/teamrun.protocol";

import { DeferredResponse } from "./deferred-response.fixture";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";

describe("FakeWindowPartContext", () => {
  it("records only the request still running when a signal that several requests shared aborts", async () => {
    const context = new FakeWindowPartContext();
    const method = FakeWindowPartContext.qualify(MethodName.MessagePage);
    const stop = new AbortController();
    const pending = new DeferredResponse();
    context.answer(MethodName.MessagePage, t => {
      if (t === "refused")
        throw new Error("Refused.");
      return t === "pending" ? pending.promise : "answer";
    });

    const answered = await context.requestAsync(method, "answered", stop.signal);
    await expect(context.requestAsync(method, "refused", stop.signal)).rejects.toThrow("Refused.");
    const waiting = context.requestAsync(method, "pending", stop.signal);
    stop.abort();

    await expect(waiting).rejects.toMatchObject({ code: FailureCode.Cancelled });
    await expect(context.requestAsync(method, "late", stop.signal)).rejects.toMatchObject({ code: FailureCode.Cancelled });
    expect([answered, context.cancelled.map(t => t.parameters)]).toEqual(["answer", ["pending"]]);
  });
});
