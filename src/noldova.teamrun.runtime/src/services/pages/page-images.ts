/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";

import { ToolFailureCode } from "@noldova/desktop.runtime";
import "@noldova/context.core";

import { PageException } from "../../exceptions/pages/page.exception.js";
import type { PageFolders } from "../../models/pages/page-folders.js";
import { FolderFiles } from "./folder-files.js";
import { PagesResources } from "./pages-resources.js";

export class PageImages {
  private readonly directory: string;
  private readonly files: FolderFiles;
  private readonly embedded: Map<string, string> = new Map();
  private readonly refusals: Set<string> = new Set();

  private bytes: number;

  private constructor(file: string, folders: PageFolders, bytes: number) {
    this.directory = dirname(file);
    this.files = new FolderFiles(folders.all);
    this.bytes = bytes;
  }

  public static embed(html: string, file: string, folders: PageFolders): string {
    const images = new PageImages(file, folders, Buffer.byteLength(html, "utf8"));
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
    const end = source.search(PagesResources.sourceSuffix);
    const path = end < 0 ? source : source.slice(0, end);
    const image = this.embedded.get(path) ?? this.read(source, path);
    if (Object.isNull(image))
      return null;
    const data = `${image}${PageImages.fragmentOf(source)}`;
    this.grow(data.length - Buffer.byteLength(source, "utf8"));
    return data;
  }

  private read(source: string, path: string): string | null {
    const located = this.files.locate(resolve(this.directory, PageImages.decoded(path)));
    if (located.isOutside)
      return this.refuse(PagesResources.formatImageOutside(source));
    if (Object.isNull(located.path))
      return this.refuse(PagesResources.formatImageMissing(source));
    const type = PagesResources.imageTypes.get(extname(located.path).toLowerCase());
    if (Object.isUndefined(type))
      return this.refuse(PagesResources.formatImageNotImage(source));
    PageImages.requireSize(this.bytes + located.bytes);
    const image = PagesResources.formatImageData(type, readFileSync(located.path));
    this.embedded.set(path, image);
    return image;
  }

  private grow(bytes: number): void {
    this.bytes += bytes;
    PageImages.requireSize(this.bytes);
  }

  private refuse(reason: string): null {
    this.refusals.add(reason);
    return null;
  }

  private static unquoted(value: string): string {
    return value.startsWith("\"") || value.startsWith("'") ? value.slice(1, -1) : value;
  }

  private static requireSize(bytes: number): void {
    if (bytes > PagesResources.maximumBytes)
      throw new PageException(ToolFailureCode.TooLarge, PagesResources.tooLarge);
  }

  private static fragmentOf(source: string): string {
    const start = source.indexOf(PagesResources.fragmentMark);
    return start < 0 ? String.empty
      : source.slice(start).replace(PagesResources.unsafeFragmentCharacters, t => `%${t.charCodeAt(0).toString(16).padStart(2, "0")}`);
  }

  private static decoded(path: string): string {
    const text = path.replaceAll(PagesResources.ampersandEntity, PagesResources.ampersand);
    try {
      return decodeURIComponent(text);
    }
    catch {
      return text;
    }
  }
}
