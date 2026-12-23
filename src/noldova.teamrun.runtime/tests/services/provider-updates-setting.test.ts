/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderUpdateChoice } from "@noldova/teamrun.core";
import { ProviderUpdatesSetting, ToolUpdateChecks } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class ProviderUpdatesSettingTests {
  @TestMethod
  public updatesByItselfByDefaultAsksOnlyWhenThePersonChoseItAndTellsEachChange(): void {
    const settings = new DeclaredSettings();
    const setting = new ProviderUpdatesSetting(settings, new ToolUpdateChecks(settings));
    const told: string[] = [];
    setting.onChanged(() => told.push(`${setting.choice} ${String(setting.allowsUnasked)}`));

    Assert.areEqual(ProviderUpdateChoice.Automatically, setting.choice);
    Assert.isTrue(setting.allowsUnasked);
    settings.write("teamrun.providerUpdates", "Ask");
    settings.write("teamrun.providerUpdates", "Automatically");
    settings.writeFromWindow("desktop.updateChecks", "OnRequest");
    settings.writeFromWindow("desktop.updateChecks", "AtStart");

    Assert.areEqual("Ask true,Automatically true,Automatically false,Automatically true", told.join(","));
  }

  @TestMethod
  public startsWithTheChoiceAlreadyMade(): void {
    const settings = new DeclaredSettings();
    settings.write("teamrun.providerUpdates", "Ask");

    Assert.areEqual(ProviderUpdateChoice.Ask, new ProviderUpdatesSetting(settings, new ToolUpdateChecks(settings)).choice);
  }
}
