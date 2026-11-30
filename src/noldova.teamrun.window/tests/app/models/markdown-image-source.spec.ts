/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MarkdownImageSource } from "../../../src/app/models/markdown-image-source";
import { ViewedImage } from "../../../src/app/models/viewed-image";

describe("MarkdownImageSource", () => {
  it("keeps an image with the source its Markdown named", () => {
    const image = new ViewedImage("k1", "c1", "photo.png", "image/png", "D:/images/photo.png", null);
    const source = new MarkdownImageSource("./photo.png", image);

    expect([source.source, source.image]).toEqual(["./photo.png", image]);
  });
});
