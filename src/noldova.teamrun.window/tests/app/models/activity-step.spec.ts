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

  it("is a thought or a command only in that category", () => {
    const categories = [StepCategory.Thought, StepCategory.Command, StepCategory.Edit, StepCategory.Read, StepCategory.Search, StepCategory.Other];

    expect(categories.map(t => new ActivityStep(0, "Step", t, "dot", null, false, false)).map(t => [t.isThought, t.isCommand]))
      .toEqual([[true, false], [false, true], [false, false], [false, false], [false, false], [false, false]]);
  });
});
