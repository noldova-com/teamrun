/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { DocsPageComponent } from "../../../../src/app/components/docs-page/docs-page.component";
import { DocsGroup } from "../../../../src/app/enums/docs-group";
import { DocsPage } from "../../../../src/app/models/docs-page";
import { Resources } from "../../../../src/resources";
import { DocsFixture } from "../../../fixtures/docs.fixture";

describe("DocsPageComponent", () => {
  const renderAsync = async (text: string, providers: readonly Provider[] = []): Promise<HTMLElement> => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideMarkdown(), ...providers] });
    const fixture = TestBed.createComponent(DocsPageComponent);
    fixture.componentRef.setInput("page", new DocsPage("Shots", "shots", DocsGroup.Start, "shots", text));
    await fixture.whenStable();
    return DocsFixture.host(fixture);
  };

  const shots = (host: HTMLElement): readonly string[][] => DocsFixture.all(host, "img").map(t => [String(t.getAttribute("src")), t.className]);

  const links = `[Download](https://teamrun.noldova.com/download/) and [Install](${Resources.siteLink}install) and [GitHub](${Resources.repositoryLink})`;

  const linksAsync = async (providers: readonly Provider[]): Promise<readonly (string | null)[]> => {
    const host = await renderAsync(links, providers);
    await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, "a.nol-markdown-link")).toHaveLength(3));
    return DocsFixture.all(host, "a.nol-markdown-link").map(t => t.getAttribute("href"));
  };

  afterEach(async () => {
    await DocsFixture.resetAsync();
  });

  it("links the website at production as the page writes it", async () => {
    expect(await linksAsync([])).toEqual(["https://teamrun.noldova.com/download/", `${Resources.siteLink}install`, Resources.repositoryLink]);
  });

  it.each(["sandbox", "staging"])("links the website at the %s stage, and the docs site's own pages and TeamRun's repository as the page writes them", async stage => {
    expect(await linksAsync([DocsFixture.stageAt(`teamrun.${stage}.noldova.dev`)]))
      .toEqual([`https://teamrun.${stage}.noldova.com/download/`, `${Resources.siteLink}install`, Resources.repositoryLink]);
  });

  it("gives a screenshot its dark twin beside it, and marks a twin that fails to load missing", async () => {
    const host = await renderAsync("![A shot](/screenshots/a-shot.png)");
    await DocsFixture.untilAsync(() => expect(shots(host)).toEqual([
      ["/screenshots/a-shot.png", "nol-docs-shot nol-docs-shot-light"],
      ["/screenshots/a-shot-dark.png", "nol-docs-shot nol-docs-shot-dark"]
    ]));

    DocsFixture.one(host, ".nol-docs-shot-dark").dispatchEvent(new Event("error"));

    expect(shots(host)).toEqual([
      ["/screenshots/a-shot.png", "nol-docs-shot nol-docs-shot-light"],
      ["/screenshots/a-shot-dark.png", "nol-docs-shot nol-docs-shot-dark nol-docs-shot-missing"]
    ]);
  });

  it("shows the dark twin alone on a dark page, and the light screenshot in its place once the twin fails to load", async () => {
    DocsFixture.setMode("Dark");
    const host = await renderAsync("![A shot](/screenshots/a-shot.png)");
    const shown = (): readonly string[] => DocsFixture.all(host, "img").filter(t => getComputedStyle(t).display !== "none").map(t => String(t.getAttribute("src")));
    await DocsFixture.untilAsync(() => expect(shown()).toEqual(["/screenshots/a-shot-dark.png"]));

    DocsFixture.one(host, ".nol-docs-shot-dark").dispatchEvent(new Event("error"));

    expect(shown()).toEqual(["/screenshots/a-shot.png"]);
  });

  it("gives an image that is not a PNG screenshot no dark twin", async () => {
    const host = await renderAsync("![A drawing](/brand/drawing.svg)");

    await DocsFixture.untilAsync(() => expect(shots(host)).toEqual([["/brand/drawing.svg", "nol-docs-shot nol-docs-shot-light"]]));
  });
});
