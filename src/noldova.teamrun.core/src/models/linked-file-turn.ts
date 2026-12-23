/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LinkedFileTurn {
  public read: Promise<unknown> | null = null;
  public isLate: boolean = false;
}
