/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ISharedMcpAccountConsent, type ISharedMcpAccounts, SharedMcpAccess } from "@noldova/teamrun.core";
import type { SharedMcpAccount } from "@noldova/teamrun.protocol";

export class FakeSharedMcpAccounts implements ISharedMcpAccounts {
  public readonly reads: SharedMcpAccount[] = [];
  public readonly directories: (string | null)[] = [];
  public readonly consents: (ISharedMcpAccountConsent | null)[] = [];
  public access: SharedMcpAccess = SharedMcpAccess.granted("github-token-7c41a9", null);
  public refusal: string | null = null;
  public hold: ((consent: ISharedMcpAccountConsent | null) => Promise<void>) | null = null;

  public async accessAsync(account: SharedMcpAccount, workingDirectory: string | null, consent: ISharedMcpAccountConsent | null): Promise<SharedMcpAccess> {
    this.reads.push(account);
    this.directories.push(workingDirectory);
    this.consents.push(consent);
    if (!Object.isNull(this.hold))
      await this.hold(consent);
    if (!Object.isNull(this.refusal))
      throw new Error(this.refusal);
    return this.access;
  }
}
