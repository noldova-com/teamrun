/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FakeModuleDailyBackup } from "@noldova/desktop.runtime/testing";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { EventName } from "@noldova/teamrun.protocol";
import { DailyBackupSetting } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";
import { RecordingEventSink } from "../fixtures/recording-event-sink.fixture.js";

@TestClass
export class DailyBackupSettingTests {
  @TestMethod
  public turnsTheDailyBackupOnByDefaultAndFollowsTheSetting(): void {
    const settings = new DeclaredSettings();
    const backup = new FakeModuleDailyBackup();

    DailyBackupSetting.follow(settings, backup, new RecordingEventSink());
    settings.write("teamrun.dailyBackup", false);
    settings.write("teamrun.dailyBackup", true);

    Assert.areEqual("[[true],[false],[true]]", JSON.stringify(backup.callsOf("turn")));
  }

  @TestMethod
  public leavesTheDailyBackupOffAtStartWhenThePersonTurnedItOff(): void {
    const settings = new DeclaredSettings();
    const backup = new FakeModuleDailyBackup();
    settings.write("teamrun.dailyBackup", false);

    DailyBackupSetting.follow(settings, backup, new RecordingEventSink());

    Assert.areEqual("[[false]]", JSON.stringify(backup.callsOf("turn")));
  }

  @TestMethod
  public publishesEachChangeUntilReleased(): void {
    const backup = new FakeModuleDailyBackup();
    const sink = new RecordingEventSink();

    const release = DailyBackupSetting.follow(new DeclaredSettings(), backup, sink);
    backup.raiseChanged();
    release();
    backup.raiseChanged();

    Assert.areEqual(EventName.DailyBackupChanged, sink.events.map(t => t.name).join());
  }
}
