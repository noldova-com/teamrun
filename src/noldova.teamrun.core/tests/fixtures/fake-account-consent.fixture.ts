/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISharedMcpAccountConsent } from "@noldova/teamrun.core";

export class FakeAccountConsent implements ISharedMcpAccountConsent {
  public readonly asked: string[] = [];

  public allowsAsync(login: string, origin: string): Promise<boolean> {
    this.asked.push(`${login} ${origin}`);
    return Promise.resolve(true);
  }
}
