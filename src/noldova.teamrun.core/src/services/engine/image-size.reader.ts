/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

import "@noldova/context.core";
import { type ImageHeader, ImageHeaderReader } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class ImageSizeReader {
  private static readonly READ_CHUNK: number = 64 * 1024;
  private static readonly SVG_MEDIA_TYPE: string = "image/svg+xml";
  private static readonly UTF8: BufferEncoding = "utf8";
  private static readonly SVG_ROOT: RegExp =
    /^\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--(?:[^-]|-[^-])*-->|<!DOCTYPE[^>[]*(?:\[[^\]]*\])?\s*>)\s*)*<svg[\s/>]/;

  public static readBuffer(data: Buffer): ImageHeader | null {
    return ImageHeaderReader.read((offset, length) => data.subarray(offset, offset + length));
  }

  public static mediaTypeOf(data: Buffer): string | null {
    return ImageSizeReader.readBuffer(data)?.mediaType
      ?? (ImageSizeReader.SVG_ROOT.test(data.toString(ImageSizeReader.UTF8, 0, ImageSizeReader.READ_CHUNK)) ? ImageSizeReader.SVG_MEDIA_TYPE : null);
  }

  public static readFile(path: string): ImageHeader | null {
    const file = openSync(path, Resources.nonBlockingReadFlags);
    try {
      return fstatSync(file).isFile() ? ImageSizeReader.readOpened(file) : null;
    }
    finally {
      closeSync(file);
    }
  }

  public static readOpened(file: number): ImageHeader | null {
    let start = 0;
    let chunk = Buffer.alloc(0);
    return ImageHeaderReader.read((offset, length) => {
      if (offset < start || offset + length > start + chunk.length) {
        const buffer = Buffer.alloc(Math.max(length, ImageSizeReader.READ_CHUNK));
        chunk = buffer.subarray(0, readSync(file, buffer, 0, buffer.length, offset));
        start = offset;
      }
      return chunk.subarray(offset - start, offset - start + length);
    });
  }
}
