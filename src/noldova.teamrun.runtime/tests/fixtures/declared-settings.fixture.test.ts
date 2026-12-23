/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangesNotSavedException } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { DeclaredSettings } from "./declared-settings.fixture.js";

@TestClass
export class DeclaredSettingsTests {
  private static readonly SETTING: string = "teamrun.titleModel";

  @TestMethod
  public async waitsForAChangesSaveWhichIsInEffectAtOnce(): Promise<void> {
    const settings = new DeclaredSettings();
    const save = Promise.withResolvers<string | null>();
    settings.saving = save.promise;
    const steps: string[] = [];

    settings.write(DeclaredSettingsTests.SETTING, "provider/opus");
    const saved = settings.savedAsync().then(() => steps.push("saved"));
    await new Promise<void>(resolve => setImmediate(resolve));
    steps.push(String(settings.read(DeclaredSettingsTests.SETTING)));
    save.resolve(null);
    await saved;

    Assert.areEqual("provider/opus,saved", steps.join(","));
  }

  @TestMethod
  public async bringsTheLastSavedValueBackWhenASaveFailsAndSaysSoUntilALaterOneIsSaved(): Promise<void> {
    const settings = new DeclaredSettings();
    const told: string[] = [];
    settings.write(DeclaredSettingsTests.SETTING, "provider/opus");
    await settings.savedAsync();
    settings.onChanged(DeclaredSettingsTests.SETTING, t => told.push(String(t.value)));

    settings.saving = Promise.resolve("database or disk is full");
    settings.write(DeclaredSettingsTests.SETTING, "provider/sonnet");
    const failure = await Assert.throwsAsync(() => settings.savedAsync(), ChangesNotSavedException);
    await Assert.throwsAsync(() => settings.savedAsync(), ChangesNotSavedException);
    const back = settings.read(DeclaredSettingsTests.SETTING);
    settings.saving = Promise.resolve(null);
    settings.reset(DeclaredSettingsTests.SETTING);
    await settings.savedAsync();

    Assert.areEqual("database or disk is full", failure.reason);
    Assert.areEqual("provider/opus", back);
    Assert.areEqual("provider/sonnet,provider/opus", told.join(","));
    Assert.areEqual(String.empty, settings.read(DeclaredSettingsTests.SETTING));
  }

  @TestMethod
  public async keepsALaterChangeWhenTheSaveBeforeItFails(): Promise<void> {
    const settings = new DeclaredSettings();
    const first = Promise.withResolvers<string | null>();
    settings.saving = first.promise;
    settings.write(DeclaredSettingsTests.SETTING, "provider/opus");
    settings.saving = Promise.resolve(null);
    settings.write(DeclaredSettingsTests.SETTING, "provider/sonnet");

    first.resolve("database or disk is full");
    await settings.savedAsync();

    Assert.areEqual("provider/sonnet", settings.read(DeclaredSettingsTests.SETTING));
  }
}
