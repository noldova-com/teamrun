/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CrashModule {
  public readonly name: string;
  private readonly start: bigint;
  private readonly size: bigint;

  public constructor(name: string, start: bigint, size: bigint) {
    this.name = name;
    this.start = start;
    this.size = size;
  }

  public contains(address: bigint): boolean {
    return address >= this.start && address < this.start + this.size;
  }

  public placeOf(address: bigint): string {
    return `${this.name}+0x${(address - this.start).toString(16)}`;
  }
}
