/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CiLabel } from "../../../src/app/models/ci-label";

describe("CiLabel", () => {
  it("keeps a check's text and look", () => {
    const label = new CiLabel("Passed", "success");

    expect([label.text, label.look]).toEqual(["Passed", "success"]);
  });
});
