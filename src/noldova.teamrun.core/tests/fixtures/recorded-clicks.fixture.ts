/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { JsonReader, type JsonObject } from "@noldova/context.json";

export class RecordedClicks {
  private static readonly recording: JsonReader = JsonReader.parse(
    readFileSync(join(process.cwd(), "src/noldova.teamrun.window/tests/fixtures/recorded-clicks.json"), "utf8"));
  public static readonly input: JsonObject = RecordedClicks.recording.readObject("input").toJson();

  public static started(provider: string): JsonObject {
    return RecordedClicks.recording.readObject(provider).readObject("started").toJson();
  }

  public static ended(provider: string): JsonObject {
    return RecordedClicks.recording.readObject(provider).readObject("ended").toJson();
  }
}
