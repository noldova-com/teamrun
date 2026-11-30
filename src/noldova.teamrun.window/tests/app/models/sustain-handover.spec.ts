/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SustainHandover } from "../../../src/app/models/sustain-handover";

describe("SustainHandover", () => {
  it("keeps what is carried over and what the next turn reads, or nothing", () => {
    expect([new SustainHandover(["plan.md"], "Read plan.md first."), new SustainHandover([], null)].map(t => [t.carried, t.reads]))
      .toEqual([[["plan.md"], "Read plan.md first."], [[], null]]);
  });
});
