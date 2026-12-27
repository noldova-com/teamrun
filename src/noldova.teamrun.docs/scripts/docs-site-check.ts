/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { Writable } from "node:stream";
import { pathToFileURL } from "node:url";

import "@noldova/context.core";
import { MaterialSymbols } from "@noldova/ui.components.angular/symbols";

import type { ICheck } from "../../../scripts/checks/interfaces/i-check.ts";
import { JsonFields } from "../../../scripts/totals/json-fields.ts";
import { DocsMenuLink } from "./docs/docs-menu-link.ts";
import { DocsSectionLink } from "./docs/docs-section-link.ts";
import { DocsSectionLinks } from "./docs/docs-section-links.ts";
import { DocsSymbols } from "./docs/docs-symbols.ts";
import { DocsSiteServer } from "./docs/docs-site-server.ts";
import type { IPlaywrightModule } from "./docs/interfaces/i-playwright-module.ts";
import type { ISiteBrowser } from "./docs/interfaces/i-site-browser.ts";
import type { ISitePage } from "./docs/interfaces/i-site-page.ts";

export class DocsSiteCheck implements ICheck {
  private static readonly SITE_FOLDER: string = "_build/docs/browser";
  private static readonly PACKAGE_MANIFEST: string = "src/noldova.teamrun.docs/package.json";
  private static readonly PLAYWRIGHT: string = "playwright";
  private static readonly HOME: string = "/";
  private static readonly ERROR_TYPE: string = "error";
  private static readonly OK_STATUS: number = 200;
  private static readonly LOAD_TIMEOUT: number = 15000;
  private static readonly TIMEOUT_ERROR: string = "TimeoutError";
  private static readonly IMAGE_TYPE: string = "image/";
  private static readonly ICONS: string =
    "Promise.all([...document.querySelectorAll('link[rel=icon], link[rel=apple-touch-icon]')].map(t => fetch(t.href).then(r => ({ link: t.getAttribute('href') ?? '', status: r.status, type: r.headers.get('content-type') ?? '' })))).then(t => JSON.stringify({ icons: t }))";
  private static readonly MENU_LINKS: string =
    "JSON.stringify({ links: [...document.querySelectorAll('a.nol-site-docs-menu-link')].map(t => ({ link: t.getAttribute('href') ?? '', title: (t.textContent ?? '').trim() })) })";
  private static readonly SETTLED: string =
    "document.querySelectorAll('h1').length > 0 && document.querySelectorAll('.nol-site-docs-page-body .nol-markdown-blocks > *').length > 0 && [...document.querySelectorAll('.nol-site-docs-page-body .nol-markdown-heading:is([aria-level=\"2\"], [aria-level=\"3\"])')].every(t => t.id !== '')";
  private static readonly SHOWN: string = "JSON.stringify({ titles: [...document.querySelectorAll('h1')].map(t => (t.textContent ?? '').trim()) })";
  private static readonly BROKEN_WORDS: string =
    "JSON.stringify({ words: [...document.querySelectorAll('.nol-markdown-table th, .nol-markdown-table td')].flatMap(cell => { const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT); const words = []; for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) for (const word of (node.textContent ?? '').matchAll(/[\\p{L}\\p{N}_]+/gu)) { const range = document.createRange(); range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length); if (new Set([...range.getClientRects()].filter(t => t.width > 0).map(t => Math.round(t.top))).size > 1) words.push(word[0]); } return words; }), names: [...document.querySelectorAll('.nol-site-docs-page .nol-markdown-table code')].filter(t => t.getClientRects().length > 1).map(t => t.textContent ?? '') })";
  private static readonly LINK_SOURCES: string =
    "JSON.stringify({ links: [...document.querySelectorAll('.nol-site-docs-page')].flatMap(t => { const page = t.cloneNode(true); page.querySelectorAll('pre, code').forEach(u => u.replaceWith('`')); return [...(page.textContent ?? '').matchAll(/[^\\n]{0,40}\\]\\([^\\n]{0,40}/gu)].map(u => u[0]); }) })";
  private static readonly SECTIONS: string =
    "JSON.stringify({ anchors: [...document.querySelectorAll('.nol-site-docs-page-body .nol-markdown-heading[id]')].map(t => t.id), links: [...document.querySelectorAll('.nol-site-docs-page-body a[href*=\"#\"]')].map(t => t.href) })";
  private static readonly SITE_STYLES: string = "getComputedStyle(document.documentElement).getPropertyValue('--nol-site-shell-gutter').trim()";
  private static readonly NEXT_FRAME: string = "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(0))))";
  private static readonly SHARE_TAGS: string =
    "JSON.stringify(Object.fromEntries([['title', 'title'], ['description', 'meta[name=\"description\"]'], ['type', 'meta[property=\"og:type\"]'], ['ogTitle', 'meta[property=\"og:title\"]'], ['twitterTitle', 'meta[name=\"twitter:title\"]'], ['ogDescription', 'meta[property=\"og:description\"]'], ['twitterDescription', 'meta[name=\"twitter:description\"]'], ['url', 'meta[property=\"og:url\"]'], ['site', 'meta[name=\"twitter:site\"]'], ['card', 'meta[name=\"twitter:card\"]'], ['image', 'meta[property=\"og:image\"]'], ['twitterImage', 'meta[name=\"twitter:image\"]'], ['width', 'meta[property=\"og:image:width\"]'], ['height', 'meta[property=\"og:image:height\"]'], ['alt', 'meta[property=\"og:image:alt\"]'], ['twitterAlt', 'meta[name=\"twitter:image:alt\"]']].map(([name, selector]) => { const tags = document.head.querySelectorAll(selector); return [name, tags.length !== 1 ? '' : name === 'title' ? tags[0].textContent ?? '' : tags[0].getAttribute('content') ?? '']; })))";
  private static readonly SHARE_TYPE: string = "website";
  private static readonly SHARE_SITE: string = "@noldova";
  private static readonly SITE_LINK: string = "https://teamrun.noldova.dev/";
  private static readonly LARGE_CARD: string = "summary_large_image";
  private static readonly SHARE_WIDTH: number = 2400;
  private static readonly SHARE_HEIGHT: number = 1260;
  private static readonly PNG_NAME: string = "PNG";
  private static readonly PNG_NAME_START: number = 1;
  private static readonly PNG_NAME_END: number = 4;
  private static readonly PNG_WIDTH_OFFSET: number = 16;
  private static readonly PNG_HEIGHT_OFFSET: number = 20;
  private static readonly PNG_HEADER_LENGTH: number = 24;
  private static readonly LATIN1: BufferEncoding = "latin1";
  private static readonly WIDTHS: readonly number[] = [1280, 375];
  private static readonly VIEW_HEIGHT: number = 800;

