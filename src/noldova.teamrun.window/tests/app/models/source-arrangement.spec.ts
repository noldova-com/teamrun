/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SourceArrangement } from "../../../src/app/models/source-arrangement";
import { SourcePlace } from "../../../src/app/models/source-place";

describe("SourceArrangement", () => {
  it("places a message it doesn't hold after nothing, in no group and with no empty reply", () => {
    const arrangement = new SourceArrangement([]);

    expect([arrangement.placeOf("m1"), arrangement.runOf("m1"), arrangement.runBefore("m1"), arrangement.emptyRepliesTo("m1"), arrangement.answeredBy("m1")])
      .toEqual([new SourcePlace(0, null), null, null, [], null]);
  });
});
