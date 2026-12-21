/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryReadTurn } from "../../../src/app/models/history-read-turn";

describe("HistoryReadTurn", () => {
  it("answers whether its read may start, once, with the first answer it's given", async () => {
    const abort = new AbortController().signal;
    const [taken, dropped] = [new HistoryReadTurn(50, abort, () => true), new HistoryReadTurn(100, abort, () => false)];

    taken.give(true);
    taken.give(false);
    dropped.give(false);

    expect([taken.start, taken.abort === abort, taken.isAsked(), dropped.isAsked(), await taken.taken, await dropped.taken])
      .toEqual([50, true, true, false, true, false]);
  });
});
