/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { IssueAddress } from "@noldova/teamrun.core";

@TestClass
export class IssueAddressTests {
  @TestMethod
  @TestData("noldova-com/app#12", "github.com noldova-com/app 12")
  @TestData(" https://github.com/noldova-com/app/issues/12 ", "github.com noldova-com/app 12")
  @TestData("https://github.com/noldova-com/app/issues/12/?a=1#issuecomment-3", "github.com noldova-com/app 12")
  @TestData("https://git.example.com:8443/Team/app.js/issues/7", "git.example.com:8443 Team/app.js 7")
  public readsAnAddressAndARepositoryWithANumber(text: string, expected: string): void {
    const address = IssueAddress.parse(text);

    Assert.areEqual(expected, `${address?.host} ${address?.path} ${address?.number}`);
  }

  @TestMethod
  @TestData("#12")
  @TestData("12")
  @TestData("app#12")
  @TestData("noldova-com/app#0")
  @TestData("noldova-com/app#12 and more")
  @TestData("https://github.com/noldova-com/app/pull/12")
  @TestData("https://ben@github.com/noldova-com/app/issues/12")
  public readsNothingElse(text: string): void {
    Assert.isNull(IssueAddress.parse(text));
  }
}
