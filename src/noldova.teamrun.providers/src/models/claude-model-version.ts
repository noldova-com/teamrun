/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClaudeModelVersion {
  public readonly family: string;
  public readonly version: string;

  public constructor(family: string, version: string) {
    this.family = family;
    this.version = version;
  }

  public get displayName(): string {
    return `${this.family.charAt(0).toUpperCase()}${this.family.slice(1)} ${this.version}`;
  }
}
