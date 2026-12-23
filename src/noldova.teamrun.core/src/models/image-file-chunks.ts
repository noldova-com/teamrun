/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ImageFileChunk } from "./image-file-chunk.js";

export class ImageFileChunks {
  private static readonly NONE: Uint8Array = new Uint8Array(0);

  private readonly chunks: ImageFileChunk[] = [];
  private missed: ImageFileChunk | null = null;

  public read(offset: number, length: number): Uint8Array {
    const chunk = this.chunks.find(t => t.holds(offset, length));
    if (!Object.isUndefined(chunk))
      return chunk.read(offset, length);
    this.missed ??= new ImageFileChunk(offset, length, ImageFileChunks.NONE);
    return ImageFileChunks.NONE;
  }

  public add(chunk: ImageFileChunk): void {
    this.chunks.push(chunk);
  }

  public takeMissed(): ImageFileChunk | null {
    const missed = this.missed;
    this.missed = null;
    return missed;
  }
}
