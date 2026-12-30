/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import {
  Automation, AutomationEventKind, AutomationModeLevel, AutomationOffer, AutomationRepeat, AutomationRule, AutomationTime, AutomationWatch
} from "@noldova/teamrun.protocol";

@TestClass
export class AutomationTests {
  private static readonly time: AutomationTime = new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null);
  private static readonly watch: AutomationWatch = new AutomationWatch(AutomationEventKind.CheckFailed, "noldova-com/app", true);

  @TestMethod
  public readsBackWhatItWrites(): void {
    for (const automation of [
      new Automation("a1", new AutomationRule("Morning summary", "t1", "p1", null, "Read what changed.", "plan", AutomationTests.time, null), true, "2026-12-29T17:00:00.000Z", "Plan", null),
      new Automation("a2", new AutomationRule("Checks", "t1", null, "c1", "Look at it.", null, null, AutomationTests.watch), false, null, null, "Turned off.",
        new AutomationOffer("1", "Allow it"), new AutomationModeLevel("claude", "ask", 1))
    ])
      Assert.areEqual(JSON.stringify(automation.toJson()), JSON.stringify(Automation.fromReader(JsonReader.fromValue(automation.toJson())).toJson()));
  }

  @TestMethod
  public refusesARuleThatMakesNoSenseAndNamesTheField(): void {
    const ruleOf = (changed: { name?: string; teammateId?: string; projectId?: string; chatId?: string; text?: string; mode?: string; time?: AutomationTime | null;
      watch?: AutomationWatch }) => (): AutomationRule => new AutomationRule(changed.name ?? "Checks", changed.teammateId ?? "t1", changed.projectId ?? null, changed.chatId ?? null,
      changed.text ?? "Look at it.", changed.mode ?? null, Object.isUndefined(changed.time) ? AutomationTests.time : changed.time, changed.watch ?? null);
    const refused: readonly [string, () => unknown][] = [
      ["name", ruleOf({ name: " " })], ["name", ruleOf({ name: "a".repeat(61) })], ["name", ruleOf({ name: "Two\nlines" })], ["name", ruleOf({ name: "@Ana" })],
      ["teammateId", ruleOf({ teammateId: " " })], ["projectId", ruleOf({ projectId: " " })], ["chatId", ruleOf({ chatId: " " })],
      ["projectId", ruleOf({ projectId: "p1", chatId: "c1" })],
      ["text", ruleOf({ text: " " })], ["text", ruleOf({ text: "a".repeat(20_001) })], ["mode", ruleOf({ mode: " " })],
      ["timeRule", ruleOf({ watch: AutomationTests.watch })], ["timeRule", ruleOf({ time: null })],
      ["id", (): unknown => new Automation(" ", ruleOf({})(), true, null, null, null)],
      ["offerKey", (): unknown => new AutomationOffer(" ", "Allow it")], ["label", (): unknown => new AutomationOffer("1", " ")],
      ["kind", (): unknown => new AutomationModeLevel(" ", "ask", 1)]
    ];

    for (const [field, create] of refused)
      Assert.areEqual(field, Assert.throws(create, ArgumentException).parameterName);
    Assert.areEqual(20_000, ruleOf({ name: "a".repeat(60), text: "a".repeat(20_000) })().text.length);
  }
}
