/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import type { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class EchoedTurn {
  public static of(listener: RecordingTurnListener, start: string): JsonReader {
    const echoed = listener.texts.find(t => t.startsWith(start));
    if (Object.isUndefined(echoed))
      throw new Error(`The turn echoed no text starting with ${start}.`);
    return JsonReader.parse(echoed);
  }

  public static setsOf(listener: RecordingTurnListener): string {
    return EchoedTurn.of(listener, "{\"methods\"").readStringArray("sets").filter(t => !t.startsWith("mode=")).sort().join(",");
  }
}
