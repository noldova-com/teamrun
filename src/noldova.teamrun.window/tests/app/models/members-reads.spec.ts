/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MembersReads } from "../../../src/app/models/members-reads";

describe("MembersReads", () => {
  it("counts the reads that run, succeed and fail, and an overtaken one as neither", () => {
    const reads = MembersReads.none.start().start().start().start().succeed().fail().overtake();

    expect([reads.running, reads.succeeded, reads.failed]).toEqual([1, 1, 1]);
  });

  it("tells a success only when it came after the earlier count", () => {
    const earlier = MembersReads.none.start().succeed().start();

    expect([earlier, earlier.fail(), earlier.start().overtake(), earlier.succeed()].map(t => t.hasSucceededSince(earlier))).toEqual([false, false, false, true]);
  });

  it("tells a failure only when it came after the earlier count", () => {
    const earlier = MembersReads.none.start().fail().start();

    expect([earlier, earlier.succeed(), earlier.start().overtake(), earlier.fail()].map(t => t.hasFailedSince(earlier))).toEqual([false, false, false, true]);
  });

  it("is over once no read runs, or once one has failed even when the next has already started, but not while the read that overtook another runs", () => {
    const earlier = MembersReads.none.start();

    expect([earlier, earlier.fail(), earlier.fail().start(), earlier.start().overtake(), earlier.overtake()].map(t => t.isOverSince(earlier)))
      .toEqual([false, true, true, false, true]);
  });
});
