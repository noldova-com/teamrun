/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReminderRepeat } from "../../../src/app/models/reminder-repeat";

describe("ReminderRepeat", () => {
  it("says in words how often an even schedule repeats", () => {
    const words = ["* * * * *", "*/30 * * * *", "7,37 * * * *", "7-59/30 * * * *", "0 * * * *", "*/60 * * * *", "0 */2 * * *", "0 9 * * *", "0 9 * * 1-5",
      "0 9 * * 1", "0 9 1 * *"].map(t => ReminderRepeat.textOf(t));

    expect(words).toEqual(["Repeats every minute", "Repeats every 30 minutes", "Repeats every 30 minutes", "Repeats every 30 minutes", "Repeats every hour",
      "Repeats every hour", "Repeats every 2 hours", "Repeats every day", "Repeats every weekday", "Repeats every week", "Repeats every month"]);
  });

  it("says only that it repeats when the schedule is uneven or unknown", () => {
    const schedules = ["0,10 * * * *", "*/7 * * * *", "*/5 9 * * *", "0 9-17 * * *", "0 */2 * * 1", "0 9 * * 1,3", "0 9 1 * 1", "0 9 1-5 * *", "0 9 * 6 *",
      "x * * * *", "0 9 * *", "0 9 * * * *", ""];

    expect([...new Set(schedules.map(t => ReminderRepeat.textOf(t)))]).toEqual(["Repeats"]);
  });
});
