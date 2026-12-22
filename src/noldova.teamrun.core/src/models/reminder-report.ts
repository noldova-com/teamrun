/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnReminder } from "./turn-reminder.js";

export class ReminderReport {
  public readonly sessionId: string;
  public readonly openedAt: number;
  public readonly reportedAt: number;
  public readonly reminders: readonly TurnReminder[];

  public constructor(sessionId: string, openedAt: number, reportedAt: number, reminders: readonly TurnReminder[]) {
    this.sessionId = sessionId;
    this.openedAt = openedAt;
    this.reportedAt = reportedAt;
    this.reminders = [...reminders];
  }
}
