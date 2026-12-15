/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReplyFacts {
  public constructor(public readonly showsSomething: boolean, public readonly texts: readonly string[], public readonly writing: string,
    public readonly answersChat: boolean, public readonly files: readonly string[]) {
  }
}
