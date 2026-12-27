/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AuthStatus, Provider } from "@noldova/teamrun.protocol";

export class CheckedProvider {
  public readonly provider: Provider;
  public readonly ownStatus: AuthStatus;
  public readonly recordedCheck: number | null;

  public constructor(provider: Provider, ownStatus: AuthStatus, recordedCheck: number | null) {
    this.provider = provider;
    this.ownStatus = ownStatus;
    this.recordedCheck = recordedCheck;
  }
}
