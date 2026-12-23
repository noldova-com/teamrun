/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SaveKeyCase {
  public constructor(public readonly platform: string, public readonly keys: string, public readonly pressed: string) {
  }
}
