/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatWrittenFolders } from "@noldova/teamrun.protocol";

@TestClass
export class ChatWrittenFoldersTests {
  @TestMethod
  public roundTripsTheFolders(): void {
    const json = { folders: ["/work/site", "/elsewhere/api"] };

    const value = ChatWrittenFolders.fromJson(json);

    Assert.areEqual("/work/site,/elsewhere/api", value.folders.join(","));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public rejectsMissingOrInvalidFoldersWithTheirPath(): void {
    Assert.areEqual("$.folders", Assert.throws(() => ChatWrittenFolders.fromJson({}), JsonException).path);
    Assert.areEqual("$.folders[0]", Assert.throws(() => ChatWrittenFolders.fromJson({ folders: [1] }), JsonException).path);
  }
}
