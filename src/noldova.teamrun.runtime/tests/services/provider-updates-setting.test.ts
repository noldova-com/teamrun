/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderUpdateChoice } from "@noldova/teamrun.core";
import { ProviderUpdatesSetting } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class ProviderUpdatesSettingTests {
  @TestMethod
  public updatesByItselfByDefaultAndAsksOnlyWhenThePersonChoseItAtEachCall(): void {
    const settings = new DeclaredSettings();
    const read = ProviderUpdatesSetting.readerOf(settings);

    Assert.areEqual(ProviderUpdateChoice.Automatically, read());
    settings.write("teamrun.providerUpdates", "Ask");
    Assert.areEqual(ProviderUpdateChoice.Ask, read());
    settings.write("teamrun.providerUpdates", "Automatically");
    Assert.areEqual(ProviderUpdateChoice.Automatically, read());
  }
}
