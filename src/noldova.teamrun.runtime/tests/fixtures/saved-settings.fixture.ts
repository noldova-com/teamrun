/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { SettingKind, SettingType } from "@noldova/desktop.protocol";

import { DeclaredSettings } from "./declared-settings.fixture.js";

export class SavedSettings {
  private static readonly RETIRED: readonly string[] = ["teamrun.showWakeReason"];

  public static types(): ReadonlyMap<string, SettingType> {
    const file = join(dirname(fileURLToPath(import.meta.resolve("@noldova/teamrun/package.json"))), "settings.json");
    return new Map(JsonReader.parse(readFileSync(file, "utf8"), file).readObjectArray("settings")
      .map((t): [string, SettingType] => [t.readString("name"), SettingType.fromJson(t.readObject("type").toJson())])
      .filter(([, type]) => type.kind !== SettingKind.Action));
  }

  public static refusedOf(saved: JsonObject, types: ReadonlyMap<string, SettingType>): readonly string[] {
    return SavedSettings.keptOf(saved).filter(([name, value]) => types.get(name)?.accepts(value) !== true).map(([name]) => name);
  }

  public static loadOf(saved: JsonObject): DeclaredSettings {
    const settings = new DeclaredSettings();
    for (const [name, value] of SavedSettings.keptOf(saved))
      settings.writeFromWindow(name, value);
    return settings;
  }

  public static changedOf(saved: JsonObject, settings: DeclaredSettings): readonly string[] {
    return SavedSettings.keptOf(saved).filter(([name, value]) => JSON.stringify(settings.readAsWindow(name)) !== JSON.stringify(value)).map(([name]) => name);
  }

  private static keptOf(saved: JsonObject): [string, JsonObject[string]][] {
    return Object.entries(saved).filter(([name]) => !SavedSettings.RETIRED.includes(name));
  }
}
