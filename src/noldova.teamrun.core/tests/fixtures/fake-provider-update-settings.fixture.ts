/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IProviderUpdateSettings, ProviderUpdateChoice } from "@noldova/teamrun.core";

export class FakeProviderUpdateSettings implements IProviderUpdateSettings {
  private readonly listeners: (() => void)[] = [];

  public choice: ProviderUpdateChoice;
  public allowsUnasked: boolean = true;

  public constructor(choice: ProviderUpdateChoice = ProviderUpdateChoice.Automatically) {
    this.choice = choice;
  }

  public onChanged(listener: () => void): void {
    this.listeners.push(listener);
  }

  public tell(): void {
    for (const listener of this.listeners)
      listener();
  }
}
