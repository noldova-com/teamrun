/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Router, provideRouter, withComponentInputBinding } from "@angular/router";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { TooltipFixture } from "@noldova/ui.components.angular/testing";
import { commands, userEvent } from "vitest/browser";

import "@noldova/context.core";

import { routes } from "../../../../src/app/app.routes";
import { DocsShellComponent } from "../../../../src/app/components/docs-shell/docs-shell.component";
import { DocsGroup } from "../../../../src/app/enums/docs-group";
import { DocsCatalog } from "../../../../src/app/models/docs-catalog";
import { Resources } from "../../../../src/resources";
import { DocsFixture } from "../../../fixtures/docs.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture";
import { SamplePageFixture } from "../../../fixtures/sample-page.fixture";
import { ScrolledPage } from "../../../fixtures/scrolled-page";

class FrameLink {
  public readonly text: string;
  public readonly href: string | null;
  public readonly current: string | null;

  public constructor(text: string, href: string | null, current: string | null) {
    this.text = text;
    this.href = href;
    this.current = current;
  }
}

describe("DocsShellComponent", () => {
  const renderAsync = async (url: string, providers: readonly Provider[] = []): Promise<ComponentFixture<DocsShellComponent>> => {
    TestBed.configureTestingModule({ providers: [provideRouter([...routes, SamplePageFixture.ROUTE], withComponentInputBinding()), provideMarkdown(), TooltipFixture.atOnce, ...providers] });
    const fixture = TestBed.createComponent(DocsShellComponent);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return fixture;
  };

  const heading = (fixture: ComponentFixture<DocsShellComponent>): string | undefined =>
    DocsFixture.host(fixture).querySelector("main h1")?.textContent.trim();

  const topOf = (host: HTMLElement): number =>
    Math.max(...["nol-site-header", ".nol-site-docs-pages-bar"].map(t => DocsFixture.one(host, t).getBoundingClientRect()).filter(t => t.height > 0).map(t => t.bottom));

  const sampleAsync = async (host: HTMLElement): Promise<void> => {
    await DocsFixture.untilAsync(() => expect(DocsFixture.one(host, "main").textContent).toContain("Next steps"));
  };

  const tokenRem = (name: string): number => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));

  const menuStep = (): number => tokenRem("--nol-space-6") * DocsFixture.rem();

  const contentStart = (size: string): number =>
    Math.max(tokenRem(`--nol-site-padding-inline${size}`), (document.documentElement.clientWidth / DocsFixture.rem() - tokenRem("--nol-site-content-width")) / 2) * DocsFixture.rem();

  afterEach(() => DocsFixture.resetAsync());

  describe.each([
    ["Light", "light", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    ["Dark", "dark", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    ["Light", "light", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT],
    ["Dark", "dark", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT]
  ])("in the %s mode, a %s color scheme, at %ipx wide", (mode, scheme, width, height) => {
    it.each(["/", SamplePageFixture.LINK])("keeps %s inside the page's width", async url => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(url));
      await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, "main .nol-markdown-blocks > *").length).toBeGreaterThan(0));

      const edge = document.documentElement.clientWidth;

      expect(getComputedStyle(document.documentElement).colorScheme).toBe(scheme);
      expect(window.innerWidth).toBe(width);
      expect(DocsFixture.overflowWidth()).toBe(0);
      expect(DocsFixture.one(host, "nol-site-header").getBoundingClientRect().right).toBeLessThanOrEqual(edge);
      expect(DocsFixture.one(host, "main").getBoundingClientRect().right).toBeLessThanOrEqual(edge);
    });
  });

  describe.each([
    [DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT],
    [768, 1024],
    [1024, 768],
    [DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    [1920, 1080],
    [2000, 1125]
  ])("at %ipx wide", (width, height) => {
    it.each(["/chats", "/install", "/privacy", "/provider-features", "/tools", "/troubleshooting"])("fits every table on %s inside the page's text, the page never scrolling sideways and, from a desktop's width, no table but the 12-column ones on /provider-features scrolling inside its box", async url => {
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(url));
      await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, "main .nol-markdown-table").length).toBeGreaterThan(0));
      const text = DocsFixture.one(host, "main .nol-site-docs-page-body").getBoundingClientRect();
      const tables = DocsFixture.all(host, "main .nol-markdown-table");

      expect(DocsFixture.overflowWidth()).toBe(0);
      expect(tables.flatMap((t, index) => {
        const box = t.getBoundingClientRect();
        return box.left < text.left - 0.5 || box.right > text.right + 0.5 ? [`table ${index + 1}: ${Math.round(box.width)} > ${Math.round(text.width)}`] : [];
      })).toEqual([]);
      if (width >= DocsFixture.DESKTOP_WIDTH)
        expect(tables.flatMap((t, index) => t.scrollWidth > t.clientWidth ? [`table ${index + 1}`] : []))
          .toEqual(url === "/provider-features" ? ["table 1", "table 2"] : []);
    });
  });

  describe.each([
    ["Light", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT, ""],
    ["Dark", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT, ""],
    ["Light", 1920, 1080, ""],
    ["Light", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT, "-phone"],
    ["Dark", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT, "-phone"]
  ])("in the %s mode at %i by %i CSS pixels, the site's header and footer", (mode, width, height, size) => {
    const renderSiteAsync = async (url: string): Promise<HTMLElement> => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      return DocsFixture.host(await renderAsync(url));
    };

    const linksOf = (root: HTMLElement, selector: string): readonly FrameLink[] =>
      DocsFixture.all(root, selector).map(t => new FrameLink(t.textContent.trim(), t.getAttribute("href"), t.getAttribute("aria-current")));

    it("are the kit's header and footer at the site's content width, with TeamRun's mark and wordmark home, its released version, the docs site's links, GitHub, X and Download, and the website's footer with X as its mark alone", async () => {
      const host = await renderSiteAsync("/");
      const header = DocsFixture.one(host, "nol-site-header");
      const footer = DocsFixture.one(host, "nol-site-footer");
      const version = DocsFixture.one(header, ".nol-site-version");
      const changelog = await commands.readFile("../../CHANGELOG.md");
      const released = changelog.split("\n").map(t => t.trim()).find(t => t.startsWith("## ") && t !== "## Unreleased")?.slice(3) ?? String.empty;

      const lockup = DocsFixture.one(header, "nol-site-lockup");
      const home = DocsFixture.one(lockup, ".nol-site-lockup-link");

      expect([header.classList.contains("nol-site-header-wide"), footer.classList.contains("nol-site-footer-wide")]).toEqual([false, false]);
      expect([home.getAttribute("href"), home.getAttribute("aria-label"), lockup.querySelector(".nol-site-lockup-name"), lockup.classList.contains("nol-site-lockup-large")])
        .toEqual(["/", "TeamRun home", null, true]);
      expect(DocsFixture.all(lockup, ".nol-site-lockup-icon").map(t => [t.getAttribute("src"), t.getAttribute("alt")]))
        .toEqual([["/brand/teamrun-glyph-on-light.svg", ""], ["/brand/teamrun-glyph-on-dark.svg", ""]]);
      expect(DocsFixture.one(lockup, ".nol-site-wordmark-size").getAttribute("src")).toBe("/brand/teamrun-wordmark-on-light.svg");
      const footerHome = DocsFixture.one(footer, ".nol-site-lockup-link");
      expect([DocsFixture.one(footer, ".nol-site-wordmark-size").getAttribute("src"), footer.querySelector(".nol-site-lockup-name"), footerHome.getAttribute("href"), footerHome.getAttribute("aria-label"),
        DocsFixture.one(footer, "nol-site-lockup").classList.contains("nol-site-lockup-large")]).toEqual(["/brand/teamrun-wordmark-on-light.svg", null, "/", "TeamRun home", true]);
      expect([version.textContent.trim(), version.getAttribute("href")]).toEqual([`v${released}`, "/changelog"]);
      expect(linksOf(header, ".nol-site-nav-link"))
        .toEqual([new FrameLink("TeamRun website", "https://teamrun.noldova.com/", null), new FrameLink("Changelog", "/changelog", null)]);
      expect(DocsFixture.all(header, ".nol-site-social").map(t => [t.getAttribute("aria-label"), t.getAttribute("href")]))
        .toEqual([["GitHub", "https://github.com/noldova-com/teamrun"], ["X", "https://x.com/noldova"]]);
      expect(DocsFixture.one(header, ".nol-site-download").getAttribute("href")).toBe("https://teamrun.noldova.com/download/");
      expect(DocsFixture.one(footer, ".nol-site-footer-fine-print").textContent.trim())
        .toBe("Product names and trademarks belong to their owners. TeamRun isn’t affiliated with or endorsed by them.");
      expect([DocsFixture.one(header, ".nol-site-skip").getAttribute("href"), DocsFixture.one(host, "main").id]).toEqual(["#nol-docs-main", "nol-docs-main"]);
      expect(DocsFixture.all(footer, ".nol-site-footer-group").map(t => [t.getAttribute("aria-label"),
        ...DocsFixture.all(t, "a").map(u => `${u.textContent.trim() || `[${String(u.getAttribute("aria-label"))}]`}${u.querySelector(".nol-site-footer-link-icon") === null ? "" : "*"} ${String(u.getAttribute("href"))}`)])).toEqual([
        ["Product", "Download https://teamrun.noldova.com/download/", "Documentation /", "Changelog /changelog"],
        ["Connect", "GitHub* https://github.com/noldova-com/teamrun", "[X]* https://x.com/noldova",
          "Privacy /website-privacy"]
      ]);
      expect(DocsFixture.one(footer, ".nol-site-footer-line").textContent).toBe("Less copying between agents.\nMore work done.");
    });

    it("marks Changelog current in the header and the footer on its page", async () => {
      const host = await renderSiteAsync("/changelog");

      expect(linksOf(DocsFixture.one(host, "nol-site-header"), ".nol-site-nav-link").map(t => t.current)).toEqual([null, "page"]);
      expect(linksOf(DocsFixture.one(host, "nol-site-footer"), "a.nol-site-footer-link").filter(t => t.current === "page").map(t => t.text))
        .toEqual(["Changelog"]);
    });

    it("lays the header at the kit's header height across the window at its top, TeamRun's mark at the site's inset outside the content width, its wordmark in its proportions after it, and its parts centered on its line", async () => {
      const host = await renderSiteAsync("/");
      const rem = DocsFixture.rem();
      const header = DocsFixture.one(host, "nol-site-header");
      const box = header.getBoundingClientRect();
      const edge = document.documentElement.clientWidth;
      const mark = DocsFixture.all(header, ".nol-site-header-bar .nol-site-lockup-icon").map(t => t.getBoundingClientRect()).find(t => t.width > 0) ?? new DOMRect();
      const wordmark = DocsFixture.one(header, ".nol-site-header-bar .nol-site-wordmark").getBoundingClientRect();
      const end = DocsFixture.one(header, width === DocsFixture.PHONE_WIDTH ? ".nol-site-menu-button" : ".nol-site-download").getBoundingClientRect();
      const middle = box.top + box.height / 2;

      expect(box.height / rem).toBeCloseTo(tokenRem(`--nol-site-header-height${size}`), 2);
      expect([box.top, box.left, box.right]).toEqual([0, 0, edge]);
      expect(mark.left / rem).toBeCloseTo(contentStart(size) / rem, 2);
      expect([mark.height / rem, wordmark.left >= mark.right]).toEqual([expect.closeTo(wordmark.height / rem, 2), true]);
      expect(wordmark.width / wordmark.height).toBeCloseTo(Resources.productWordmarkRatio, 1);
      expect([mark, wordmark, end].map(t => Math.abs(t.top + t.height / 2 - middle) / rem <= 0.05)).toEqual([true, true, true]);
      expect(end.right).toBeLessThanOrEqual(edge - contentStart(size));
      if (width !== DocsFixture.PHONE_WIDTH)
        expect((edge - end.right) / rem).toBeCloseTo(contentStart(size) / rem, 2);
      expect(DocsFixture.overflowWidth()).toBe(0);
    });

    it("puts the footer under the page's text, across the window on a phone and in line with the text beside the menu on a desktop", async () => {
      const host = await renderSiteAsync(SamplePageFixture.LINK);
      await sampleAsync(host);
      const rem = DocsFixture.rem();
      const footer = DocsFixture.one(host, "nol-site-footer").getBoundingClientRect();
      const lockup = DocsFixture.one(host, "nol-site-footer .nol-site-lockup-link").getBoundingClientRect();
      const groups = DocsFixture.all(host, "nol-site-footer .nol-site-footer-group").map(t => t.getBoundingClientRect().right);
      const main = DocsFixture.one(host, ".nol-site-docs-main");
      const mainBox = main.getBoundingClientRect();
      const mainStyle = getComputedStyle(main);

      expect(Math.abs(footer.top - mainBox.bottom) / rem).toBeLessThanOrEqual(0.01);
      expect(Math.abs(lockup.left - mainBox.left - Number.parseFloat(mainStyle.paddingInlineStart)) / rem).toBeLessThanOrEqual(0.01);
      if (width === DocsFixture.PHONE_WIDTH) {
        expect([footer.left, footer.right]).toEqual([0, document.documentElement.clientWidth]);
        expect(lockup.left / rem).toBeCloseTo(contentStart(size) / rem, 2);
      } else {
        expect([footer.left, footer.right]).toEqual([mainBox.left, mainBox.right]);
        expect(Math.abs(Math.max(...groups) - mainBox.right + Number.parseFloat(mainStyle.paddingInlineEnd)) / rem).toBeLessThanOrEqual(0.01);
        expect(DocsFixture.one(host, ".nol-site-docs-menu").getBoundingClientRect().right).toBeLessThanOrEqual(footer.left + 0.5);
      }
    });
  });

  describe.each(DocsFixture.MODES)("on a desktop in the $mode mode, the menu", ({ mode }) => {
    it("shows the docs search as a search engine's box first in the page's column, across the page's text above its title, with none in the header or the menu, and reaches a page from it", async () => {
      DocsFixture.setMode(mode);
      const fixture = await renderAsync("/");
      const host = DocsFixture.host(fixture);
      const header = DocsFixture.one(host, "nol-site-header");
      const main = DocsFixture.one(host, "main");
      const rem = DocsFixture.rem();
      const band = DocsFixture.one(main, ":scope > .nol-site-docs-main-search");
      const search = DocsFixture.one(band, ":scope > nol-site-docs-search");
      const field = DocsFixture.one(search, "input[type=search]");
      const box = field.getBoundingClientRect();
      const glyph = DocsFixture.one(search, ".nol-site-docs-search-glyph").getBoundingClientRect();
      const page = DocsFixture.one(main, ".nol-site-docs-page").getBoundingClientRect();

      expect(main.firstElementChild).toBe(band);
      expect([header.querySelector("nol-site-docs-search"), DocsFixture.one(host, "#nol-site-docs-menu").querySelector("nol-site-docs-search"), header.classList.contains("nol-site-header-with-search")])
        .toEqual([null, null, false]);
      expect(DocsFixture.one(header, ".nol-site-search-button").getBoundingClientRect().width).toBe(0);
      expect([Math.abs(box.left - page.left) / rem, Math.abs(box.right - page.right) / rem].every(t => t <= 0.01)).toBe(true);
      expect([box.height / rem, Number.parseFloat(getComputedStyle(field).borderTopLeftRadius) / rem, Number.parseFloat(getComputedStyle(field).fontSize) / rem])
        .toEqual([expect.closeTo(tokenRem("--nol-site-docs-search-height"), 3), expect.closeTo(tokenRem("--nol-radius-large"), 3), expect.closeTo(0.9375, 3)]);
      expect([glyph.left > box.left, glyph.top > box.top, glyph.bottom < box.bottom, Math.abs(glyph.top + glyph.height / 2 - (box.top + box.height / 2)) <= 0.5])
        .toEqual([true, true, true, true]);
      expect((DocsFixture.one(main, ".nol-site-docs-page-title").getBoundingClientRect().top - box.bottom) / rem).toBeCloseTo(tokenRem("--nol-space-6"), 2);
      expect(box.top).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom);

      await userEvent.fill(field, "acp");
      const list = (await DocsFixture.untilAsync(() => DocsFixture.one(search, ".nol-site-docs-search-results"))).getBoundingClientRect();

      expect([Math.abs(list.left - box.left), Math.abs(list.right - box.right), list.top >= box.bottom]).toEqual([0, 0, true]);
      await userEvent.click(await DocsFixture.untilAsync(() => DocsFixture.byText(search, ".nol-site-docs-search-title", "ACP agents")));

      await DocsFixture.untilAsync(() => expect(heading(fixture)).toBe("ACP agents"));
    });

    it("draws the menu with no border at its end, beside the page", async () => {
      DocsFixture.setMode(mode);
      const style = getComputedStyle(DocsFixture.one(DocsFixture.host(await renderAsync("/")), "#nol-site-docs-menu"));

      expect([style.borderInlineEndStyle, style.borderInlineEndWidth, style.borderBlockEndStyle]).toEqual(["none", "0px", "none"]);
    });
  });

  it.each([["Light", "dark", "teamrun-glyph-on-light.svg"], ["Dark", "light", "teamrun-glyph-on-dark.svg"], ["System", "light", "teamrun-glyph-on-light.svg"], ["System", "dark", "teamrun-glyph-on-dark.svg"]])(
    "draws TeamRun's mark in the header black on a light page and as it is on a dark one, through the kit's own light and dark icons: in the %s mode under a %s system, %s", async (mode, system, file) => {
      try {
        await EmulatedMediaFixture.emulateAsync("prefers-color-scheme", system);
        DocsFixture.setMode(mode === "System" ? null : mode);
        const marks = DocsFixture.all(DocsFixture.host(await renderAsync("/")), "nol-site-header img.nol-site-lockup-icon");

        expect(marks.filter(t => t.getBoundingClientRect().width > 0).map(t => [t.getAttribute("src"), getComputedStyle(t).filter]))
          .toEqual([[`/brand/${file}`, "none"]]);
      }
      finally {
        await EmulatedMediaFixture.resetAsync();
      }
    });

  describe.each(DocsFixture.MODES)("on a desktop in the $mode mode, the site header", ({ mode }) => {
    it("saves the kit's theme choice under noldova-theme and applies it to the page", async () => {
      DocsFixture.setMode(mode);
      const other = mode === "Light" ? "Dark" : "Light";
      const header = DocsFixture.one(DocsFixture.host(await renderAsync("/")), "nol-site-header");

      await userEvent.click(DocsFixture.one(header, `nol-site-theme-switch [aria-label="${other}"]`));

      await DocsFixture.untilAsync(() => expect(document.documentElement.getAttribute(DocsFixture.MODE_ATTRIBUTE)).toBe(other));
      expect(localStorage.getItem(DocsFixture.STORAGE_KEY)).toBe(other.toLowerCase());
    });
  });

  it("follows the header's and footer's links to the site's own pages through the router, and leaves other sites' links, new-tab links, the page's own anchors, handled and modified clicks and clicks off a link to the browser", async () => {
    const fixture = await renderAsync("/");
    const host = DocsFixture.host(fixture);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, "navigateByUrl");
    const clickOn = (target: EventTarget, init: MouseEventInit, isPrevented: boolean = false): boolean => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
      if (isPrevented)
        target.addEventListener("click", t => t.preventDefault(), { once: true });
      window.addEventListener("click", t => t.preventDefault(), { once: true });
      target.dispatchEvent(event);
      return navigate.mock.calls.length > 0;
    };

    await userEvent.click(DocsFixture.byText(host, "nol-site-footer a", "Changelog"));
    await DocsFixture.routedAsync(router, "/changelog");
    expect(heading(fixture)).toBe("Changelog");
    await userEvent.click(DocsFixture.one(host, "nol-site-header .nol-site-lockup-link"));
    await DocsFixture.routedAsync(router, "/");
    navigate.mockClear();

    const notes = DocsFixture.byText(host, "nol-site-footer a", "Changelog");
    const newTab = DocsFixture.byText(host, "nol-site-footer a", "Download");
    newTab.setAttribute("target", "_blank");
    const text = document.createTextNode("TeamRun");
    DocsFixture.one(host, "nol-site-footer").append(text);

    expect([
      clickOn(DocsFixture.byText(host, "nol-site-header .nol-site-nav-link", "TeamRun website"), {}),
      clickOn(notes, { ctrlKey: true }),
      clickOn(notes, { metaKey: true }),
      clickOn(notes, { shiftKey: true }),
      clickOn(notes, { altKey: true }),
      clickOn(notes, { button: 1 }),
      clickOn(notes, {}, true),
      clickOn(newTab, {}),
      clickOn(text, {}),
      clickOn(DocsFixture.one(host, "nol-site-footer"), {}),
      clickOn(DocsFixture.one(host, "nol-site-header .nol-site-skip"), {})
    ]).toEqual(Array(11).fill(false));
  });

  describe.each(DocsFixture.MODES)("on a phone in the $mode mode, the site header", ({ mode }) => {
    const phoneAsync = async (): Promise<HTMLElement> => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
      return DocsFixture.host(await renderAsync("/install"));
    };

    it("keeps Download in its menu, across the menu's width, and takes turns with the pages menu", async () => {
      const host = await phoneAsync();
      const rem = DocsFixture.rem();
      const header = DocsFixture.one(host, "nol-site-header");
      const siteButton = DocsFixture.one(header, ".nol-site-menu-button");
      const pagesButton = DocsFixture.one(host, "button.nol-site-docs-menu-button");
      const download = DocsFixture.one(header, ".nol-site-download");

      expect(download.getBoundingClientRect().width).toBe(0);
      await userEvent.click(pagesButton);
      await DocsFixture.untilAsync(() => expect(pagesButton.getAttribute("aria-expanded")).toBe("true"));

      await userEvent.click(siteButton);
      await DocsFixture.untilAsync(() => expect(siteButton.getAttribute("aria-expanded")).toBe("true"));
      const box = download.getBoundingClientRect();

      expect(pagesButton.getAttribute("aria-expanded")).toBe("false");
      expect(getComputedStyle(DocsFixture.one(host, "#nol-site-docs-menu")).display).toBe("none");
      expect(box.left / rem).toBeCloseTo(tokenRem("--nol-site-padding-inline-phone"), 2);
      expect((document.documentElement.clientWidth - box.right) / rem).toBeCloseTo(tokenRem("--nol-site-padding-inline-phone"), 2);
      expect(box.height / rem).toBeCloseTo(tokenRem("--nol-site-menu-row"), 2);
      expect(box.bottom).toBeLessThanOrEqual(header.getBoundingClientRect().bottom);

      await userEvent.click(pagesButton);
      await DocsFixture.untilAsync(() => expect(pagesButton.getAttribute("aria-expanded")).toBe("true"));
      expect(siteButton.getAttribute("aria-expanded")).toBe("false");
    });

    it("shows no search button in the bar, and the docs search first in the page's column under the pages bar, across the page's text, reaching a page from it", async () => {
      const host = await phoneAsync();
      const rem = DocsFixture.rem();
      const header = DocsFixture.one(host, "nol-site-header");
      const main = DocsFixture.one(host, "main");
      const band = DocsFixture.one(main, ":scope > .nol-site-docs-main-search");
      const search = DocsFixture.one(band, ":scope > nol-site-docs-search");
      const field = DocsFixture.one(search, "input[type=search]");
      const box = field.getBoundingClientRect();
      const page = DocsFixture.one(main, ".nol-site-docs-page").getBoundingClientRect();

      expect(DocsFixture.one(header, ".nol-site-search-button").getBoundingClientRect().width).toBe(0);
      expect(main.firstElementChild).toBe(band);
      expect(getComputedStyle(band).position).toBe("static");
      expect([Math.abs(box.left - page.left) / rem, Math.abs(box.right - page.right) / rem].every(t => t <= 0.01)).toBe(true);
      expect(box.top).toBeGreaterThanOrEqual(topOf(host));
      expect(DocsFixture.overflowWidth()).toBe(0);
      await userEvent.fill(field, "acp");
      await userEvent.click(await DocsFixture.untilAsync(() => DocsFixture.byText(search, ".nol-site-docs-search-title", "ACP agents")));

      await DocsFixture.untilAsync(() => expect(DocsFixture.one(host, "main h1").textContent.trim()).toBe("ACP agents"));
    });

    it("keeps the pages bar under the header's open menu on a scrolled page, in front of the page", async () => {
      const host = await phoneAsync();
      const header = DocsFixture.one(host, "nol-site-header");
      const bar = DocsFixture.one(host, ".nol-site-docs-pages-bar");
      window.scrollTo(0, document.documentElement.scrollHeight / 2);
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(0));

      await userEvent.click(DocsFixture.one(header, ".nol-site-menu-button"));

      await DocsFixture.untilAsync(() => expect(Math.abs(bar.getBoundingClientRect().top - header.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0.5));
      const box = bar.getBoundingClientRect();
      expect(header.getBoundingClientRect().top).toBe(0);
      expect(bar.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
    });

    it("puts the pages bar right under the header, at the kit's phone header height, its button centered on it with its glyph at the site's phone inset", async () => {
      const host = await phoneAsync();
      const rem = DocsFixture.rem();
      const bar = DocsFixture.one(host, ".nol-site-docs-pages-bar").getBoundingClientRect();
      const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");
      const box = button.getBoundingClientRect();
      const icon = DocsFixture.one(button, "[nolButtonIcon]").getBoundingClientRect();

      expect(bar.top).toBe(DocsFixture.one(host, "nol-site-header").getBoundingClientRect().bottom);
      expect(bar.height / rem).toBeCloseTo(tokenRem("--nol-site-header-height-phone"), 2);
      expect(icon.left / rem).toBeCloseTo(tokenRem("--nol-site-padding-inline-phone"), 2);
      expect(button.textContent.trim()).toContain("Pages");
      expect(Math.abs(box.top + box.height / 2 - (bar.top + bar.height / 2)) / rem).toBeLessThanOrEqual(0.05);
    });
  });

  it("puts the menu beside the page on a desktop, with no menu button, and behind a closed menu button on a phone", async () => {
    const host = DocsFixture.host(await renderAsync("/"));
    const menu = DocsFixture.one(host, "#nol-site-docs-menu");
    const main = DocsFixture.one(host, "main");
    const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");

    expect(menu.getBoundingClientRect().right).toBeLessThanOrEqual(main.getBoundingClientRect().left);
    expect(getComputedStyle(DocsFixture.one(host, "nol-site-docs-pages-bar")).display).toBe("none");
    expect(button.getBoundingClientRect().width).toBe(0);

    await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
    await DocsFixture.untilAsync(() => expect(getComputedStyle(menu).display).toBe("none"));
    expect(button.getBoundingClientRect().width).toBeGreaterThan(0);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(menu.id);
  });

  describe("the menu", () => {
    it.each(["Light", "Dark"])("draws its group labels quiet in the %s mode, in the kit's text-faint at 0.8125rem, fainter than the page links under them", async mode => {
      DocsFixture.setMode(mode);
      const nav = DocsFixture.one(DocsFixture.host(await renderAsync("/")), "#nol-site-docs-menu");
      const probe = nav.appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-text-faint)";
      const faint = getComputedStyle(probe).color;
      probe.remove();
      const labels = DocsFixture.all(nav, "nol-section-header");

      expect(labels.map(t => [getComputedStyle(t).color, Number.parseFloat(getComputedStyle(t).fontSize) / DocsFixture.rem()]))
        .toEqual(Array(labels.length).fill([faint, 0.8125]));
      expect(getComputedStyle(DocsFixture.one(nav, ".nol-site-docs-menu-link")).color).not.toBe(faint);
    });

    it("lists every page of the catalog once, in its order, the Start group first with no label of its own, then under the Working in chats, Organization, Tools, Providers and Reference labels", async () => {
      const nav = DocsFixture.one(DocsFixture.host(await renderAsync("/")), "#nol-site-docs-menu");
      const lists = DocsFixture.all(nav, ".nol-site-docs-menu-list");

      expect(DocsFixture.all(nav, "nol-section-header").map(t => t.textContent.trim()))
        .toEqual(["Working in chats", "Organization", "Tools", "Providers", "Reference"]);
      expect(DocsFixture.all(nav, "nol-section-header").map(t => [t.getAttribute("role"), t.getAttribute("aria-level")]))
        .toEqual(Array(5).fill(["heading", "2"]));
      expect(nav.firstElementChild).toBe(lists[0]);
      expect(lists.map(t => DocsFixture.all(t, "a").map(u => u.textContent.trim()))).toEqual([
        ["TeamRun", "Getting started", "Install", "Find your way around"],
        ["Today", "Chats", "Write to your teammates", "Teammates", "Permissions and plans", "Following and approving the work", "Automations", "Projects and folders"],
        ["Organization", "Build your organization", "Message your team"],
        ["Tools teammates use", "Terminals", "Browser and pages", "Git and GitHub", "MCP servers", "Computer use", "Outside agents", "When usage runs out"],
        ["Providers and sign-in", "What each provider can do", "ACP agents"],
        ["Settings", "Keyboard shortcuts", "Command line", "Privacy and network", "Troubleshooting", "FAQ", "Changelog", "Website privacy"]
      ]);
      expect(DocsFixture.all(nav, "a").map(t => t.getAttribute("href"))).toEqual(DocsCatalog.pages.map(t => t.link));
      expect(DocsFixture.all(nav, ":scope > a")).toEqual([]);
    });

    it("starts the menu with the Start group's list and puts the kit's 12px space above each group header after it, beside the menu's 4px gap on a desktop", async () => {
      await DocsFixture.viewAsync(DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT);
      const host = DocsFixture.host(await renderAsync("/"));
      const others = DocsFixture.all(host, "#nol-site-docs-menu nol-section-header");

      expect(DocsFixture.one(host, "#nol-site-docs-menu").firstElementChild?.classList.contains("nol-site-docs-menu-list")).toBe(true);
      expect(others.map(t => Number.parseFloat(getComputedStyle(t).marginTop))).toEqual(others.map(() => 12));
      expect(others.map(t => t.previousElementSibling?.tagName)).toEqual(others.map(() => "UL"));
      expect(others.map(t => t.getBoundingClientRect().top - (t.previousElementSibling?.getBoundingClientRect().bottom ?? Number.NaN)))
        .toEqual(others.map(() => expect.closeTo(16, 1)));
    });

    it.each(DocsCatalog.pages.map(t => [t.link, t.title]))("marks only %s's link current on its page, and shows its title as the page's heading and in the tab as Noldova TeamRun's", async (link, title) => {
      const fixture = await renderAsync(link);
      const nav = DocsFixture.one(DocsFixture.host(fixture), "#nol-site-docs-menu");

      expect(DocsFixture.all(nav, "[aria-current=page]").map(t => t.textContent.trim())).toEqual([title]);
      expect(DocsFixture.all(nav, ".nol-site-docs-menu-current").map(t => t.textContent.trim())).toEqual([title]);
      expect(heading(fixture)).toBe(title);
      expect(document.title).toBe(link === "/" ? "Noldova TeamRun — Docs" : `Noldova TeamRun — ${title}`);
      expect(DocsFixture.one(DocsFixture.host(fixture), "nol-site-footer .nol-site-footer-fine-print").textContent.trim()).toBe(Resources.footerFinePrint);
    });

    it("reaches the Install page from its menu group and moves the current mark to it", async () => {
      const fixture = await renderAsync("/");
      const nav = DocsFixture.one(DocsFixture.host(fixture), "#nol-site-docs-menu");

      await userEvent.click(DocsFixture.byText(nav, "a", "Install"));

      await DocsFixture.untilAsync(() => expect(heading(fixture)).toBe("Install"));
      expect(DocsFixture.byText(nav, "a", "Install").getAttribute("aria-current")).toBe("page");
      expect(DocsFixture.byText(nav, "a", "TeamRun").getAttribute("aria-current")).toBeNull();
    });

    describe.each(DocsFixture.MODES)("in the $mode mode", ({ mode }) => {
      it("starts each link's text at the same edge, a rem-measured inset from the menu's, and fills the current one inside the menu", async () => {
        DocsFixture.setMode(mode);
        const nav = DocsFixture.one(DocsFixture.host(await renderAsync("/install")), "#nol-site-docs-menu");
        const rem = DocsFixture.rem();
        const navBox = nav.getBoundingClientRect();
        const starts = DocsFixture.all(nav, ".nol-site-docs-menu-link").map(t => {
          const range = document.createRange();
          range.selectNodeContents(t);
          return range.getBoundingClientRect().left;
        });
        const current = DocsFixture.byText(nav, "a", "Install");
        const box = current.getBoundingClientRect();

        expect(new Set(starts.map(t => Math.round((t - navBox.left) / rem * 100) / 100)).size).toBe(1);
        expect(box.left).toBeGreaterThanOrEqual(navBox.left);
        expect(box.right).toBeLessThanOrEqual(navBox.right);
        expect(getComputedStyle(current).backgroundColor).not.toBe(getComputedStyle(DocsFixture.byText(nav, "a", "Settings")).backgroundColor);
      });
    });
  });

  describe.each([
    ["Light", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    ["Dark", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    ["Light", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT],
    ["Dark", DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT]
  ])("in the %s mode at %ipx wide, while the page scrolls", (mode, width, height) => {
    const scrolledAsync = async (): Promise<ScrolledPage> => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(SamplePageFixture.LINK));
      const header = DocsFixture.one(host, "nol-site-header");
      await sampleAsync(host);
      const before = header.getBoundingClientRect().height;
      window.scrollTo(0, document.documentElement.scrollHeight / 2);
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(before));
      return new ScrolledPage(host, header, before);
    };

    it("keeps the header at the top of the window, at its height and in front of the page", async () => {
      const { header, headerHeight: before } = await scrolledAsync();
      const box = header.getBoundingClientRect();

      expect(box.top).toBe(0);
      expect(box.height).toBeCloseTo(before, 1);
      expect(getComputedStyle(header).backgroundColor).toMatch(/^rgb\(/u);
      expect(header.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 1))).toBe(true);
      expect(header.contains(document.elementFromPoint(box.left + 1, box.top + 1))).toBe(true);
    });

    it("keeps the menu below the header, a step down on a desktop, in front of the page and in the window wherever the page is scrolled, scrolling on its own in a window too short for it", async () => {
      const { host } = await scrolledAsync();
      const menu = DocsFixture.one(host, "#nol-site-docs-menu");
      const step = width === DocsFixture.PHONE_WIDTH ? 0 : menuStep();
      if (width === DocsFixture.PHONE_WIDTH) {
        await userEvent.click(DocsFixture.one(host, "button.nol-site-docs-menu-button"));
        await DocsFixture.untilAsync(() => expect(menu.getBoundingClientRect().height).toBeGreaterThan(0));
      }
      const expectInView = (): void => {
        const box = menu.getBoundingClientRect();

        expect(Math.abs(box.top - topOf(host) - step)).toBeLessThanOrEqual(0.5);
        expect(box.bottom).toBeLessThanOrEqual(window.innerHeight + 0.5);
        expect(menu.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
      };

      expectInView();
      const scrolled = window.scrollY;
      window.scrollTo(0, scrolled + window.innerHeight / 2);
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(scrolled));
      expectInView();
      await DocsFixture.viewAsync(width, DocsFixture.SHORT_HEIGHT);
      await DocsFixture.untilAsync(() => expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight));
      expectInView();
      menu.scrollTop = menu.scrollHeight;

      expect(menu.scrollTop).toBeGreaterThan(0);
    });

    it("lands a heading an address names fully below the header, and below the search's band on a desktop", async () => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(`${SamplePageFixture.LINK}#your-first-chat`));
      const header = DocsFixture.one(host, "nol-site-header");
      await sampleAsync(host);
      const band = DocsFixture.one(host, ".nol-site-docs-main-search");
      const edge = (): number => width === DocsFixture.PHONE_WIDTH ? topOf(host) : band.getBoundingClientRect().bottom;

      await DocsFixture.untilAsync(() => {
        const target = DocsFixture.one(host, "#your-first-chat");
        expect(window.scrollY).toBeGreaterThan(0);
        expect(Math.abs(target.getBoundingClientRect().top - edge())).toBeLessThanOrEqual(1);
      });
      expect(header.getBoundingClientRect().top).toBe(0);
    });
  });

  it.each(["sandbox", "staging"])("gives the header's and footer's links to TeamRun's website at the %s stage, and leaves the docs site's own and other sites' links as they are", async stage => {
    const host = DocsFixture.host(await renderAsync("/", [DocsFixture.stageAt(`teamrun.${stage}.noldova.dev`)]));
    const header = DocsFixture.one(host, "nol-site-header");
    const website = `https://teamrun.${stage}.noldova.com`;

    expect(DocsFixture.all(header, ".nol-site-nav-link").map(t => t.getAttribute("href"))).toEqual([`${website}/`, "/changelog"]);
    expect(DocsFixture.one(header, ".nol-site-download").getAttribute("href")).toBe(`${website}/download/`);
    expect(DocsFixture.all(header, ".nol-site-social").map(t => t.getAttribute("href")))
      .toEqual(["https://github.com/noldova-com/teamrun", "https://x.com/noldova"]);
    expect(DocsFixture.all(DocsFixture.one(host, "nol-site-footer"), ".nol-site-footer-group a").map(t => t.getAttribute("href"))).toEqual([
      `${website}/download/`, "/", "/changelog", "https://github.com/noldova-com/teamrun", "https://x.com/noldova", "/website-privacy"
    ]);
  });

  it("sets the root's header height as it first renders, before a frame lets the header's size be observed", () => {
    const root = document.documentElement;
    root.style.removeProperty("--nol-site-docs-header-height");
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withComponentInputBinding()), provideMarkdown(), TooltipFixture.atOnce] });
    const fixture = TestBed.createComponent(DocsShellComponent);
    fixture.detectChanges();
    const host = DocsFixture.host(fixture);
    const height = DocsFixture.one(host, "nol-site-header").getBoundingClientRect().height + DocsFixture.one(host, ".nol-site-docs-pages-bar").getBoundingClientRect().height;

    expect(root.style.getPropertyValue("--nol-site-docs-header-height")).toBe(`${height}px`);
  });

  it("takes the header height off the root when it goes", async () => {
    const fixture = await renderAsync("/");
    const root = document.documentElement;
    await DocsFixture.untilAsync(() => expect(root.style.getPropertyValue("--nol-site-docs-header-height")).not.toBe(String()));

    fixture.destroy();

    expect(root.style.getPropertyValue("--nol-site-docs-header-height")).toBe(String());
  });

  it("leaves the header height to whatever replaced it once the shell is out of the page, as a development server's swap leaves it", async () => {
    const fixture = await renderAsync("/");
    const root = document.documentElement;
    const host = DocsFixture.host(fixture);
    const header = DocsFixture.one(host, "nol-site-header");
    await DocsFixture.untilAsync(() => expect(root.style.getPropertyValue("--nol-site-docs-header-height")).not.toBe(String()));
    root.style.setProperty("--nol-site-docs-header-height", "1px");
    const removed = new Promise<void>(resolve => {
      const sizes = new ResizeObserver(() => {
        sizes.disconnect();
        resolve();
      });
      sizes.observe(header);
    });

    host.remove();
    await removed;

    expect(root.style.getPropertyValue("--nol-site-docs-header-height")).toBe("1px");
  });

  describe("under forced colors", () => {
    afterEach(() => ForcedColorsFixture.resetAsync());

    it("keeps the header at the top and in front of the page, filled with the window's ground", async () => {
      await ForcedColorsFixture.activateAsync();
      const host = DocsFixture.host(await renderAsync(SamplePageFixture.LINK));
      const header = DocsFixture.one(host, "nol-site-header");
      await sampleAsync(host);
      window.scrollTo(0, document.documentElement.scrollHeight / 2);
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(0));
      const box = header.getBoundingClientRect();

      expect(box.top).toBe(0);
      expect(getComputedStyle(header).backgroundColor).toBe(ForcedColorsFixture.resolve("Canvas"));
      expect(header.contains(document.elementFromPoint(box.left + box.width / 2, box.bottom - 1))).toBe(true);
    });

    const expectCurrentMarkedAsync = async (nav: HTMLElement): Promise<void> => {
      const current = DocsFixture.byText(nav, "a", "Install");
      const other = DocsFixture.byText(nav, "a", "Getting started");
      const box = current.getBoundingClientRect();
      const navBox = nav.getBoundingClientRect();

      expect(current.getAttribute("aria-current")).toBe("page");
      expect(getComputedStyle(current).backgroundColor).toBe(ForcedColorsFixture.resolve("Highlight"));
      expect(getComputedStyle(current).color).toBe(ForcedColorsFixture.resolve("HighlightText"));
      expect(getComputedStyle(other).backgroundColor).not.toBe(ForcedColorsFixture.resolve("Highlight"));
      expect(getComputedStyle(other).color).not.toBe(ForcedColorsFixture.resolve("HighlightText"));
      expect(box.width).toBe(other.getBoundingClientRect().width);
      expect(box.left).toBeGreaterThanOrEqual(navBox.left);
      expect(box.right).toBeLessThanOrEqual(navBox.right);
      expect(current.contains(document.elementFromPoint(box.left + 1, box.top + box.height / 2))).toBe(true);

      await userEvent.keyboard("{Shift}");
      current.focus();
      await DocsFixture.untilAsync(() => expect(current.matches(":focus-visible")).toBe(true));
      expect(getComputedStyle(current).outlineColor).toBe(ForcedColorsFixture.resolve("HighlightText"));
      expect(getComputedStyle(current).outlineStyle).toBe("solid");

      await userEvent.hover(current);
      await DocsFixture.untilAsync(() => expect(current.matches(":hover")).toBe(true));
      expect(getComputedStyle(current).backgroundColor).toBe(ForcedColorsFixture.resolve("Highlight"));
      expect(getComputedStyle(current).color).toBe(ForcedColorsFixture.resolve("HighlightText"));
    };

    describe.each(DocsFixture.MODES)("in the $mode mode", ({ mode }) => {
      it("marks the menu's current page with the highlight fill and its text on a desktop, through hover and focus", async () => {
        DocsFixture.setMode(mode);
        await ForcedColorsFixture.activateAsync();
        const nav = DocsFixture.one(DocsFixture.host(await renderAsync("/install")), "#nol-site-docs-menu");
        await DocsFixture.untilAsync(() => expect(getComputedStyle(nav).display).toBe("grid"));

        await expectCurrentMarkedAsync(nav);
      });

      it("marks the current page the same way in the phone menu", async () => {
        DocsFixture.setMode(mode);
        await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
        await ForcedColorsFixture.activateAsync();
        const host = DocsFixture.host(await renderAsync("/install"));
        const nav = DocsFixture.one(host, "#nol-site-docs-menu");
        const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");

        button.focus();
        await userEvent.keyboard("{Enter}");
        await DocsFixture.untilAsync(() => expect(getComputedStyle(nav).display).toBe("grid"));

        await expectCurrentMarkedAsync(nav);
      });
    });
  });

  describe.each(DocsFixture.MODES)("on a phone in the $mode mode, a $scheme color scheme", ({ mode, scheme }) => {
    it("starts the page's content right under the header, and opens the menu above it from the menu button", async () => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
      const host = DocsFixture.host(await renderAsync("/install"));
      const header = DocsFixture.one(host, "nol-site-header");
      const menu = DocsFixture.one(host, "#nol-site-docs-menu");
      const main = DocsFixture.one(host, "main");
      const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");

      expect(getComputedStyle(document.documentElement).colorScheme).toBe(scheme);
      expect(main.getBoundingClientRect().top).toBe(topOf(host));
      expect(DocsFixture.one(host, ".nol-site-docs-pages-bar").getBoundingClientRect().top).toBe(header.getBoundingClientRect().bottom);
      expect(DocsFixture.one(main, "h1").getBoundingClientRect().bottom).toBeLessThanOrEqual(DocsFixture.PHONE_HEIGHT / 2);
      expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(header.getBoundingClientRect().left);

      await userEvent.click(button);
      await DocsFixture.untilAsync(() => expect(button.getAttribute("aria-expanded")).toBe("true"));
      expect(menu.getBoundingClientRect().top).toBe(topOf(host));
      expect(menu.getBoundingClientRect().bottom).toBeLessThanOrEqual(main.getBoundingClientRect().top);
      expect(DocsFixture.overflowWidth()).toBe(0);

      await userEvent.click(button);
      await DocsFixture.untilAsync(() => expect(getComputedStyle(menu).display).toBe("none"));
      expect(button.getAttribute("aria-expanded")).toBe("false");
    });
  });

  it("opens and closes the menu from the keyboard, and Escape closes it with the focus back on its button", async () => {
    await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
    const host = DocsFixture.host(await renderAsync("/"));
    const menu = DocsFixture.one(host, "#nol-site-docs-menu");
    const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");

    button.focus();
    await userEvent.keyboard("{Enter}");
    await DocsFixture.untilAsync(() => expect(button.getAttribute("aria-expanded")).toBe("true"));
    await userEvent.keyboard(" ");
    await DocsFixture.untilAsync(() => expect(button.getAttribute("aria-expanded")).toBe("false"));

    await userEvent.keyboard("{Enter}");
    await DocsFixture.untilAsync(() => expect(getComputedStyle(menu).display).toBe("grid"));
    DocsFixture.byText(menu, "a", "Install").focus();
    await userEvent.keyboard("{Escape}");

    await DocsFixture.untilAsync(() => expect(button.getAttribute("aria-expanded")).toBe("false"));
    expect(document.activeElement).toBe(button);
  });

  it.each([["another page", "Install"], ["the page already shown", "TeamRun"]])(
    "closes the menu and moves the focus to the page's heading when a phone reader chooses %s", async (_case, title) => {
      await DocsFixture.viewAsync(DocsFixture.PHONE_WIDTH, DocsFixture.PHONE_HEIGHT);
      const host = DocsFixture.host(await renderAsync("/"));
      const menu = DocsFixture.one(host, "#nol-site-docs-menu");
      const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");

      await userEvent.click(button);
      await DocsFixture.untilAsync(() => expect(getComputedStyle(menu).display).toBe("grid"));
      await userEvent.click(DocsFixture.byText(menu, "a", title));

      await DocsFixture.untilAsync(() => expect(document.activeElement?.tagName).toBe("H1"));
      expect(document.activeElement?.textContent?.trim()).toBe(title);
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(getComputedStyle(menu).display).toBe("none");
    });

  it("leaves the focus on a desktop menu's link the reader chose", async () => {
    const fixture = await renderAsync("/");
    const link = DocsFixture.byText(DocsFixture.one(DocsFixture.host(fixture), "#nol-site-docs-menu"), "a", "Install");

    await userEvent.click(link);
    await DocsFixture.untilAsync(() => expect(heading(fixture)).toBe("Install"));

    expect(document.activeElement).toBe(link);
  });

  it("reaches a page from a search for its title", async () => {
    const fixture = await renderAsync("/");
    const host = DocsFixture.host(fixture);

    await userEvent.fill(DocsFixture.one(host, "input[type=search]"), "acp");
    await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, ".nol-site-docs-search-title").map(t => t.textContent.trim())[0]).toBe("ACP agents"));
    await userEvent.click(DocsFixture.byText(host, ".nol-site-docs-search-title", "ACP agents"));

    await DocsFixture.untilAsync(() => expect(heading(fixture)).toBe("ACP agents"));
    expect(host.querySelector(".nol-site-docs-search-results")).toBeNull();
  });

  it("finds a word in a guide page's text, showing its section and the word marked, and opens that section on a click and on Enter", async () => {
    const fixture = await renderAsync("/");
    const host = DocsFixture.host(fixture);
    const field = DocsFixture.one(host, "input[type=search]");
    const searchAsync = async (): Promise<HTMLElement> => {
      await userEvent.fill(field, "sha256");
      await DocsFixture.untilAsync(() => expect(DocsFixture.all(host, ".nol-site-docs-search-title").map(t => t.textContent.trim())).toEqual(["Install"]));
      return DocsFixture.one(host, ".nol-site-docs-search-option");
    };

    const option = await searchAsync();
    expect([DocsFixture.one(option, ".nol-site-docs-search-section").textContent.trim(), DocsFixture.all(option, "mark").map(t => t.textContent)])
      .toEqual(["Checking a download", ["sha256"]]);
    expect(DocsFixture.one(option, ".nol-site-docs-search-snippet").textContent).toContain("Every file on a release has a .sha256 file");
    await userEvent.click(DocsFixture.one(option, "a"));
    await DocsFixture.routedAsync(TestBed.inject(Router), "/install#checking-a-download");
    await DocsFixture.untilAsync(() => expect(DocsFixture.one(host, "#checking-a-download").textContent.trim()).toBe("Checking a download"));

    await TestBed.inject(Router).navigateByUrl("/");
    await searchAsync();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await DocsFixture.routedAsync(TestBed.inject(Router), "/install#checking-a-download");
  });

  it("finds the guide's pages by title, menu group, heading and text, in any order of the words, and finds no Markdown marks", async () => {
    const host = DocsFixture.host(await renderAsync("/"));
    const field = DocsFixture.one(host, "input[type=search]");
    const list = ".nol-site-docs-search-results";
    const searchAsync = async (query: string): Promise<readonly (readonly string[])[]> => {
      await userEvent.fill(field, String.empty);
      await DocsFixture.untilAsync(() => expect(host.querySelector(list)).toBeNull());
      await userEvent.fill(field, query);
      await DocsFixture.untilAsync(() => expect(host.querySelector(list)).not.toBeNull());
      return DocsFixture.all(host, ".nol-site-docs-search-result").map(t => [
        DocsFixture.one(t, ".nol-site-docs-search-title").textContent.trim(),
        t.querySelector(".nol-site-docs-search-section")?.textContent.trim() ?? String.empty,
        String(t.getAttribute("href"))
      ]);
    };
    const start = DocsCatalog.pages.filter(t => t.group === DocsGroup.Start).map(t => t.title);

    expect((await searchAsync(" Install ")).slice(0, 2)).toEqual([["Install", "", "/install"],
      ["Providers and sign-in", "When you install it yourself", "/providers#when-you-install-it-yourself"]]);
    expect((await searchAsync("START")).slice(0, start.length).map(t => t[0])).toEqual(start);
    expect(await searchAsync("1. Add a provider")).toContainEqual(["Getting started", "1. Add a provider", "/getting-started#1-add-a-provider"]);
    const sent = await searchAsync("message send");
    expect(sent[0]?.slice(0, 2)).toEqual(["Write to your teammates", "Send a message"]);
    expect(await searchAsync("send message")).toEqual(sent);
    const common = (await searchAsync("the")).map(t => t[0]);
    expect(new Set(common).size).toBe(common.length);
    for (const mark of ["](", "![", "**", "``", "| ---"])
      expect(await searchAsync(mark), mark).toEqual([]);
    expect((await searchAsync("`")).map(t => t[0]).sort()).toEqual(DocsCatalog.pages.filter(t => t.text.includes("\\`")).map(t => t.title).sort());
  });

  it("lists exactly the second- and third-level headings of every guide page on its outline, each linking to its heading, none for a page without them, and every link to a section among them", async () => {
    const host = DocsFixture.host(await renderAsync("/"));
    const outline = "nav[aria-labelledby=\"nol-site-docs-outline-title\"]";
    const sections = new Set<string>();

    for (const page of DocsCatalog.pages) {
      await TestBed.inject(Router).navigateByUrl(page.link);
      await DocsFixture.untilAsync(() => {
        const main = DocsFixture.one(host, "main");
        expect(DocsFixture.one(main, "h1").textContent.trim()).toBe(page.title);
        expect(DocsFixture.all(main, ".nol-markdown-blocks > *").length).toBeGreaterThan(0);
        const own = DocsFixture.all(main, ".nol-markdown-heading[role=heading]").filter(t => ["2", "3"].includes(String(t.getAttribute("aria-level"))));
        const links = DocsFixture.all(host, `${outline} a`);
        expect(links.map(t => t.textContent.trim())).toEqual(own.map(t => t.textContent.trim()));
        expect(links.map(t => new URL(String(t.getAttribute("href")), document.baseURI).hash)).toEqual(own.map(t => `#${t.id}`));
        expect(Object.isNull(host.querySelector(outline))).toBe(own.length === 0);
      });
      for (const link of DocsFixture.all(host, `${outline} a`))
        sections.add(`${page.link}${new URL(String(link.getAttribute("href")), document.baseURI).hash}`);
    }
    const links = DocsCatalog.pages.flatMap(t => [...t.text.matchAll(/\]\(https:\/\/teamrun\.noldova\.dev(\/[^)\s]*#[^)\s]*)\)/gu)].map(u => String(u[1])));
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter(t => !sections.has(t))).toEqual([]);
  });

  it("shows the TeamRun page at the site's root", async () => {
    expect(heading(await renderAsync("/"))).toBe("TeamRun");
  });

  describe.each([
    ["Light", 1920, 1080, "a 1920 by 1080 window, wider than the site's layout"],
    ["Dark", 1920, 1080, "a 1920 by 1080 window, wider than the site's layout"],
    ["Light", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT, "a 1280 by 800 window"],
    ["Dark", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT, "a 1280 by 800 window"],
    ["Light", DocsFixture.DESKTOP_WIDTH / 2, DocsFixture.DESKTOP_HEIGHT / 2, "that window at 200% zoom"],
    ["Dark", DocsFixture.DESKTOP_WIDTH / 2, DocsFixture.DESKTOP_HEIGHT / 2, "that window at 200% zoom"]
  ])("in the %s mode at %i by %i CSS pixels, %s", (mode, width, height) => {
    const pageAsync = async (): Promise<HTMLElement> => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(SamplePageFixture.LINK));
      await sampleAsync(host);
      return host;
    };

    const resolve = (host: HTMLElement, property: string, value: string): string => {
      const probe = host.appendChild(document.createElement("span"));
      probe.style.setProperty(property, value);
      const resolved = getComputedStyle(probe).getPropertyValue(property);
      probe.remove();
      return resolved;
    };

    it("draws the docs' text at 14px, its menu's lines 20px tall and its paragraphs' one and a half times as tall, and its page title at the kit's heading size", async () => {
      const host = await pageAsync();
      const rem = DocsFixture.rem();
      const text = DocsFixture.one(host, "main .nol-markdown-blocks p.nol-markdown-paragraph");
      const link = DocsFixture.one(host, ".nol-site-docs-menu-link");
      const size = (element: HTMLElement): number => Number.parseFloat(getComputedStyle(element).fontSize) / rem;

      expect([size(text), size(link)]).toEqual(Array(2).fill(expect.closeTo(0.875, 3)));
      expect(Number.parseFloat(getComputedStyle(link).lineHeight) / rem).toBeCloseTo(1.25, 3);
      expect(Number.parseFloat(getComputedStyle(text).lineHeight)).toBeCloseTo(Number.parseFloat(getComputedStyle(text).fontSize) * 1.5, 2);
      expect(getComputedStyle(DocsFixture.one(host, "main h1")).fontSize).toBe(resolve(host, "font-size", "var(--nol-text-heading)"));
    });

    it("keeps the header opaque in the window's color, with nothing showing through it, once the page scrolls under it", async () => {
      const host = await pageAsync();
      const header = DocsFixture.one(host, "nol-site-header");

      window.scrollTo(0, document.documentElement.scrollHeight / 2);

      await DocsFixture.untilAsync(() => expect(header.classList.contains("nol-site-header-scrolled")).toBe(true));
      const style = getComputedStyle(header);
      expect([header.classList.contains("nol-site-header-translucent"), style.backgroundColor, style.backdropFilter])
        .toEqual([false, resolve(host, "background-color", "var(--nol-window)"), "none"]);
    });

    it("keeps the header at the window's top and the menu below it, a step down beside the page, in front of the page and in the window, wherever the page is scrolled", async () => {
      const host = await pageAsync();
      const step = width >= 48 * DocsFixture.rem() ? menuStep() : 0;
      const header = DocsFixture.one(host, "nol-site-header");
      const menu = DocsFixture.one(host, "#nol-site-docs-menu");
      const button = DocsFixture.one(host, "button.nol-site-docs-menu-button");
      if (button.getBoundingClientRect().width > 0) {
        await userEvent.click(button);
        await DocsFixture.untilAsync(() => expect(menu.getBoundingClientRect().height).toBeGreaterThan(0));
      }
      const expectInView = (): void => {
        const box = menu.getBoundingClientRect();

        expect(header.getBoundingClientRect().top).toBe(0);
        expect(Math.abs(box.top - topOf(host) - step)).toBeLessThanOrEqual(0.5);
        expect(box.bottom).toBeLessThanOrEqual(window.innerHeight + 0.5);
        expect(menu.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
      };

      expectInView();
      const end = DocsFixture.one(host, ".nol-site-docs-body").getBoundingClientRect().bottom - window.innerHeight;
      window.scrollTo(0, Math.min(document.documentElement.scrollHeight / 2, end));
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(0));
      expectInView();
    });

    it("lays the menu, the page and the list across at most the site's content width and its inset on each side, as the header's content, centered in the window, in from its sides from 48rem wide, the page filling the space between them", async () => {
      const host = await pageAsync();
      const rem = DocsFixture.rem();
      const body = DocsFixture.one(host, ".nol-site-docs-body");
      const box = body.getBoundingClientRect();
      const style = getComputedStyle(body);
      const main = DocsFixture.one(host, "main");
      const mainBox = main.getBoundingClientRect();
      const mainStyle = getComputedStyle(main);
      const page = DocsFixture.one(host, ".nol-site-docs-page").getBoundingClientRect();
      const inset = width >= 48 * rem ? tokenRem("--nol-site-padding-inline") - tokenRem("--nol-space-4") : 0;

      expect(box.width / rem).toBeLessThanOrEqual(tokenRem("--nol-site-content-width") + 2 * tokenRem("--nol-site-padding-inline") + 0.01);
      expect(Math.abs(box.left - (document.documentElement.clientWidth - box.right)) / rem).toBeLessThanOrEqual(0.01);
      expect([Number.parseFloat(style.paddingInlineStart) / rem, Number.parseFloat(style.paddingInlineEnd) / rem])
        .toEqual([expect.closeTo(inset, 3), expect.closeTo(inset, 3)]);
      expect(Math.abs(page.left - mainBox.left - Number.parseFloat(mainStyle.paddingInlineStart)) / rem).toBeLessThanOrEqual(0.01);
      expect(Math.abs(mainBox.right - Number.parseFloat(mainStyle.paddingInlineEnd) - page.right) / rem).toBeLessThanOrEqual(0.01);
      expect(DocsFixture.overflowWidth()).toBe(0);
    });
  });

  describe.each([
    ["Light", 1920, 1080],
    ["Dark", 1920, 1080],
    ["Light", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT],
    ["Dark", DocsFixture.DESKTOP_WIDTH, DocsFixture.DESKTOP_HEIGHT]
  ])("on a desktop in the %s mode at %i by %i CSS pixels", (mode, width, height) => {
    const deskAsync = async (): Promise<HTMLElement> => {
      DocsFixture.setMode(mode);
      await DocsFixture.viewAsync(width, height);
      const host = DocsFixture.host(await renderAsync(SamplePageFixture.LINK));
      await DocsFixture.untilAsync(() => expect(host.querySelectorAll(".nol-site-docs-outline-link").length).toBeGreaterThan(0));
      return host;
    };

    it("starts the header's lockup where the menu's text starts, and ends the header's Download button where the list's links end", async () => {
      const host = await deskAsync();
      const rem = DocsFixture.rem();
      const range = document.createRange();
      range.selectNodeContents(DocsFixture.one(host, ".nol-site-docs-menu-link"));
      const menuText = range.getBoundingClientRect().left;
      const list = DocsFixture.one(host, ".nol-site-docs-outline-list");
      const download = DocsFixture.one(host, "nol-site-header .nol-site-download").getBoundingClientRect();

      expect(Math.abs(DocsFixture.one(host, "nol-site-header .nol-site-lockup-link").getBoundingClientRect().left - menuText) / rem).toBeLessThanOrEqual(0.01);
      expect(Math.abs(download.right - list.getBoundingClientRect().right) / rem).toBeLessThanOrEqual(0.01);
    });

    it("starts the search box, the menu's first link and the list's title on one line, the list's title at the top of its capitals, and keeps them there as the page scrolls", async () => {
      const host = await deskAsync();
      const rem = DocsFixture.rem();
      const header = Number.parseFloat(document.documentElement.style.getPropertyValue("--nol-site-docs-header-height"));
      const start = DocsFixture.one(host, "#nol-site-docs-menu .nol-site-docs-menu-link");
      const band = DocsFixture.one(host, ".nol-site-docs-main-search");
      const tops = (): readonly number[] => [
        DocsFixture.one(host, "nol-site-docs-search input").getBoundingClientRect().top,
        start.getBoundingClientRect().top,
        DocsFixture.one(host, ".nol-site-docs-outline-title").getBoundingClientRect().top
      ];

      expect(getComputedStyle(DocsFixture.one(host, ".nol-site-docs-outline-title")).getPropertyValue("text-box-trim")).toBe("trim-start");
      expect(tops().map(t => Math.abs(t - header - 1.5 * rem) <= 0.5)).toEqual([true, true, true]);
      window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: "instant" });
      await DocsFixture.untilAsync(() => expect(window.scrollY).toBeGreaterThan(0));

      expect(tops().map(t => Math.abs(t - header - 1.5 * rem) <= 0.5)).toEqual([true, true, true]);
      expect(Math.abs(band.getBoundingClientRect().top - header)).toBeLessThanOrEqual(0.5);
      expect(band.contains(document.elementFromPoint(band.getBoundingClientRect().left + 1, band.getBoundingClientRect().bottom - 1))).toBe(true);
    });

    it("keeps the menu and the list under the header at the page's end, with the footer between them under the text", async () => {
      const host = await deskAsync();
      const header = Number.parseFloat(document.documentElement.style.getPropertyValue("--nol-site-docs-header-height"));
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
      await DocsFixture.untilAsync(() => expect(Math.ceil(window.scrollY + window.innerHeight)).toBeGreaterThanOrEqual(document.documentElement.scrollHeight));
      const menu = DocsFixture.one(host, ".nol-site-docs-menu").getBoundingClientRect();
      const outline = DocsFixture.one(host, "nol-site-docs-outline").getBoundingClientRect();
      const footer = DocsFixture.one(host, "nol-site-footer").getBoundingClientRect();

      expect([menu.top, outline.top]).toEqual([header + menuStep(), header]);
      expect([menu.bottom <= window.innerHeight, outline.bottom <= window.innerHeight]).toEqual([true, true]);
      expect([menu.right <= footer.left + 0.5, footer.right <= outline.left + 0.5, footer.bottom >= window.innerHeight - 0.5]).toEqual([true, true, true]);
    });

    it("scrolls the menu and the list on their own, keeping the list's heading in view and both inside the window", async () => {
      const host = await deskAsync();
      const menu = DocsFixture.one(host, ".nol-site-docs-menu");
      const list = DocsFixture.one(host, ".nol-site-docs-outline-list");
      const title = DocsFixture.one(host, ".nol-site-docs-outline-title");

      expect([getComputedStyle(menu).overflowY, getComputedStyle(list).overflowY]).toEqual(["auto", "auto"]);
      expect(list.contains(title)).toBe(false);
      expect([menu.getBoundingClientRect().bottom <= window.innerHeight, DocsFixture.one(host, "nol-site-docs-outline").getBoundingClientRect().bottom <= window.innerHeight])
        .toEqual([true, true]);
    });
  });
});
