/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ISharedMcpSecrets } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";

export class FakeSharedMcpSecrets implements ISharedMcpSecrets {
  public readonly values: Map<string, string> = new Map();
  public readonly reads: string[] = [];
  public readonly removed: string[] = [];
  public refusal: string | null = null;
  public removalRefusal: string | null = null;
  public refusesWithText: boolean = false;
  public hold: Promise<void> | null = null;
  public readHold: Promise<void> | null = null;

  public async readAsync(name: string): Promise<string | null> {
    this.reads.push(name);
    ChangeSignal.notify();
    if (!Object.isNull(this.readHold))
      await this.readHold;
    return this.answer(() => this.values.get(name) ?? null);
  }

  public async removeAsync(name: string): Promise<void> {
    if (!Object.isNull(this.hold))
      await this.hold;
    return this.answer(() => {
      this.removed.push(name);
      ChangeSignal.notify();
      this.values.delete(name);
    }, this.removalRefusal ?? this.refusal);
  }

  public isSetAsync(name: string): Promise<boolean> {
    return this.answer(() => this.values.has(name));
  }

  private answer<T>(action: () => T, refusal: string | null = this.refusal): Promise<T> {
    if (Object.isNull(refusal))
      return Promise.resolve(action());
    return Promise.reject(this.refusesWithText ? refusal : new Error(refusal));
  }
}
