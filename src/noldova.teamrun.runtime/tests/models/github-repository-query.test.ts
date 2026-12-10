/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { GitHubRepositoryQuery } from "@noldova/teamrun.runtime";

@TestClass
export class GitHubRepositoryQueryTests {
  @TestMethod
  public keepsTheRepositorysHostPathAndCheckoutFolder(): void {
    const query = new GitHubRepositoryQuery("github.com", "noldova-com/teamrun", "/work/teamrun");

    Assert.areEqual(JSON.stringify(["github.com", "noldova-com/teamrun", "/work/teamrun"]), JSON.stringify([query.host, query.path, query.folder]));
  }
}
