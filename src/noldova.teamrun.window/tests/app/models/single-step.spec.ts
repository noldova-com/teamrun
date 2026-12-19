/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SingleStep } from "../../../src/app/models/single-step";

describe("SingleStep", () => {
  it("says its words beside its title only while it is closed", () => {
    const sent = new SingleStep(3, "To Bob", "Please check it.", "", true);

    expect([sent.textOf(false), sent.textOf(true)]).toEqual(["To Bob · Please check it.", "To Bob"]);
    expect([sent.sequence, sent.ending, sent.opens]).toEqual([3, "", true]);
  });

  it("says its title alone without words", () => {
    expect(new SingleStep(0, "Ran a command", "", "failed", true).textOf(false)).toBe("Ran a command");
  });
});
