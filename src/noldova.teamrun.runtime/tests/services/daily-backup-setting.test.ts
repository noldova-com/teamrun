/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FakeModuleDailyBackup } from "@noldova/desktop.runtime/testing";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type Event, EventName } from "@noldova/teamrun.protocol";
import { DailyBackupSetting } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";

@TestClass
export class DailyBackupSettingTests {
  @TestMethod
  public turnsTheDailyBackupOnByDefaultAndFollowsTheSetting(): void {
    const settings = new DeclaredSettings();
    const backup = new FakeModuleDailyBackup();

    DailyBackupSetting.follow(settings, backup, { publish: () => undefined });
    settings.write("teamrun.dailyBackup", false);
    settings.write("teamrun.dailyBackup", true);

    Assert.areEqual("[[true],[false],[true]]", JSON.stringify(backup.callsOf("turn")));
  }

  @TestMethod
  public leavesTheDailyBackupOffAtStartWhenThePersonTurnedItOff(): void {
    const settings = new DeclaredSettings();
    const backup = new FakeModuleDailyBackup();
    settings.write("teamrun.dailyBackup", false);

    DailyBackupSetting.follow(settings, backup, { publish: () => undefined });

    Assert.areEqual("[[false]]", JSON.stringify(backup.callsOf("turn")));
  }

  @TestMethod
  public publishesEachChangeUntilReleased(): void {
    const backup = new FakeModuleDailyBackup();
    const events: Event[] = [];

    const release = DailyBackupSetting.follow(new DeclaredSettings(), backup, { publish: t => void events.push(t) });
    backup.raiseChanged();
    release();
    backup.raiseChanged();

    Assert.areEqual(EventName.DailyBackupChanged, events.map(t => t.name).join());
  }
}
