/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PersonFlag {
  public constructor(public readonly id: string, public readonly chatId: string, public readonly teammateId: string | null, public readonly messageId: string,
    public readonly line: string) {
  }
}
