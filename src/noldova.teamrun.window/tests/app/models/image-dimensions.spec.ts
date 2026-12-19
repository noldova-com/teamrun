/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ImageDimensions } from "../../../src/app/models/image-dimensions";

describe("ImageDimensions", () => {
  it("keeps its shape at another length of its longer side", () => {
    const sizes = [new ImageDimensions(1600, 900).withLength(800), new ImageDimensions(300, 600).withLength(400)];

    expect(sizes.map(t => [t.width, t.height])).toEqual([[800, 450], [200, 400]]);
  });

  it("keeps an image's width and height, and gives its width over its height", () => {
    const size = new ImageDimensions(1600, 900);

    expect([size.width, size.height, size.ratio, new ImageDimensions(300, 600).ratio]).toEqual([1600, 900, 16 / 9, 0.5]);
  });
});
