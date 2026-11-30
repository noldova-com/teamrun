/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ImageDimensions } from "../../../src/app/models/image-dimensions";
import { KeptSize } from "../../../src/app/models/kept-size";

describe("KeptSize", () => {
  it("keeps an image's size with its chat, or none", () => {
    const size = new ImageDimensions(640, 480);

    expect([new KeptSize("c1", size), new KeptSize(null, size)].map(t => [t.conversationId, t.size])).toEqual([["c1", size], [null, size]]);
  });
});
