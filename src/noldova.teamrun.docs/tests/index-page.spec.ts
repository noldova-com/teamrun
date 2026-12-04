/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { indexPage } from "@docs-generated/index-page";

import { Resources } from "../src/resources";
import { BrandFileFixture } from "./fixtures/brand-file.fixture";
import { ServedMark } from "./fixtures/served-mark";

describe("The page shell", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-nol-theme-mode");
    localStorage.removeItem("noldova-theme");
  });

  it("lets search engines index the site", () => {
    const head = new DOMParser().parseFromString(indexPage, "text/html").head;

    expect(head.querySelectorAll("meta[name=robots]")).toHaveLength(0);
  });

  it.each([["light", "Light"], ["dark", "Dark"], ["system", null], ["Dark", null], [null, null]])(
    "applies a saved noldova-theme of %s before the page renders, as every Noldova site does", (saved, mode) => {
      const script = new DOMParser().parseFromString(indexPage, "text/html").head.querySelector("script:not([src])")?.textContent ?? String();
      const root = document.documentElement;
      root.removeAttribute("data-nol-theme-mode");
      if (Object.isNull(saved))
        localStorage.removeItem("noldova-theme");
      else
        localStorage.setItem("noldova-theme", saved);

      new Function(script)();

      expect(root.getAttribute("data-nol-theme-mode")).toBe(mode);
    });

  it("titles the site Noldova TeamRun's docs", () => {
    const head = new DOMParser().parseFromString(indexPage, "text/html").head;

    expect(head.querySelector("title")?.textContent).toBe("Noldova TeamRun — Docs");
  });

  it("gives TeamRun's favicon, its SVG icon and its touch icon from @noldova/brand, each served as the package has it", async () => {
    const head = new DOMParser().parseFromString(indexPage, "text/html").head;
    const icons = [...head.querySelectorAll("link[rel=icon], link[rel=apple-touch-icon]")].map(t => [t.getAttribute("rel"), t.getAttribute("href"), t.getAttribute("type"), t.getAttribute("sizes")]);

    expect(icons).toEqual([
      ["icon", "/brand/teamrun-favicon.ico", null, "32x32"],
      ["icon", "/brand/teamrun.svg", "image/svg+xml", null],
      ["apple-touch-icon", "/brand/teamrun-180.png", null, null]
    ]);
    expect(await BrandFileFixture.servedAsync([new ServedMark("/brand/teamrun-favicon.ico", "icons/teamrun-favicon.ico"),
      new ServedMark("/brand/teamrun.svg", "icons/teamrun.svg"), new ServedMark("/brand/teamrun-180.png", "icons/teamrun-180.png")]))
      .toEqual(["/brand/teamrun-favicon.ico 200 true", "/brand/teamrun.svg 200 true", "/brand/teamrun-180.png 200 true"]);
  });

  it("serves the header's light and dark marks and the wordmark as @noldova/brand has them", async () => {
    expect(await BrandFileFixture.servedAsync([new ServedMark(Resources.productMarkFile, "icons/teamrun-glyph-on-light.svg"),
      new ServedMark(Resources.productMarkDarkFile, "icons/teamrun-glyph-on-dark.svg"),
      new ServedMark(Resources.productWordmarkFile, "logos/teamrun-wordmark-on-light.svg")]))
      .toEqual(["/brand/teamrun-glyph-on-light.svg 200 true", "/brand/teamrun-glyph-on-dark.svg 200 true", "/brand/teamrun-wordmark-on-light.svg 200 true"]);
  });
});
