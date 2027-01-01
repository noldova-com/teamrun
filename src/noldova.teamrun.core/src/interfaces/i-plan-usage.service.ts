/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PlanUsage, PlanWindow, UsageResets } from "@noldova/teamrun.protocol";

export interface IPlanUsageService {
  record(kind: string, providerId: string | null, windows: readonly PlanWindow[], readAt: string, plan?: string | null, resets?: UsageResets | null): PlanUsage;
  forgetLimitAsync(providerId: string): Promise<void>;
  forgetAccount(kind: string, providerId: string): void;
  accountOf(providerId: string | null): number;
  stop(kind: string, providerId: string | null, pool: string | null, resetsAt: string | null): void;
  whenKeptAsync(): Promise<void>;
  list(): readonly PlanUsage[];
  readWith(read: (kind: string, providerId: string | null) => Promise<PlanUsage | null>): void;
  renewAsync(providerIds: readonly string[]): Promise<boolean>;
}
