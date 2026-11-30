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
  });
});
