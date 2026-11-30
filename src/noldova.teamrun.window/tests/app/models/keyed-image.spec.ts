/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeyedImage } from "../../../src/app/models/keyed-image";
import { ViewedImage } from "../../../src/app/models/viewed-image";

describe("KeyedImage", () => {
  it("keeps an image with its key", () => {
    const image = new ViewedImage("k1", "c1", "photo.png", "image/png", "D:/images/photo.png", null);
    const keyed = new KeyedImage(4, image);

    expect([keyed.key, keyed.image]).toEqual([4, image]);
  });
});
