/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { LinkedFile } from "@noldova/teamrun.protocol";

@TestClass
export class LinkedFileTests {
  @TestMethod
  public roundTripsThroughJsonWithOrWithoutLines(): void {
    const json = {
      name: "ARCHITECTURE.md", folder: "documents", lines: "# Architecture\n\nThe app has three parts.", changedAt: "2026-12-09T15:30:00.000Z",
      path: "/repo/documents/ARCHITECTURE.md"
    };
    const empty = { name: "blank.txt", folder: "app", lines: null, changedAt: "2026-12-09T15:30:00.000Z", path: "/app/blank.txt" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(LinkedFile.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(empty), JSON.stringify(LinkedFile.fromJson(empty).toJson()));
  }

  @TestMethod
  public rejectsABlankNameTimePathOrLinesButTakesAnEmptyFolder(): void {
    Assert.throws(() => new LinkedFile(" ", "documents", null, "2026-12-09T15:30:00.000Z", "/a.md"), ArgumentException);
    Assert.throws(() => new LinkedFile("a.md", "documents", " \n", "2026-12-09T15:30:00.000Z", "/a.md"), ArgumentException);
    Assert.throws(() => new LinkedFile("a.md", "documents", null, " ", "/a.md"), ArgumentException);
    Assert.throws(() => new LinkedFile("a.md", "documents", null, "2026-12-09T15:30:00.000Z", " "), ArgumentException);
    Assert.areEqual("", new LinkedFile("a.md", "", null, "2026-12-09T15:30:00.000Z", "/a.md").folder);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    const thrown = Assert.throws(() => LinkedFile.fromJson({ name: "a.md", folder: "d", lines: 7, changedAt: "t", path: "/a.md" }), JsonException);

    Assert.areEqual("$.lines", thrown.path);
  }
}
