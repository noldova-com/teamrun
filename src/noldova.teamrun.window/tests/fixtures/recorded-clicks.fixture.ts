/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";
import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import recorded from "./recorded-clicks.json";
import { SampleData } from "./sample-data.fixture";

export class RecordedClicks {
  public static readonly providers: readonly string[] = ["Pi", "Model server"];
  public static readonly input: JsonObject = RecordedClicks.steps().readObject("input").toJson();

  public static started(provider: string): MessageDetail {
    return RecordedClicks.read(provider, "started", {});
  }

  public static ended(provider: string, fields: JsonObject): MessageDetail {
    return RecordedClicks.read(provider, "ended", fields);
  }

  private static read(provider: string, step: string, fields: JsonObject): MessageDetail {
    const payload = RecordedClicks.steps().readObject(provider).readObject(step).toJson();
    return new MessageDetail(0, DetailKind.Note, "browser_click", { ...payload, ...fields }, SampleData.timestamp);
  }

  private static steps(): JsonReader {
    return JsonReader.parse(JSON.stringify(recorded));
  }
}
