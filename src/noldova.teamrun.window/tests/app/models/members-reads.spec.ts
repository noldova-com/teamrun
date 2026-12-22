/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MembersReads } from "../../../src/app/models/members-reads";

describe("MembersReads", () => {
  it("counts the reads that run, end and succeed", () => {
    const reads = MembersReads.none.start().start().end(false).end(true);

    expect([reads.running, reads.ended, reads.succeeded]).toEqual([0, 2, 1]);
  });

  it("tells a success only when it came after the earlier count", () => {
    const earlier = MembersReads.none.start().end(true).start();

    expect([earlier, earlier.end(false), earlier.end(true)].map(t => t.hasSucceededSince(earlier))).toEqual([false, false, true]);
  });

  it("is over once no read runs, or once one has ended even when the next has already started", () => {
    const earlier = MembersReads.none.start();

    expect([earlier, earlier.end(false), earlier.end(false).start(), MembersReads.none].map(t => t.isOverSince(earlier))).toEqual([false, true, true, true]);
  });
});
