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

export class RecordedSends {
  private static readonly recording: JsonReader = JsonReader.parse(
    readFileSync(join(process.cwd(), "src/noldova.teamrun.window/tests/fixtures/recorded-sends.json"), "utf8").replaceAll("{long}", "x".repeat(5000)));
  public static readonly input: JsonObject = RecordedSends.recording.readObject("input").toJson();
  public static readonly result: string = RecordedSends.recording.readString("result");

  public static of(provider: string): string {
    return JSON.stringify(RecordedSends.recording.readObject(provider).toJson());
  }
}
