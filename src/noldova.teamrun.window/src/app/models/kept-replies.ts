/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KeptReplies {
  public constructor(public readonly ids: ReadonlySet<string>, public readonly isReaderAtEnd: boolean) {
  }
}
