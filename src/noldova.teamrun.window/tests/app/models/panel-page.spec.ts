/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { PanelPage } from "../../../src/app/models/panel-page";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("PanelPage", () => {
  let context: FakeWindowPartContext;

  beforeEach(() => {
    context = SampleData.createContext();
  });

  afterEach(() => ChatStoreService.release(context));

  it("opens its page under its name and instance, titled from the store", () => {
    const store = ChatStoreService.of(context);
    const opened: string[] = [];
    vi.spyOn(context, "openDocument").mockImplementation((name: string, instance: string, title: string) => {
      opened.push(`${name}/${instance}/${title}`);
    });

    new PanelPage("settings", "general", t => t === store ? "Settings" : "Other").open(context, store);

    expect(opened).toEqual(["settings/general/Settings"]);
  });

  it("closes its page by its name and instance", () => {
    const closed: string[] = [];
    vi.spyOn(context, "closeDocument").mockImplementation((name: string, instance: string) => {
      closed.push(`${name}/${instance}`);
    });

    new PanelPage("settings", "general", () => "Settings").close(context);

    expect(closed).toEqual(["settings/general"]);
  });
});
