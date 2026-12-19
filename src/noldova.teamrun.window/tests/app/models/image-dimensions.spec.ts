/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ImageHeaderReader } from "@noldova/teamrun.protocol";

import { ImageDimensions } from "../../../src/app/models/image-dimensions";
import { DensePicture } from "../../fixtures/dense-picture.fixture";
import { ImageHeaders } from "../../fixtures/image-headers.fixture";

describe("ImageDimensions", () => {
  it("reads the size a picture shows at from its data, its pixels without a density, and none from data that isn't a picture", () => {
    const drawn = DensePicture.canvas(600, 300);
    const cases = [DensePicture.png(drawn, 144), DensePicture.jpeg(drawn, 108), DensePicture.webp(drawn, 144), DensePicture.exifJpeg(drawn, 144, 6),
      ImageHeaders.png(600, 300), ImageHeaders.gif(600, 300), btoa("no picture"), "%%%%"];

    expect(cases.map(t => ImageDimensions.ofData(t)).map(t => Object.isNull(t) ? null : [t.width, t.height]))
      .toEqual([[300, 150], [400, 200], [300, 150], [150, 300], [600, 300], [600, 300], null, null]);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("reads each format's size as the browser draws it, turned by orientation %i", async orientation => {
    const drawn = DensePicture.canvas(60, 30);
    const pictures = [["image/png", DensePicture.turnedPng(drawn, orientation)], ["image/jpeg", DensePicture.exifJpeg(drawn, 72, orientation)],
      ["image/webp", DensePicture.webp(drawn, 72, orientation)]] as const;
    const sizes = await Promise.all(pictures.map(async ([mediaType, data]) => {
      const image = new Image();
      image.src = `data:${mediaType};base64,${data}`;
      await image.decode();
      const header = ImageHeaderReader.readBase64(data);
      return [`${mediaType} ${header?.width} x ${header?.height}`, `${mediaType} ${image.naturalWidth} x ${image.naturalHeight}`] as const;
    }));

    expect(sizes.map(([read]) => read)).toEqual(sizes.map(([, decoded]) => decoded));
    expect(sizes[1]?.[1]).toBe(orientation > 4 ? "image/jpeg 30 x 60" : "image/jpeg 60 x 30");
  });

  it("keeps its shape at another length of its longer side", () => {
    const sizes = [new ImageDimensions(1600, 900).withLength(800), new ImageDimensions(300, 600).withLength(400)];

    expect(sizes.map(t => [t.width, t.height])).toEqual([[800, 450], [200, 400]]);
  });

  it("keeps an image's width and height, and gives its width over its height", () => {
    const size = new ImageDimensions(1600, 900);

    expect([size.width, size.height, size.ratio, new ImageDimensions(300, 600).ratio]).toEqual([1600, 900, 16 / 9, 0.5]);
  });
});
