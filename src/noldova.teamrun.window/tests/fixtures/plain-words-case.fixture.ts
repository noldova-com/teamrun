/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PlainWordsCase {
  public readonly kind: string;
  public readonly text: string;
  public readonly plain: string;

  public constructor(kind: string, text: string, plain: string) {
    this.kind = kind;
    this.text = text;
    this.plain = plain;
  }
}
