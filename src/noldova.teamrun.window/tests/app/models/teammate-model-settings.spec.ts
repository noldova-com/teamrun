/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TeammateModelSettings } from "../../../src/app/models/teammate-model-settings";

describe("TeammateModelSettings", () => {
  it("keeps a teammate's model, effort and speed", () => {
    const made = new TeammateModelSettings("gpt-5", "high", null);

    expect([made.model, made.effort, made.speed]).toEqual(["gpt-5", "high", null]);
  });
});
