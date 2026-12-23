/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushedRepository, PushedRepositoryList } from "@noldova/teamrun.protocol";

@TestClass
export class PushedRepositoryListTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    const list = new PushedRepositoryList([new PushedRepository("github.com", "noldova-com/app")]);

    Assert.areEqual(JSON.stringify(list.toJson()), JSON.stringify(PushedRepositoryList.fromJson(list.toJson()).toJson()));
  }

  @TestMethod
  public refusesARepositoryWithoutAPath(): void {
    Assert.throws(() => PushedRepositoryList.fromJson({ repositories: [{ host: "h" }] }), JsonException);
  }
}
