/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WakeTask } from "../../../src/app/models/wake-task";

describe("WakeTask", () => {
  it("keeps a task's kind, name, ending and text", () => {
    const made = new WakeTask("review", "PR 12", "merged", "Ready");

    expect([made.kind, made.name, made.ending, made.text]).toEqual(["review", "PR 12", "merged", "Ready"]);
    expect([made, new WakeTask("unreached", "Alice", null, null, "Bob")].map(t => t.teammateName)).toEqual([null, "Bob"]);
  });

  it("failed when it exited with an error, couldn't run or ended as failed, and not when it completed, was stopped or has no ending", () => {
    const endings = ["exited with code 1", "couldn't run: spawn npm ENOENT", "ended as failed", "exited with code 0", "ended as completed", "was ended by SIGTERM", null];

    expect(endings.map(t => new WakeTask("command", "Build", t, null).hasFailed)).toEqual([true, true, true, false, false, false, false]);
  });
});
