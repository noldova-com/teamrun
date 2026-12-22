/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleSettings } from "@noldova/desktop.runtime";
import type { JsonValue } from "@noldova/context.json";
import { type IProviderUpdateSettings, ProviderUpdateChoice } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";
import type { ToolUpdateChecks } from "./tool-update-checks.js";

export class ProviderUpdatesSetting implements IProviderUpdateSettings {
  private readonly checks: ToolUpdateChecks;
  private readonly listeners: (() => void)[] = [];
  private current: ProviderUpdateChoice;

  public constructor(settings: IModuleSettings, checks: ToolUpdateChecks) {
    this.checks = checks;
    this.current = ProviderUpdatesSetting.choiceOf(settings.read(Resources.providerUpdatesSetting));
    settings.onChanged(Resources.providerUpdatesSetting, t => {
      this.current = ProviderUpdatesSetting.choiceOf(t.value);
      this.changed();
    });
    checks.onChosen(() => this.changed());
  }

  public get choice(): ProviderUpdateChoice {
    return this.current;
  }

  public get allowsUnasked(): boolean {
    return !this.checks.isOff;
  }

  public onChanged(listener: () => void): void {
    this.listeners.push(listener);
  }

  private changed(): void {
    for (const listener of this.listeners)
      listener();
  }

  private static choiceOf(value: JsonValue): ProviderUpdateChoice {
    return value === ProviderUpdateChoice.Ask ? ProviderUpdateChoice.Ask : ProviderUpdateChoice.Automatically;
  }
}
