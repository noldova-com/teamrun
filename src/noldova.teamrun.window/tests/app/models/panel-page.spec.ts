/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IDocumentOptions } from "@noldova/desktop.window";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { PageTab } from "../../../src/app/models/page-tab";
import { PanelPage } from "../../../src/app/models/panel-page";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("PanelPage", () => {
  const tab = new PageTab("settings", "general", "settings");
  let context: FakeWindowPartContext;

  beforeEach(() => {
    context = SampleData.createContext();
  });

  afterEach(() => ChatStoreService.release(context));

  it("opens its page under its name and instance, titled from the store and with its icon", () => {
    const store = ChatStoreService.of(context);
    const opened: string[] = [];
    vi.spyOn(context, "openDocument").mockImplementation((name: string, instance: string, title: string, options?: IDocumentOptions) => {
      opened.push(`${name}/${instance}/${title}/${options?.imageGlyph}`);
    });

    new PanelPage(tab, t => t === store ? "Settings" : "Other").open(context, store);

    expect(opened).toEqual(["settings/general/Settings/settings"]);
  });

  it("closes its page by its name and instance", () => {
    const closed: string[] = [];
    vi.spyOn(context, "closeDocument").mockImplementation((name: string, instance: string) => {
      closed.push(`${name}/${instance}`);
    });

    new PanelPage(tab, () => "Settings").close(context);

    expect(closed).toEqual(["settings/general"]);
  });
});
