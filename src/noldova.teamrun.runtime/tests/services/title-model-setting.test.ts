/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";
import { TitleModelSetting } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class TitleModelSettingTests {
  @TestMethod
  public readsTheChosenModelAtEachCallAndTheChatsOwnOnAValueThatIsNotAString(): void {
    const settings = new DeclaredSettings();
    const read = TitleModelSetting.readerOf(settings);

    Assert.areEqual(String.empty, read());
    settings.write("teamrun.titleModel", "provider/model");
    Assert.areEqual("provider/model", read());
    settings.write("teamrun.titleModel", 4);
    Assert.areEqual(String.empty, read());
  }

  @TestMethod
  public savesTheExactModelOfAMovingNameOnlyForItsOwnProvider(): void {
    const settings = new DeclaredSettings();
    const read = TitleModelSetting.readerOf(settings);
    const keep = TitleModelSetting.keeperOf(settings);
    const list = new ProviderModelList([new ProviderModel("opus-5", "Opus 5", "", null, false, null, null, null, {}, [], null, null, null, null, {}, ["opus"])], true);
    settings.write("teamrun.titleModel", "provider/opus");

    keep("other", list);
    const other = read();
    keep("provider", list);
    keep("provider", list);

    Assert.areEqual("provider/opus,provider/opus-5", [other, read()].join(","));
  }
}