  private readonly root: string;
  private readonly symbols: MaterialSymbols;

  public readonly title: string = "The built docs site";

  public constructor(root: string) {
    this.root = root;
    this.symbols = DocsSymbols.create(root);
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const server = new DocsSiteServer(path.join(this.root, DocsSiteCheck.SITE_FOLDER));
    const address = await server.startAsync();
    const browser = await (await this.loadPlaywrightAsync()).default.chromium.launch();
    try {
      const findings: string[] = [];
      const images = new Set<string>();
      const sections = new DocsSectionLinks(DocsSiteCheck.SITE_LINK);
      const links = await this.readMenuAsync(browser, address, findings);
      for (const link of links)
        await this.checkPageAsync(browser, address, link.link, link.title, findings, images, sections);
      findings.push(...sections.findMissing());
      for (const image of images)
        await this.checkShareImageAsync(image, findings);
      for (const finding of findings)
        output.write(`${finding}\n`);
      output.write(`Opened ${links.length} pages of ${DocsSiteCheck.SITE_FOLDER} that the site's menu links.\n`);
      return findings.length === 0 && links.length > 0;
    }
    finally {
      await browser.close();
      await server.stopAsync();
    }
  }

  private async loadPlaywrightAsync(): Promise<IPlaywrightModule> {
    const require = createRequire(path.join(this.root, DocsSiteCheck.PACKAGE_MANIFEST));
    return import(pathToFileURL(require.resolve(DocsSiteCheck.PLAYWRIGHT)).href);
  }

