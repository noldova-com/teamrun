/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class JoinedFilesCase {
  public constructor(public readonly onlyLast: boolean, public readonly received: boolean, public readonly answered: boolean) {
  }
}
