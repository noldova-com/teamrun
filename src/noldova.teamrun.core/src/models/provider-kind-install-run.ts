/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderKindInstallation } from "@noldova/teamrun.protocol";

import { ProviderUpdateOutcome } from "../enums/provider-update-outcome.js";
import type { IUnaskedUpdate } from "../interfaces/i-unasked-update.js";

export class ProviderKindInstallRun {
  public readonly wanted: string | null;
  public readonly unasked: IUnaskedUpdate | null;
  public readonly controller: AbortController = new AbortController();
  public received: number = 0;
  public total: number = 0;
  public cancellable: boolean = true;
  public waits: boolean = false;
  public outcome: ProviderUpdateOutcome = ProviderUpdateOutcome.Cancelled;
  public refusal: string = "";
  public looksAgain: boolean = false;
  public installed: string | null;
  public done: Promise<ProviderKindInstallation> | null = null;

  public constructor(wanted: string | null = null, unasked: IUnaskedUpdate | null = null) {
    this.wanted = wanted;
    this.unasked = unasked;
    this.installed = wanted;
  }

  public drop(): void {
    if (Object.isNull(this.unasked) || !this.cancellable)
      return;
    this.outcome = ProviderUpdateOutcome.Dropped;
    this.looksAgain = true;
    this.controller.abort();
  }

  public supersede(refusal: string, looksAgain: boolean): void {
    this.outcome = ProviderUpdateOutcome.Superseded;
    this.refusal = refusal;
    this.looksAgain = looksAgain;
  }
}
