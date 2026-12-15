/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";
import type { ActivityEntry } from "../../src/app/models/activity-entry";
import type { FormatterService } from "../../src/app/services/formatter.service";

export class ShownSteps {
  private readonly formatter: FormatterService;
  private readonly message: Message;

  public constructor(formatter: FormatterService, status: MessageStatus, details: readonly MessageDetail[]) {
    this.formatter = formatter;
    this.message = SampleData.withStatus(SampleData.reply, status, details);
  }

  public titles(): readonly string[] {
    return this.formatter.callsOf(this.message, this.formatter.activity(this.message), null).map(t => t.title);
  }

  public growingTitles(): readonly string[] {
    return this.formatter.callsOf(this.message, this.steps(), null, true).map(t => t.title);
  }

  public latest(): number | null {
    return this.formatter.latestStepOf(this.message, this.steps(), null, false)?.sequence ?? null;
  }

  private steps(): readonly ActivityEntry[] {
    return this.formatter.segments(this.message).flatMap(t => this.formatter.stepsIn(this.message, t));
  }
}
