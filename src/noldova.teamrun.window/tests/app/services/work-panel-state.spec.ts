/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkScope } from "../../../src/app/enums/work-scope";
import { WorkPanelState } from "../../../src/app/services/work-panel-state";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("WorkPanelState", () => {
  it("keeps one window's choice of chats while its view is closed, apart from another window's", () => {
    const context = new FakeWindowPartContext();
    WorkPanelState.of(context).choose(WorkScope.AllChats);

    expect(WorkPanelState.of(context).scope()).toBe(WorkScope.AllChats);
    expect(WorkPanelState.of(new FakeWindowPartContext()).scope()).toBe(WorkScope.ThisChat);
    expect(Object.values(WorkScope)).toEqual(["ThisChat", "AllChats"]);
  });
});
