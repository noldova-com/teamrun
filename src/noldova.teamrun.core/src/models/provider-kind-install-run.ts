/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderKindInstallation } from "@noldova/teamrun.protocol";

import { ProviderUpdateOutcome } from "../enums/provider-update-outcome.js";

export class ProviderKindInstallRun {
  public readonly controller: AbortController = new AbortController();
  public received: number = 0;
  public total: number = 0;
  public cancellable: boolean = true;
  public waits: boolean = false;
  public outcome: ProviderUpdateOutcome = ProviderUpdateOutcome.Cancelled;
  public done: Promise<ProviderKindInstallation> | null = null;
}
