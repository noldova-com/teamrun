/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import { ApiKey, ApiKeyVendor, AuthStatus, Provider, ProviderKind } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page as browserPage } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { ProviderDialogPage } from "../fixtures/provider-dialog-page.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the providers page's Pi key docs shot", () => {
  const pi = new ProviderKind("pi", "Pi", true, false, null, null, false, null, false, null, false, null, null, false, false,
    { resume: false, fork: false, ownMcpServersUnavailable: null }, null, false, false, true, false, [ApiKeyVendor.Anthropic, ApiKeyVendor.OpenAI]);
  const provider = new Provider("p1", "pi", "Pi", "/Users/Shared/pi-work", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
  const keys = [new ApiKey("k1", ApiKeyVendor.Anthropic, "Work", SampleData.timestamp, SampleData.timestamp),
    new ApiKey("k2", ApiKeyVendor.OpenAI, "Personal", SampleData.timestamp, SampleData.timestamp)];
  let page: ProviderDialogPage;

  beforeEach(() => {
    page = new ProviderDialogPage([pi], keys);
  });

  afterEach(() => {
    page.release();
    AppearanceFixture.reset();
  });

  it("shows Pi's whole Edit provider dialog signing in with the Anthropic key Work, with the note about Pi's own sign-in, in light and dark", async () => {
    await page.openAsync(provider);
    const element = page.element();
    element.style.display = "block";
    element.style.width = "36rem";
    element.style.padding = "1rem";
    element.style.background = "Canvas";
    element.style.height = "48rem";
    element.style.containerType = "size";
    element.style.zoom = "2";
    const select = page.keyChoice();
    await Wait.until(() => expect(select.options().length).toBe(3));
    select.valueChange.emit("k1");

    await Wait.until(() => expect(Required.of(element.querySelector(".nol-teamrun-provider-api-key .nol-select-button")).textContent)
      .toContain("The Anthropic API key Work"));
    const [width, height] = [window.innerWidth, window.innerHeight];
    await browserPage.viewport(width, 1280);
    try {
      await DocsShot.takeAsync("providers-pi-key", Required.of(element.querySelector<HTMLElement>("nol-dialog")));
    }
    finally {
      await browserPage.viewport(width, height);
    }
  });
});
