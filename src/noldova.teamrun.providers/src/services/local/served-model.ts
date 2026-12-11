/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ServedModel {
  public readonly address: string;
  public readonly model: string;
  public readonly window: number | null;

  public constructor(address: string, model: string, window: number | null) {
    this.address = address;
    this.model = model;
    this.window = window;
  }
}
