/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SearchIndexStructure {
  private static readonly COOKIE_BYTES: number = 4;
  private static readonly FIELDS_PER_SEGMENT: number = 3;
  private readonly bytes: Buffer;
  private at: number = SearchIndexStructure.COOKIE_BYTES;

  private constructor(hex: string) {
    this.bytes = Buffer.from(hex, "hex");
  }

  public static isMerging(hex: string): boolean {
    const structure = new SearchIndexStructure(hex);
    const levels = structure.next();
    structure.skip(2);
    for (let level = 0; level < levels; level++) {
      if (structure.next() > 0)
        return true;
      structure.skip(structure.next() * SearchIndexStructure.FIELDS_PER_SEGMENT);
    }
    return false;
  }

  private next(): number {
    let value = 0;
    let byte: number;
    do {
      byte = this.bytes.readUInt8(this.at++);
      value = value * 128 + byte % 128;
    } while (byte >= 128);
    return value;
  }

  private skip(fields: number): void {
    for (let field = 0; field < fields; field++)
      this.next();
  }
}
