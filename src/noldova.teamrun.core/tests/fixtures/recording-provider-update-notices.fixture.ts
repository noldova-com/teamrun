/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IProviderUpdateNotices } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";

export class RecordingProviderUpdateNotices implements IProviderUpdateNotices {
  public readonly lines: string[] = [];

  public offer(kind: string, name: string, version: string): void {
    this.add(`offer ${kind} ${name} ${version}`);
  }

  public withdraw(kind: string): void {
    this.add(`withdraw ${kind}`);
  }

  public updated(kind: string, name: string, version: string): void {
    this.add(`updated ${kind} ${name} ${version}`);
  }

  public failed(kind: string, name: string, version: string, reason: string): void {
    this.add(`failed ${kind} ${name} ${version}: ${reason}`);
  }

  public take(): string {
    return this.lines.splice(0).join("|");
  }

  private add(line: string): void {
    this.lines.push(line);
    ChangeSignal.notify();
  }
}
