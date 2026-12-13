/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { ApiKey, ApiKeyVendor } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ApiKeysPage } from "../fixtures/api-keys-page.fixture";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ChatStoreService } from "../../src/app/services/chat-store.service";

describe("the settings page's API key of a dropped vendor docs shot", () => {
  const work = new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", SampleData.timestamp, SampleData.timestamp);
  const gemini = ApiKey.fromJson({ ...new ApiKey("k2", ApiKeyVendor.OpenAI, "Gemini", SampleData.timestamp, SampleData.timestamp).toJson(), vendor: "Google" });
  let page: ApiKeysPage;

  beforeEach(() => {
    page = new ApiKeysPage([work, gemini], [SampleData.provider.withApiKey("k1")]);
  });

  afterEach(() => {
    ChatStoreService.release(page.context);
    AppearanceFixture.reset();
  });

  it("shows an Anthropic key a provider uses and a Google key marked as not used with only Remove, in light and dark", async () => {
    await page.openAsync();
    const element = page.element();
    element.style.display = "block";
    element.style.width = "36rem";
    element.style.padding = "1rem";
    element.style.background = "Canvas";
    element.style.zoom = "2";

    await Wait.until(() => expect(page.texts(".nol-teamrun-api-key-description")).toEqual(["Not used: TeamRun no longer offers this vendor",
      `Anthropic key ••••••••. Used by ${SampleData.provider.label}.`]));
    expect(page.row("k2").querySelector(".nol-teamrun-api-key-rename-start")).toBeNull();
    await DocsShot.takeAsync("settings-api-keys-dropped", element);
  });
});
