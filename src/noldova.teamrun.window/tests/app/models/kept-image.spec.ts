/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { KeptImage } from "../../../src/app/models/kept-image";
import { ViewedImage } from "../../../src/app/models/viewed-image";

describe("KeptImage", () => {
  it("keeps an image and its size in bytes", () => {
    const image = new ViewedImage("k1", "c1", "photo.png", "image/png", "D:/images/photo.png", null);
    const kept = new KeptImage(image, 2048);

    expect([kept.image, kept.bytes]).toEqual([image, 2048]);
  });
});
