/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReplyStatRow } from "../../../src/app/models/reply-stat-row";

describe("ReplyStatRow", () => {
  it("keeps a stat's label and value, by default not a part", () => {
    expect([new ReplyStatRow("Tokens", "1,200"), new ReplyStatRow("Input", "800", true)].map(t => [t.label, t.value, t.isPart]))
      .toEqual([["Tokens", "1,200", false], ["Input", "800", true]]);
  });
});
