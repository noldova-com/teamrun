/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WakeTask } from "../../../src/app/models/wake-task";
import { WakeTaskRow } from "../../../src/app/models/wake-task-row";

describe("WakeTaskRow", () => {
  it("keeps a task, its label, and its output's call", () => {
    const task = new WakeTask("command", "npm test", "exited with code 1", null);
    const made = new WakeTaskRow(task, "Command npm test ended", null);

    expect([made.task, made.label, made.call]).toEqual([task, "Command npm test ended", null]);
  });

  it("opens only when its task left a text", () => {
    const rows = [null, " ", "3 passed"].map(t => new WakeTaskRow(new WakeTask("command", "npm test", null, t), "npm test", null));

    expect(rows.map(t => t.isOpenable)).toEqual([false, false, true]);
  });
});
