/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SendAllowance {
  public readonly binding: string | null;

  public constructor(binding: string | null) {
    this.binding = binding;
  }
}
