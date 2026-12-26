/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Socket } from "node:net";

export class PipeDouble extends Socket {
  public releases: number = 0;

  public override unref(): this {
    this.releases++;
    return super.unref();
  }

  public override _read(): void {
    return;
  }
}
