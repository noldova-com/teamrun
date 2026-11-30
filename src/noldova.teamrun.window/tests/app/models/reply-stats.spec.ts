/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReplyStatRow } from "../../../src/app/models/reply-stat-row";
import { ReplyStats } from "../../../src/app/models/reply-stats";

describe("ReplyStats", () => {
  it("keeps a reply's label, note and stat rows", () => {
    const rows = [new ReplyStatRow("Tokens", "1,200")];
    const stats = new ReplyStats("gpt-5", null, rows);

    expect([stats.label, stats.note, stats.rows]).toEqual(["gpt-5", null, rows]);
  });
});
