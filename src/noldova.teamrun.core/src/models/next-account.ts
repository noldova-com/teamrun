/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@noldova/teamrun.protocol";

export class NextAccount {
  public readonly provider: Provider | null;
  public readonly canReply: boolean;

  public constructor(provider: Provider | null, canReply: boolean) {
    this.provider = provider;
    this.canReply = canReply;
  }
}
