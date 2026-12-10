/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, openSync, readSync } from "node:fs";
import "@noldova/context.core";
import { LocalResources } from "./local-resources.js";

export class GgufHeader {
  private readonly descriptor: number;
  private position: number = 0;

  private constructor(descriptor: number) {
    this.descriptor = descriptor;
  }

  public static contextLengthOf(file: string): number | null {
    let descriptor: number;
    try {
      descriptor = openSync(file, "r");
    }
    catch {
      return null;
    }
    try {
      return new GgufHeader(descriptor).readContextLength();
    }
    catch {
      return null;
    }
    finally {
      closeSync(descriptor);
    }
  }

  private readContextLength(): number | null {
    if (this.take(4).toString("latin1") !== LocalResources.ggufMagic || this.readUint32() < LocalResources.ggufFirstVersion)
      return null;
    this.readUint64();
    const count = this.readUint64();
    let architecture: string | null = null;
    for (let index = 0; index < count && this.position < LocalResources.ggufReadLimit; index++) {
      const key = this.readString();
      const type = this.readUint32();
      if (key === LocalResources.ggufArchitectureKey && type === LocalResources.ggufStringType) {
        architecture = this.readString();
        continue;
      }
      if (!Object.isNull(architecture) && key === architecture + LocalResources.ggufContextSuffix && LocalResources.ggufIntegerTypes.includes(type)) {
        const length = this.readInteger(type);
        return length > 0 ? length : null;
      }
      this.skip(type);
    }
    return null;
  }

  private skip(type: number): void {
    if (type === LocalResources.ggufStringType) {
      this.readString();
      return;
    }
    if (type === LocalResources.ggufArrayType) {
      const itemType = this.readUint32();
      const items = this.readUint64();
      const size = LocalResources.ggufSizes[itemType];
      if (Object.isUndefined(size)) {
        for (let index = 0; index < items && this.position < LocalResources.ggufReadLimit; index++)
          this.skip(itemType);
        return;
      }
      this.position += size * items;
      return;
    }
    const size = LocalResources.ggufSizes[type];
    if (Object.isUndefined(size))
      throw new RangeError(LocalResources.formatGgufType(type));
    this.position += size;
  }

  private readInteger(type: number): number {
    const size = LocalResources.ggufSizes[type];
    if (Object.isUndefined(size))
      throw new RangeError(LocalResources.formatGgufType(type));
    const bytes = this.take(size);
    const signed = LocalResources.ggufSignedTypes.includes(type);
    if (bytes.length === 8)
      return Number(signed ? bytes.readBigInt64LE() : bytes.readBigUInt64LE());
    return signed ? bytes.readIntLE(0, bytes.length) : bytes.readUIntLE(0, bytes.length);
  }

  private readString(): string {
    return this.take(this.readUint64()).toString("utf8");
  }

  private readUint32(): number {
    return this.take(4).readUInt32LE();
  }

  private readUint64(): number {
    return Number(this.take(8).readBigUInt64LE());
  }

  private take(length: number): Buffer {
    if (length > LocalResources.ggufReadLimit)
      throw new RangeError(LocalResources.formatGgufLength(length));
    const bytes = Buffer.alloc(length);
    if (readSync(this.descriptor, bytes, 0, length, this.position) < length)
      throw new RangeError(LocalResources.formatGgufLength(length));
    this.position += length;
    return bytes;
  }
}
