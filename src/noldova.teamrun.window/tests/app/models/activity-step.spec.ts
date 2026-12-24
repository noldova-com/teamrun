/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepCategory } from "../../../src/app/enums/step-category";
import { ActivityStep } from "../../../src/app/models/activity-step";

describe("ActivityStep", () => {
  it("keeps a step's sequence, title, glyph, body and whether it failed or was denied", () => {
    const step = new ActivityStep(3, "Run tests", StepCategory.Command, "terminal", "npm test", true, false);

    expect([step.sequence, step.title, step.category, step.glyph, step.body, step.isFailed, step.isDenied])
      .toEqual([3, "Run tests", StepCategory.Command, "terminal", "npm test", true, false]);
  });
});
