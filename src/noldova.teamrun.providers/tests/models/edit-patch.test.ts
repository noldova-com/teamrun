/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { EditPatch } from "@noldova/teamrun.providers";

@TestClass
export class EditPatchTests {
  @TestMethod
  public writesEachHunksRealRangeThenItsLinesAsThePatchField(): void {
    const fields = EditPatch.fieldsOf({ filePath: "a.ts", structuredPatch: [
      { oldStart: 40, oldLines: 2, newStart: 40, newLines: 2, lines: [" ctx", "-one", "+uno"] },
      { oldStart: 90, oldLines: 0, newStart: 91, newLines: 1, lines: ["+end"] }
    ] });

    Assert.areEqual("{\"patch\":\"@@ -40,2 +40,2 @@\\n ctx\\n-one\\n+uno\\n@@ -90,0 +91,1 @@\\n+end\"}", JSON.stringify(fields));
    Assert.areEqual("{\"patch\":\"x\"}", JSON.stringify(new EditPatch("x").toJson()));
  }

  @TestMethod
  public givesNoFieldForAResultWithoutAPatchOrWithAnEmptyOrMalformedOne(): void {
    const results: readonly unknown[] = ["text", null, [], { content: "ok" }, { structuredPatch: [] }, { structuredPatch: "@@" },
      { structuredPatch: [{ oldStart: "1", oldLines: 1, newStart: 1, newLines: 1, lines: [] }] },
      { structuredPatch: [{ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1 }] }];

    Assert.areEqual("{},{},{},{},{},{},{},{}", results.map(t => JSON.stringify(EditPatch.fieldsOf(t))).join(","));
  }

  @TestMethod
  public passesOnAFailureThatIsNotAMalformedPatch(): void {
    const failing = { get structuredPatch(): unknown {
      throw new RangeError("read failed");
    } };

    Assert.areEqual("read failed", Assert.throws(() => EditPatch.fieldsOf(failing), RangeError).message);
  }
}
