/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class EnterSeen {
  public readonly main: boolean;
  public readonly page: boolean;

  public constructor(main: boolean, page: boolean) {
    this.main = main;
    this.page = page;
  }
}
