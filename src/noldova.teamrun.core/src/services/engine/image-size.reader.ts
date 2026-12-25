/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { FileHandle } from "node:fs/promises";

import "@noldova/context.core";
import { type ImageHeader, ImageHeaderReader } from "@noldova/teamrun.protocol";

import { ImageFileChunk } from "../../models/image-file-chunk.js";
import { ImageFileChunks } from "../../models/image-file-chunks.js";
import { Resources } from "../../resources.js";
import { HeldDatabases } from "../held-databases.js";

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
    if (HeldDatabases.includes(path))
      return null;
    const file = openSync(path, Resources.nonBlockingReadFlags);
    try {
      let start = 0;
      let chunk = Buffer.alloc(0);
      return !fstatSync(file).isFile() ? null : ImageHeaderReader.read((offset, length) => {
        if (offset < start || offset + length > start + chunk.length) {
          const buffer = Buffer.alloc(Math.max(length, ImageSizeReader.READ_CHUNK));
          chunk = buffer.subarray(0, readSync(file, buffer, 0, buffer.length, offset));
          start = offset;
        }
        return chunk.subarray(offset - start, offset - start + length);
      });
    }
    finally {
      closeSync(file);
    }
  }

  public static async readOpenedAsync(file: FileHandle): Promise<ImageHeader | null> {
    const chunks = new ImageFileChunks();
    let header = ImageHeaderReader.read((offset, length) => chunks.read(offset, length));
    for (let missed = chunks.takeMissed(); !Object.isNull(missed); missed = chunks.takeMissed()) {
      chunks.add(await ImageSizeReader.readChunkAsync(file, missed.start, Math.max(missed.length, ImageSizeReader.READ_CHUNK)));
      header = ImageHeaderReader.read((offset, length) => chunks.read(offset, length));
    }
    return header;
  }

  private static async readChunkAsync(file: FileHandle, start: number, length: number): Promise<ImageFileChunk> {
    const bytes = new Uint8Array(length);
    const read = await file.read(bytes, 0, length, start);
    return new ImageFileChunk(start, length, bytes.subarray(0, read.bytesRead));
  }
}