  private async readMenuAsync(browser: ISiteBrowser, address: string, findings: string[]): Promise<readonly DocsMenuLink[]> {
    const page = await browser.newPage();
    try {
      const response = await page.goto(new URL(DocsSiteCheck.HOME, address).href);
      if (response?.status() !== DocsSiteCheck.OK_STATUS) {
        findings.push(DocsSiteCheck.notServed(DocsSiteCheck.HOME));
        return [];
      }
      const icons = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.ICONS)), DocsSiteCheck.HOME).objects("icons");
      if (icons.length === 0)
        findings.push(DocsSiteCheck.noIcons());
      if (String(await page.evaluate(DocsSiteCheck.SITE_STYLES)) === "")
        findings.push(DocsSiteCheck.noSiteStyles());
      for (const icon of icons.filter(t => t.count("status") !== DocsSiteCheck.OK_STATUS || !t.text("type").startsWith(DocsSiteCheck.IMAGE_TYPE)))
        findings.push(DocsSiteCheck.iconNotServed(icon.text("link"), icon.count("status"), icon.text("type")));
      const menu = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.MENU_LINKS)), DocsSiteCheck.HOME);
      return menu.objects("links").map(t => new DocsMenuLink(t.text("link"), t.text("title")));
    }
    finally {
      await page.close();
    }
  }

  private async checkPageAsync(browser: ISiteBrowser, address: string, link: string, title: string, findings: string[], images: Set<string>, sections: DocsSectionLinks): Promise<void> {
    const page = await browser.newPage();
    const errors: string[] = [];
    DocsSiteCheck.collectErrors(page, errors);
    try {
      const response = await page.goto(new URL(link, address).href);
      if (response?.status() !== DocsSiteCheck.OK_STATUS) {
        findings.push(DocsSiteCheck.notServed(link));
        return;
      }
      try {
        await page.waitForFunction(DocsSiteCheck.SETTLED, undefined, { timeout: DocsSiteCheck.LOAD_TIMEOUT });
      }
      catch (error) {
        if (!DocsSiteCheck.isTimeout(error))
          throw error;
        findings.push(DocsSiteCheck.unsettled(link));
      }
      const shown = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.SHOWN)), link);
      const sources = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.LINK_SOURCES)), link).texts("links");
      if (sources.length > 0)
        findings.push(DocsSiteCheck.linksAsText(link, sources));
      const found = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.SECTIONS)), link);
      sections.addSections(link, found.texts("anchors"));
      sections.addLinks(found.texts("links").filter(t => t.startsWith(DocsSiteCheck.SITE_LINK)).map(t => new DocsSectionLink(link, t)));
      const drawn = DocsSiteCheck.namesOf(await page.evaluate(MaterialSymbols.drawnGlyphs), link);
      const fonts = DocsSiteCheck.namesOf(await page.evaluate(MaterialSymbols.loadedFonts), link);
      findings.push(...await this.symbols.findPageProblemsAsync(link, drawn, fonts));
      for (const width of DocsSiteCheck.WIDTHS)
        await DocsSiteCheck.checkWrapsAsync(page, link, width, findings);
      const titles = shown.texts("titles");
      if (titles.length !== 1 || titles[0] !== title)
        findings.push(DocsSiteCheck.wrongTitle(link, title, titles));
      findings.push(...errors.map(t => DocsSiteCheck.logged(link, t)));
    }
    finally {
      await page.close();
    }
    await this.checkServedTagsAsync(browser, address, link, findings, images);
  }

  private async checkServedTagsAsync(browser: ISiteBrowser, address: string, link: string, findings: string[], images: Set<string>): Promise<void> {
    const page = await browser.newPage({ javaScriptEnabled: false });
    try {
      await page.goto(new URL(link, address).href);
      DocsSiteCheck.checkShareTags(JsonFields.parse(String(await page.evaluate(DocsSiteCheck.SHARE_TAGS)), link), link, findings, images);
    }
    finally {
      await page.close();
    }
  }

  private static async checkWrapsAsync(page: ISitePage, link: string, width: number, findings: string[]): Promise<void> {
    await page.setViewportSize({ width, height: DocsSiteCheck.VIEW_HEIGHT });
    await page.evaluate(DocsSiteCheck.NEXT_FRAME);
    const wraps = JsonFields.parse(String(await page.evaluate(DocsSiteCheck.BROKEN_WORDS)), link);
    const words = wraps.texts("words");
    const names = wraps.texts("names");
    if (words.length > 0)
      findings.push(DocsSiteCheck.wordsBroken(link, width, words));
    if (names.length > 0)
      findings.push(DocsSiteCheck.namesWrapped(link, width, names));
  }

  private static checkShareTags(tags: JsonFields, link: string, findings: string[], images: Set<string>): void {
    const title = tags.text("title");
    const description = tags.text("description");
    const isDescribed = title.length > 0 && tags.text("ogTitle") === title && tags.text("twitterTitle") === title
      && description.length > 0 && tags.text("ogDescription") === description && tags.text("twitterDescription") === description
      && tags.text("url") === new URL(link, DocsSiteCheck.SITE_LINK).href && tags.text("type") === DocsSiteCheck.SHARE_TYPE && tags.text("site") === DocsSiteCheck.SHARE_SITE;
    if (!isDescribed)
      findings.push(DocsSiteCheck.notDescribed(link));
    const image = tags.text("image");
    const isShared = tags.text("card") === DocsSiteCheck.LARGE_CARD && image.startsWith(DocsSiteCheck.SITE_LINK) && tags.text("twitterImage") === image
      && tags.text("width") === String(DocsSiteCheck.SHARE_WIDTH) && tags.text("height") === String(DocsSiteCheck.SHARE_HEIGHT)
      && tags.text("alt").length > 0 && tags.text("twitterAlt") === tags.text("alt");
    if (!isShared) {
      findings.push(DocsSiteCheck.notShared(link));
      return;
    }
    images.add(new URL(image).pathname);
  }

  private async checkShareImageAsync(image: string, findings: string[]): Promise<void> {
    let png: Buffer;
    try {
      png = await readFile(path.join(this.root, DocsSiteCheck.SITE_FOLDER, decodeURIComponent(image)));
    }
    catch {
      findings.push(DocsSiteCheck.shareImageMissing(image));
      return;
    }
    const isSized = png.length >= DocsSiteCheck.PNG_HEADER_LENGTH
      && png.subarray(DocsSiteCheck.PNG_NAME_START, DocsSiteCheck.PNG_NAME_END).toString(DocsSiteCheck.LATIN1) === DocsSiteCheck.PNG_NAME
      && png.readUInt32BE(DocsSiteCheck.PNG_WIDTH_OFFSET) === DocsSiteCheck.SHARE_WIDTH && png.readUInt32BE(DocsSiteCheck.PNG_HEIGHT_OFFSET) === DocsSiteCheck.SHARE_HEIGHT;
    if (!isSized)
      findings.push(DocsSiteCheck.shareImageWrong(image));
  }

  private static namesOf(value: unknown, link: string): readonly string[] {
    const parsed: unknown = JSON.parse(String(value));
    if (!Array.isArray(parsed))
      throw new Error(`${link} gave ${String(value)}, not a list of names.`);
    const items: readonly unknown[] = parsed;
    return items.filter(t => Object.isString(t));
  }

  private static isTimeout(error: unknown): boolean {
    return error instanceof Error && error.name === DocsSiteCheck.TIMEOUT_ERROR;
  }

  private static collectErrors(page: ISitePage, errors: string[]): void {
    page.on("console", message => {
      if (message.type() === DocsSiteCheck.ERROR_TYPE)
        errors.push(message.text());
    });
    page.on("pageerror", error => errors.push(error.message));
  }

  private static noIcons(): string {
    return `${DocsSiteCheck.HOME} links no favicon.`;
  }

  private static noSiteStyles(): string {
    return `${DocsSiteCheck.HOME} has none of the kit's site styles, such as --nol-site-shell-gutter from its styles/site.css, so the build took a kit older than the docs site's pin.`;
  }

  private static iconNotServed(link: string, status: number, type: string): string {
    return `The favicon ${link} is served with status ${status} and type "${type}", not as an image.`;
  }

  private static notServed(link: string): string {
    return `${link} isn't served from the built site.`;
  }

  private static unsettled(link: string): string {
    return `${link} still shows no h1 or no page text after ${DocsSiteCheck.LOAD_TIMEOUT / 1000} seconds.`;
  }

  private static wrongTitle(link: string, title: string, titles: readonly string[]): string {
    return `${link} should have one h1, "${title}", as its menu link names it, and has ${titles.length === 0 ? "none" : titles.map(t => `"${t}"`).join(", ")}.`;
  }

  private static linksAsText(link: string, sources: readonly string[]): string {
    return `${link} shows ${sources.length} ${sources.length === 1 ? "link" : "links"} as text, not as a link: ${sources.map(t => `"${t}"`).join(", ")}.`;
  }

  private static wordsBroken(link: string, width: number, words: readonly string[]): string {
    return `${link} at ${width}px wide breaks words across lines in its tables: ${words.map(t => `"${t}"`).join(", ")}.`;
  }

  private static namesWrapped(link: string, width: number, names: readonly string[]): string {
    return `${link} at ${width}px wide wraps names, key names or types that stay on one line: ${names.map(t => `"${t}"`).join(", ")}.`;
  }

  private static notDescribed(link: string): string {
    return `${link} should be served, without scripts, with og:title and twitter:title equal to its title, og:description and twitter:description equal to its description, `
      + `og:url ${new URL(link, DocsSiteCheck.SITE_LINK).href}, og:type "${DocsSiteCheck.SHARE_TYPE}" and twitter:site "${DocsSiteCheck.SHARE_SITE}", so a link to it names the page.`;
  }

  private static notShared(link: string): string {
    return `${link} should have twitter:card "${DocsSiteCheck.LARGE_CARD}", the same og:image and twitter:image on ${DocsSiteCheck.SITE_LINK}, og:image:width ${DocsSiteCheck.SHARE_WIDTH}, `
      + `og:image:height ${DocsSiteCheck.SHARE_HEIGHT}, and the same og:image:alt and twitter:image:alt, so a link to it shows its share image.`;
  }

  private static shareImageMissing(image: string): string {
    return `The share image ${image} isn't in ${DocsSiteCheck.SITE_FOLDER}.`;
  }

  private static shareImageWrong(image: string): string {
    return `The share image ${image} should be a ${DocsSiteCheck.SHARE_WIDTH} × ${DocsSiteCheck.SHARE_HEIGHT} PNG.`;
  }

  private static logged(link: string, error: string): string {
    return `${link} logged an error: ${error}`;
  }
}
