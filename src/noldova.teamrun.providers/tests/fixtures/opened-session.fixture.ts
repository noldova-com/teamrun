/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";

import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class OpenedSession {
  private static readonly OPENERS: readonly string[] = ["session/new", "session/load", "session/resume"];

  public static of(listener: RecordingTurnListener): string {
    const echoed = listener.texts.find(t => t.startsWith("{\"methods\""));
    const methods = Object.isUndefined(echoed) ? [] : JsonReader.parse(echoed).readStringArray("methods");
    return methods.filter(t => OpenedSession.OPENERS.includes(t)).at(-1) ?? "none";
  }
}
