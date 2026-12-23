/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDailyBackup, IModuleSettings } from "@noldova/desktop.runtime";
import type { IEventSink } from "@noldova/teamrun.core";
import { Event, EventName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class DailyBackupSetting {
  public static follow(settings: IModuleSettings, backup: IModuleDailyBackup, events: IEventSink): () => void {
    const release = backup.onChanged(() => events.publish(new Event(EventName.DailyBackupChanged, null)));
    settings.onChanged(Resources.dailyBackupSetting, t => backup.turn(t.value === true));
    backup.turn(settings.read(Resources.dailyBackupSetting) === true);
    return release;
  }
}
