/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { IModuleSettings } from "@noldova/desktop.runtime";
import type { IToolUpdateChecks } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class ToolUpdateChecks implements IToolUpdateChecks {
  private readonly listeners: (() => void)[] = [];
  private readonly choiceListeners: (() => void)[] = [];
  private choice: string;
  private isKnown: boolean;
  private hasChecked: boolean = false;

  public constructor(settings: IModuleSettings) {
    this.choice = ToolUpdateChecks.choiceOf(settings.read(Resources.updateChecksSetting));
    this.isKnown = settings.isDeviceKnown;
    settings.onChanged(Resources.updateChecksSetting, t => this.choose(ToolUpdateChecks.choiceOf(t.value)));
    if (!this.isKnown)
      settings.onDeviceKnown(() => this.know());
  }

  public get isOff(): boolean {
    return this.choice !== Resources.automaticUpdateChecks && this.choice !== Resources.atStartUpdateChecks;
  }

  public takeCheck(): boolean {
    const allows = this.allows();
    if (allows)
      this.hasChecked = true;
    return allows;
  }

  public onAllowed(listener: () => void): void {
    this.listeners.push(listener);
  }

  public onChosen(listener: () => void): void {
    this.choiceListeners.push(listener);
  }

  private know(): void {
    this.isKnown = true;
    this.raiseAllowed(false);
  }

  private choose(choice: string): void {
    const allowed = this.allows();
    this.choice = choice;
    for (const listener of this.choiceListeners)
      listener();
    this.raiseAllowed(allowed);
  }

  private raiseAllowed(wasAllowed: boolean): void {
    if (wasAllowed || !this.allows())
      return;
    for (const listener of this.listeners)
      listener();
  }

  private allows(): boolean {
    return this.isKnown && (this.choice === Resources.automaticUpdateChecks || (this.choice === Resources.atStartUpdateChecks && !this.hasChecked));
  }

  private static choiceOf(value: JsonValue): string {
    return Object.isString(value) ? value : Resources.automaticUpdateChecks;
  }
}
