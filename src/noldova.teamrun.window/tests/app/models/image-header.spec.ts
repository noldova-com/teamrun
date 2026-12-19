/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ImageDimensions } from "../../../src/app/models/image-dimensions";
import { ImageHeader } from "../../../src/app/models/image-header";
import { DensePicture } from "../../fixtures/dense-picture.fixture";
import { ImageHeaders } from "../../fixtures/image-headers.fixture";

describe("ImageHeader", () => {
  const spliced = (data: string, offset: number, removed: number, ...bytes: number[]): string => {
    const decoded = [...atob(data)].map(t => t.charCodeAt(0));
    decoded.splice(offset, removed, ...bytes);
    return btoa(String.fromCharCode(...decoded));
  };
  const cut = (data: string, length: number): string => btoa(atob(data).slice(0, length));

  it("reads the size a picture shows at from its data, its pixels without a density, and none from data that isn't base64", () => {
    const drawn = DensePicture.canvas(600, 300);

    const cases: readonly [string, string][] = [["image/png", DensePicture.png(drawn, 144)], ["image/jpeg", DensePicture.jpeg(drawn, 108)],
      ["image/webp", DensePicture.webp(drawn, 144)], ["image/png", ImageHeaders.png(600, 300)], ["image/png", btoa(atob(ImageHeaders.png(600, 300)).slice(0, 24))], ["image/png", "%%%%"]];
    expect(cases.map(([mediaType, data]) => ImageHeader.shownSizeOf(mediaType, data)?.width)).toEqual([300, 400, 300, 600, 600, undefined]);
  });

  it("turns a JPEG's size by the orientation its EXIF gives, in both byte orders, and not by another tag or a cut one", () => {
    const tiff = (little: boolean, tag: number, orientation: number): number[] => {
      const two = (value: number): number[] => little ? [value % 256, value >> 8] : [value >> 8, value % 256];
      const four = (value: number): number[] => little ? [...two(value), 0, 0] : [0, 0, ...two(value)];
      return [...little ? [0x49, 0x49] : [0x4d, 0x4d], ...two(42), ...four(8), ...two(1), ...two(tag), ...two(3), ...four(1), ...two(orientation), 0, 0, 0, 0, 0, 0];
    };
    const sizeOf = (payload: readonly number[]): string => {
      const size = ImageHeader.sizeOf("image/jpeg", spliced(ImageHeaders.jpeg(600, 300), 2, 0, 0xff, 0xe1, 0, payload.length + 8, ...[0x45, 0x78, 0x69, 0x66, 0, 0], ...payload));
      return `${size?.width} x ${size?.height}`;
    };

    expect([tiff(true, 0x0112, 6), tiff(false, 0x0112, 8), tiff(true, 0x0112, 3), tiff(true, 0x0110, 6), tiff(true, 0x0112, 6).slice(0, 8)].map(t => sizeOf(t)))
      .toEqual(["300 x 600", "300 x 600", "600 x 300", "600 x 300", "600 x 300"]);
    expect(ImageHeader.sizeOf("image/jpeg", spliced(ImageHeaders.jpeg(600, 300), 2, 0, 0xff, 0xe1, 0, 4, 1, 1))).toEqual(new ImageDimensions(600, 300));
  });

  it("reads each format's size from its header, past a JPEG's fill bytes, bare markers and other segments", () => {
    const cases: readonly [string, string][] = [["image/png", ImageHeaders.png(600, 300)], ["image/gif", ImageHeaders.gif(600, 300)],
      ["image/webp", ImageHeaders.lossyWebp(600, 300)], ["image/webp", ImageHeaders.losslessWebp(600, 300)], ["image/webp", ImageHeaders.extendedWebp(600, 300)],
      ["image/jpeg", ImageHeaders.jpeg(600, 300)], ["image/jpeg", spliced(ImageHeaders.jpeg(600, 300), 2, 0, 0xff, 0xd0)]];

    expect(cases.map(([mediaType, data]) => ImageHeader.sizeOf(mediaType, data))).toEqual(cases.map(() => new ImageDimensions(600, 300)));
  });

  it("reads no size from data that isn't base64 or of a type it doesn't read", () => {
    expect(ImageHeader.sizeOf("image/png", "%%%%")).toBeNull();
    expect(ImageHeader.sizeOf("image/bmp", ImageHeaders.png(600, 300))).toBeNull();
  });

  it("reads no size from a header that is cut short, has the wrong signature or chunk, or gives no size", () => {
    const png = ImageHeaders.png(600, 300);
    const gif = ImageHeaders.gif(600, 300);
    const webp = ImageHeaders.lossyWebp(600, 300);
    const jpeg = ImageHeaders.jpeg(600, 300);
    const cases: readonly [string, string][] = [
      ["image/png", cut(png, 23)], ["image/png", spliced(png, 0, 1, 0x88)], ["image/png", spliced(png, 12, 1, 0x69)], ["image/png", ImageHeaders.png(0, 300)],
      ["image/gif", cut(gif, 9)], ["image/gif", spliced(gif, 0, 1, 0x48)], ["image/gif", ImageHeaders.gif(600, 0)],
      ["image/webp", cut(webp, 29)], ["image/webp", spliced(webp, 0, 1, 0x51)], ["image/webp", spliced(webp, 8, 1, 0x58)], ["image/webp", spliced(webp, 15, 1, 0x51)],
      ["image/jpeg", cut(jpeg, 3)], ["image/jpeg", spliced(jpeg, 0, 1, 0)], ["image/jpeg", spliced(jpeg, 1, 1, 0xd9)], ["image/jpeg", spliced(jpeg, 2, 1, 0)],
      ["image/jpeg", cut(jpeg, 30)], ["image/jpeg", ImageHeaders.jpeg(0, 300)]];

    expect(cases.map(([mediaType, data]) => ImageHeader.sizeOf(mediaType, data))).toEqual(cases.map(() => null));
  });
});
