/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AutomationEventKind, AutomationWatch } from "@noldova/teamrun.protocol";

@TestClass
export class AutomationWatchTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    for (const [event, repository] of Object.values(AutomationEventKind).flatMap(t => [[t, "noldova-com/app.site_1"], [t, "ana_acme/notes"]] as const)) {
      const watch = new AutomationWatch(event, repository, true);

      Assert.areEqual(JSON.stringify(watch.toJson()), JSON.stringify(AutomationWatch.fromReader(JsonReader.fromValue(watch.toJson())).toJson()));
    }
  }

  @TestMethod
  public refusesWhatIsNoOwnerAndNameAndAnEventItDoesNotKnow(): void {
    for (const repository of ["", "app", "/app", "noldova-com/", "noldova-com/app/issues", "noldova-com/..", "noldova-com/.", "-com/app", "_com/app", "noldova com/app", "noldova-com/app?x=1",
      "noldova-com/app\n", "https://github.com/noldova-com/app"])
      Assert.areEqual("repository", Assert.throws(() => new AutomationWatch(AutomationEventKind.IssueOpened, repository, false), ArgumentException).parameterName);
    Assert.throws(() => AutomationWatch.fromReader(JsonReader.fromValue({ event: "Starred", repository: "noldova-com/app", isOnlyMine: false })), JsonException);
  }
}
