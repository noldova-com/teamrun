/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { Router, provideRouter } from "@angular/router";
import { PointerFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { DocsSearchComponent } from "../../../../src/app/components/docs-search/docs-search.component";
import { DocsGroup } from "../../../../src/app/enums/docs-group";
import { DocsCatalog } from "../../../../src/app/models/docs-catalog";
import { DocsFixture } from "../../../fixtures/docs.fixture";

describe("DocsSearchComponent", () => {
  afterEach(async () => {
    await DocsFixture.resetAsync();
  });

  const renderAsync = async (): Promise<HTMLElement> => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: "**", children: [] }])] });
    const fixture = TestBed.createComponent(DocsSearchComponent);
    await fixture.whenStable();
    return DocsFixture.host(fixture);
  };

  const results = (host: HTMLElement): readonly (string | undefined)[] => DocsFixture.all(host, ".nol-docs-search-title").map(t => t.textContent?.trim());

  const field = (host: HTMLElement): HTMLInputElement => {
    const input = DocsFixture.one(host, "input");
    if (!(input instanceof HTMLInputElement))
      throw new TypeError("The search field is not an input.");
    return input;
  };

  it("lists no results until something is typed", async () => {
    const host = await renderAsync();

    expect(host.querySelector(".nol-docs-search-results")).toBeNull();
  });

  it("passes its own focus on to the field", async () => {
    const host = await renderAsync();

    host.focus();

    expect(document.activeElement).toBe(field(host));
  });

  it("lists the page whose title matches first, linked to the page's top", async () => {
    const host = await renderAsync();

    await userEvent.type(field(host), "acp");
    await DocsFixture.untilAsync(() => expect(results(host)[0]).toBe("ACP agents"));
    expect(DocsFixture.one(host, ".nol-docs-search-result").getAttribute("href")).toBe("/acp-agents");
    expect(DocsFixture.one(host, ".nol-docs-search-option").querySelector(".nol-docs-search-section")).toBeNull();
  });

  it("matches a page by its menu group's name, whatever the case", async () => {
    const host = await renderAsync();
    const reference = DocsCatalog.pages.filter(t => t.group === DocsGroup.Reference).map(t => t.title);

    await userEvent.type(field(host), "REFERENCE");
    await DocsFixture.untilAsync(() => expect(results(host).slice(0, reference.length)).toEqual(reference));
  });

  it("finds a word in a page's text, showing the section it is in, the text around it with the word marked, and linking to that section", async () => {
    const host = await renderAsync();

    await userEvent.type(field(host), "sha256");
    await DocsFixture.untilAsync(() => expect(results(host)).toEqual(["Install"]));
    const option = DocsFixture.one(host, ".nol-docs-search-option");
    expect([DocsFixture.one(option, ".nol-docs-search-section").textContent.trim(), DocsFixture.all(option, "mark").map(t => t.textContent)])
      .toEqual(["Checking a download", ["sha256"]]);
    expect(DocsFixture.one(option, ".nol-docs-search-snippet").textContent).toContain("Every file on a release has a .sha256 file");
    expect(DocsFixture.one(option, "a").getAttribute("href")).toBe("/install#checking-a-download");
  });

  it.each([
    [DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    [DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT]
  ])("at %i by %i CSS pixels, stands the results right under the field at its width, and marks hits in the accent", async (width, height) => {
    await DocsFixture.viewAsync(width, height);
    const host = await renderAsync();
    await userEvent.type(field(host), "hand-offs");
    await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, ".nol-docs-search-option").length).toBeGreaterThan(1));
    const rem = DocsFixture.rem();
    const box = field(host).getBoundingClientRect();
    const list = DocsFixture.one(host, ".nol-docs-search-results").getBoundingClientRect();
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--nol-accent");
    const probe = document.createElement("span");
    probe.style.color = accent;
    document.body.append(probe);
    const accentColor = getComputedStyle(probe).color;
    probe.remove();

    expect(Math.abs(list.left - box.left) / rem).toBeLessThanOrEqual(0.01);
    expect(Math.abs(list.top - box.bottom - 0.25 * rem) / rem).toBeLessThanOrEqual(0.01);
    expect(Math.abs(list.width - box.width) / rem).toBeLessThanOrEqual(0.01);
    expect(document.elementFromPoint(list.left + list.width / 2, list.top + list.height / 2)?.closest(".nol-docs-search-results")).not.toBeNull();
    expect(DocsFixture.all(host, ".nol-docs-search-match").every(t => getComputedStyle(t).color === accentColor)).toBe(true);
  });

  it("opens the active result at its section on Enter", async () => {
    const host = await renderAsync();
    await userEvent.type(field(host), "sha256");
    await DocsFixture.untilAsync(() => expect(results(host)).toEqual(["Install"]));

    await userEvent.keyboard("{ArrowDown}{Enter}");
    await DocsFixture.routedAsync(TestBed.inject(Router), "/install#checking-a-download");
  });

  it("says when nothing matches", async () => {
    const host = await renderAsync();

    await userEvent.type(field(host), "zqzq");
    await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, ".nol-docs-search-empty").length).toBe(1));
  });

  const options = (host: HTMLElement): readonly HTMLElement[] => DocsFixture.all(host, ".nol-docs-search-option");

  const selected = (host: HTMLElement): readonly number[] =>
    options(host).flatMap((t, index) => t.getAttribute("aria-selected") === "true" ? [index] : []);

  const typedAsync = async (host: HTMLElement, text: string): Promise<void> => {
    await PointerFixture.hoverAsync(field(host), { isForced: true });
    expect(field(host).matches(":hover")).toBe(true);
    await userEvent.type(field(host), text);
    await DocsFixture.untilAsync(() => expect(options(host).length).toBeGreaterThan(1));
  };

  it("names the results list as the field's popup, open only while it shows", async () => {
    const host = await renderAsync();

    expect([field(host).getAttribute("role"), field(host).getAttribute("aria-expanded")]).toEqual(["combobox", "false"]);
    await typedAsync(host, "provider");
    expect([field(host).getAttribute("aria-expanded"), field(host).getAttribute("aria-controls")])
      .toEqual(["true", DocsFixture.one(host, "[role='listbox']").id]);
  });

  it("moves the active result down and up with the arrow keys, naming it as the field's active descendant, and stops at the ends", async () => {
    const host = await renderAsync();
    await typedAsync(host, "provider");
    const last = options(host).length - 1;

    expect([selected(host), field(host).getAttribute("aria-activedescendant")]).toEqual([[], null]);
    await userEvent.keyboard("{ArrowUp}");
    expect([selected(host), field(host).getAttribute("aria-activedescendant")]).toEqual([[], null]);
    await userEvent.keyboard("{ArrowDown}");
    await DocsFixture.untilAsync(() => expect(selected(host)).toEqual([0]));
    expect(field(host).getAttribute("aria-activedescendant")).toBe(options(host)[0]?.id);
    await userEvent.keyboard("{ArrowDown}");
    await DocsFixture.untilAsync(() => expect(selected(host)).toEqual([1]));
    expect(field(host).getAttribute("aria-activedescendant")).toBe(options(host)[1]?.id);
    await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    await DocsFixture.untilAsync(() => expect(selected(host)).toEqual([0]));
    await userEvent.keyboard("{ArrowDown}".repeat(last + 2));
    await DocsFixture.untilAsync(() => expect(selected(host)).toEqual([last]));
    expect(document.activeElement).toBe(field(host));
  });

  it("opens the active result's page on Enter and clears the search", async () => {
    const host = await renderAsync();
    await typedAsync(host, "provider");
    const link = String(DocsFixture.all(host, ".nol-docs-search-result")[1]?.getAttribute("href"));

    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await DocsFixture.routedAsync(TestBed.inject(Router), link);
    await DocsFixture.untilAsync(() => expect(host.querySelector(".nol-docs-search-results")).toBeNull());
    expect(field(host).value).toBe("");
  });

  it("leaves the page alone on Enter in an empty field and while no result is active", async () => {
    const host = await renderAsync();
    await userEvent.click(field(host));
    await userEvent.keyboard("{Enter}");
    expect(TestBed.inject(Router).url).toBe("/");
    await typedAsync(host, "provider");

    await userEvent.keyboard("{Enter}");
    expect(TestBed.inject(Router).url).toBe("/");
    expect(options(host).length).toBeGreaterThan(1);
  });

  it("closes the results on Escape, keeping the text, and clears the text on a second Escape", async () => {
    const host = await renderAsync();
    await typedAsync(host, "provider");

    await userEvent.keyboard("{ArrowDown}{Escape}");
    await DocsFixture.untilAsync(() => expect(host.querySelector(".nol-docs-search-results")).toBeNull());
    expect([field(host).value, field(host).getAttribute("aria-expanded"), field(host).getAttribute("aria-activedescendant")])
      .toEqual(["provider", "false", null]);
    await userEvent.keyboard("{Escape}");
    await DocsFixture.untilAsync(() => expect(field(host).value).toBe(""));
  });

  it("opens the closed results again on the down arrow", async () => {
    const host = await renderAsync();
    await typedAsync(host, "provider");

    await userEvent.keyboard("{Escape}{ArrowDown}");
    await DocsFixture.untilAsync(() => expect(selected(host)).toEqual([0]));
  });
});
