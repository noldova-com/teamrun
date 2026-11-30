/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolCall, ToolCallKind, ToolCallStatus } from "@noldova/ui.components.angular";

import { ActivityRow } from "../../../src/app/models/activity-row";

describe("ActivityRow", () => {
  it("keeps its key with a tool call, or text alone", () => {
    const call = new ToolCall("1", "ls", ToolCallKind.RunCommand, ToolCallStatus.Running);

    expect([new ActivityRow("a", call, ""), new ActivityRow("b", null, "Thinking")].map(t => [t.key, t.call, t.text]))
      .toEqual([["a", call, ""], ["b", null, "Thinking"]]);
  });
});
