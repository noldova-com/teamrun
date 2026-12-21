/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { UpdateDataMaker } from "../fixtures/updates/update-data-maker.fixture.js";

@TestClass
export class UpdateDataMakerTests {
  private static readonly ROOT_VARIABLE: string = "TEAMRUN_UPDATE_DATA";

  @TestMethod
  public async makesTheSampleWithTheRuntimePartOfThisVersion(): Promise<void> {
    using directory = new TemporaryDirectory();

    const contents = JsonReader.fromValue(await UpdateDataMaker.makeAsync(process.env[UpdateDataMakerTests.ROOT_VARIABLE] ?? directory.path));

    Assert.areEqual("Work, Spare", contents.readObjectArray("providers").map(t => t.readString("label")).join(", "));
  }
}
