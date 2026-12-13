/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, resolve, sep } from "node:path";

import { ToolFailureCode } from "@noldova/desktop.runtime";
import "@noldova/context.core";

import { PageException } from "../../exceptions/pages/page.exception.js";
import type { PageFolders } from "../../models/pages/page-folders.js";
import { PagesResources } from "./pages-resources.js";

export class PageImages {
  private readonly directory: string;
  private readonly folders: readonly string[];
  private readonly embedded: Map<string, string> = new Map();
  private readonly refusals: Set<string> = new Set();

  private constructor(file: string, folders: readonly string[]) {
    this.directory = dirname(file);
    this.folders = folders;
  }

  public static embed(html: string, file: string, folders: PageFolders): string {
    const images = new PageImages(file, folders.all.filter(t => existsSync(t)).map(t => realpathSync.native(t)));
    const embedded = html
      .replace(PagesResources.imageSourcePattern, (match: string, start: string, value: string) => images.withImage(match, start, value))
      .replace(PagesResources.styleElementPattern, (_: string, open: string, css: string, close: string) => `${open}${images.withUrls(css)}${close}`)
      .replace(PagesResources.styleAttributePattern, (_: string, start: string, value: string) => `${start}${images.withUrls(value)}`);
    if (images.refusals.size > 0)
      throw new PageException(ToolFailureCode.Refused, PagesResources.formatImagesRefused([...images.refusals]));
    return embedded;
  }

  private withImage(match: string, start: string, value: string): string {
    const data = this.dataOf(PageImages.unquoted(value));
    return Object.isNull(data) ? match : `${start}"${data}"`;
  }

  private withUrls(css: string): string {
    return css.replace(PagesResources.cssUrlPattern, (match: string, value: string) => {
      const data = this.dataOf(PageImages.unquoted(value));
      return Object.isNull(data) ? match : PagesResources.formatCssUrl(data);
    });
  }

  private dataOf(source: string): string | null {
    if (source.length === 0 || PagesResources.externalSource.test(source))
      return null;
    const known = this.embedded.get(source);
    if (!Object.isUndefined(known))
      return known;
    const path = resolve(this.directory, PageImages.pathOf(source));
    const stat = statSync(path, { throwIfNoEntry: false });
    if (Object.isUndefined(stat) || !stat.isFile())
      return this.refuse(PagesResources.formatImageMissing(source));
    const real = realpathSync.native(path);
    if (!this.folders.some(t => real.startsWith(`${t}${sep}`)))
      return this.refuse(PagesResources.formatImageOutside(source));
    const type = PagesResources.imageTypes.get(extname(real).toLowerCase());
    if (Object.isUndefined(type))
      return this.refuse(PagesResources.formatImageNotImage(source));
    if (stat.size > PagesResources.maximumBytes)
      throw new PageException(ToolFailureCode.TooLarge, PagesResources.tooLarge);
    const data = PagesResources.formatImageData(type, readFileSync(real));
    this.embedded.set(source, data);
    return data;
  }

  private refuse(reason: string): null {
    this.refusals.add(reason);
    return null;
  }

  private static unquoted(value: string): string {
    return value.startsWith("\"") || value.startsWith("'") ? value.slice(1, -1) : value;
  }

  private static pathOf(source: string): string {
    const end = source.search(PagesResources.sourceSuffix);
    const path = (end < 0 ? source : source.slice(0, end)).replaceAll(PagesResources.ampersandEntity, PagesResources.ampersand);
    try {
      return decodeURIComponent(path);
    }
    catch {
      return path;
    }
  }
}
