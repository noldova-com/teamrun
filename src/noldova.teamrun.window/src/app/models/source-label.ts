/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

export class SourceLabel {
  public constructor(public readonly name: string, public readonly chat: string | null) {
  }

  public equals(other: SourceLabel): boolean {
    return this.name === other.name && this.chat === other.chat;
  }
}
