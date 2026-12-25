/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PlacedMessageRow } from "./placed-message-row";

export class LightMessageRow extends PlacedMessageRow {
  public get end(): string | null {
    return this.rowEnd();
  }
}
