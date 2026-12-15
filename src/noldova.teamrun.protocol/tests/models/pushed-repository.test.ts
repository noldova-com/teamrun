/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { ArgumentException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PushedRepository } from "@noldova/teamrun.protocol";

@TestClass
export class PushedRepositoryTests {
  @TestMethod
  public readsBackWhatItWrites(): void {
    const repository = new PushedRepository("github.com", "noldova-com/app");

    Assert.areEqual(JSON.stringify({ host: "github.com", path: "noldova-com/app" }), JSON.stringify(PushedRepository.fromJson(repository.toJson()).toJson()));
  }

  @TestMethod
  public refusesABlankText(): void {
    Assert.throws(() => new PushedRepository(" ", "o/r"), ArgumentException);
    Assert.throws(() => new PushedRepository("h", " "), ArgumentException);
  }
}
