/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AllowedOrigins {
  public readonly viewId: string;
  public readonly origins: readonly string[];

  public constructor(viewId: string, origins: readonly string[]) {
    this.viewId = viewId;
    this.origins = origins;
  }
}
