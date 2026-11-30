/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Meta, Title } from "@angular/platform-browser";
import { TitleStrategy, provideRouter } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";

import { DocsTitleStrategy } from "../../../src/app/services/docs-title-strategy";

@Component({ template: "" })
class BlankPage {
}

describe("DocsTitleStrategy", () => {
  let title: string;

  beforeEach(() => {
    title = document.title;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: "", component: BlankPage, title: "Noldova TeamRun — Docs" },
          { path: "install", component: BlankPage, title: "Noldova TeamRun — Install" },
          { path: "untitled", component: BlankPage }
        ]),
        { provide: TitleStrategy, useClass: DocsTitleStrategy }
      ]
    });
  });

  afterEach(() => {
    const meta = TestBed.inject(Meta);
    meta.removeTag("property=\"og:title\"");
    meta.removeTag("name=\"twitter:title\"");
    meta.removeTag("property=\"og:url\"");
    document.title = title;
  });

  it("gives each page its title as its share title, and its own address", async () => {
    const harness = await RouterTestingHarness.create();
    const meta = TestBed.inject(Meta);

    await harness.navigateByUrl("/install?from=home#what-you-need");

    expect(TestBed.inject(Title).getTitle()).toBe("Noldova TeamRun — Install");
    expect(meta.getTag("property=\"og:title\"")?.content).toBe("Noldova TeamRun — Install");
    expect(meta.getTag("name=\"twitter:title\"")?.content).toBe("Noldova TeamRun — Install");
    expect(meta.getTag("property=\"og:url\"")?.content).toBe("https://teamrun.noldova.dev/install/");

    await harness.navigateByUrl("/");

    expect(meta.getTag("property=\"og:title\"")?.content).toBe("Noldova TeamRun — Docs");
    expect(meta.getTag("property=\"og:url\"")?.content).toBe("https://teamrun.noldova.dev/");
  });

  it("keeps the last page's tags for a route with no title", async () => {
    const harness = await RouterTestingHarness.create();
    const meta = TestBed.inject(Meta);
    await harness.navigateByUrl("/install");

    await harness.navigateByUrl("/untitled");

    expect(TestBed.inject(Title).getTitle()).toBe("Noldova TeamRun — Install");
    expect(meta.getTag("property=\"og:url\"")?.content).toBe("https://teamrun.noldova.dev/install/");
  });
});
