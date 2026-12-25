/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FolderMarks, type IFolderIdentity } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { SampleFolderIdentity } from "../../fixtures/sample-folder-identity.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class FolderMarksTests {
  @TestMethod
  public async tellsAFolderFromAnotherOneFromNoneAndFromOneItCannotRead(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const [first, second] = [join(directory.path, "first"), join(directory.path, "second")];
    mkdirSync(first);
    mkdirSync(second);
    const marks = new FolderMarks();
    const refused = new FolderMarks(() => Promise.reject(new Error("Refused.")));

    const read = [await marks.readAsync(first), await marks.readAsync(first), await marks.readAsync(second)];

    Assert.areEqual(read[0], read[1]);
    Assert.isTrue(read[0] !== read[2] && read[0] !== "");
    Assert.areEqual("[null,\"\"]", JSON.stringify([await marks.readAsync(join(directory.path, "gone")), await refused.readAsync(first)]));
  }

  @TestMethod
  public async waitsForAFolderThatDoesNotAnswerOnlyUntilTheDeadlineAndReadsItOnce(): Promise<void> {
    const timer = new ManualTimer();
    const answer = Promise.withResolvers<IFolderIdentity>();
    let reads = 0;
    const marks = new FolderMarks(() => {
      reads++;
      return answer.promise;
    }, timer);

    const first = marks.readAsync("/drive/a");
    timer.advance(3_000);
    const late = await first;
    const second = marks.readAsync("/drive/a");
    answer.resolve(new SampleFolderIdentity(7n, 9n));

    Assert.areEqual("", late);
    Assert.areEqual("7:9", await second);
    Assert.areEqual(1, reads);
  }
}
