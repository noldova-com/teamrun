/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PermissionDetailKind } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChangeView } from "@noldova/teamrun.runtime";

@TestClass
export class ChangeViewTests {
  @TestMethod
  public keepsWhatThePermissionShowsWithNoFilesOrFolderByDefault(): void {
    const details = [{ label: "Chat", kind: PermissionDetailKind.Text, value: "Plans" }];

    const view = new ChangeView("c1", "Delete the chat Plans?", details, "[\"Plans\"]");

    Assert.areEqual(JSON.stringify(["c1", "Delete the chat Plans?", details, "[\"Plans\"]", null, null]),
      JSON.stringify([view.subject, view.title, view.details, view.state, view.files, view.folder]));
  }

  @TestMethod
  public keepsTheFilesItCountedAndTheFolderItSends(): void {
    const view = new ChangeView("c1", "Attach a folder?", [], "state", 3, "/work/repo");

    Assert.areEqual(JSON.stringify([3, "/work/repo"]), JSON.stringify([view.files, view.folder]));
  }
}
