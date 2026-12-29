/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { inject, Injectable } from "@angular/core";

import type { Provider } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ClockService } from "./clock.service";

@Injectable({ providedIn: "root" })
export class SignInChecksService {
  private readonly clock: ClockService = inject(ClockService);
  private readonly started: Map<string, number> = new Map();

  public isDue(provider: Provider, askedAt: number): boolean {
    const checkedAt = Object.isNull(provider.lastCheckedAt) ? 0 : Date.parse(provider.lastCheckedAt);
    return this.clock.now() - Math.max(checkedAt, askedAt, this.started.get(provider.id) ?? 0) >= Resources.signInCheckMilliseconds;
  }

  public start(providerId: string): void {
    this.started.set(providerId, this.clock.now());
  }
}
