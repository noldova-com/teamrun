/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LimitStop } from "./limit-stop.js";
import type { LimitedAccount } from "./limited-account.js";

export class UnsavedLimit {
  public readonly account: LimitedAccount;
  public readonly stop: LimitStop | null;

  public constructor(account: LimitedAccount, stop: LimitStop | null) {
    this.account = account;
    this.stop = stop;
  }
}
