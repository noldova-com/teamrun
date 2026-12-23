/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { DetailKind, MessageDetail } from "@noldova/teamrun.protocol";

import recorded from "./recorded-sends.json";
import { SampleData } from "./sample-data.fixture";

export class RecordedSends {
  public static readonly providers: readonly string[] = ["Pi", "Model server"];

  public static of(provider: string): MessageDetail {
    const steps = JsonReader.parse(JSON.stringify(recorded).replaceAll("{long}", "x".repeat(5000)));
    return new MessageDetail(0, DetailKind.Note, "teamrun_send_message", steps.readObject(provider).toJson(), SampleData.timestamp);
  }
}
