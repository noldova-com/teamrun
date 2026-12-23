/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ToolCallStatus } from "@noldova/ui.components.angular";

import { SingleStep } from "../../../src/app/models/single-step";

describe("SingleStep", () => {
  it("says its words beside its title only while it is closed", () => {
    const sent = new SingleStep(3, "To Bob", "Please check it.", ToolCallStatus.Succeeded, "", true, true, false);

    expect([sent.textOf(false), sent.textOf(true)]).toEqual(["To Bob · Please check it.", "To Bob"]);
    expect([sent.sequence, sent.ending, sent.opens, sent.opensWhenCut]).toEqual([3, "", true, true]);
  });

  it("says its title alone without words", () => {
    expect(new SingleStep(0, "Ran a command", "", ToolCallStatus.Failed, "Failed", true, false, false).textOf(false)).toBe("Ran a command");
  });

  it("knows a running and a failed step", () => {
    const steps = [ToolCallStatus.Running, ToolCallStatus.Failed, ToolCallStatus.Succeeded].map(t => new SingleStep(0, "Ran a command", "", t, "", true, false, false));

    expect(steps.map(t => `${t.isRunning} ${t.isFailed}`)).toEqual(["true false", "false true", "false false"]);
  });
});
