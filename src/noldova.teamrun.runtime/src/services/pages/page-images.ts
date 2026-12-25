/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { basename, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ToolFailureCode } from "@noldova/desktop.runtime";
import "@noldova/context.core";

import { PageException } from "../../exceptions/pages/page.exception.js";
import type { IPagesHost } from "../../interfaces/pages/i-pages-host.js";
import { LocatedFile } from "../../models/pages/located-file.js";
import type { PageFile } from "../../models/pages/page-file.js";
import type { PageFolders } from "../../models/pages/page-folders.js";
import { PictureSize } from "../../models/pages/picture-size.js";
import { FolderFiles } from "./folder-files.js";
import { KeptPictures } from "./kept-pictures.js";
import { PageMarkup } from "./page-markup.js";
import { PagesResources } from "./pages-resources.js";

export class PageImages {
  private readonly directory: string;
  private readonly files: FolderFiles;
  private readonly embedded: Map<string, string> = new Map();
  private readonly sizes: PictureSize[] = [];
  private readonly refusals: Set<string> = new Set();
  private readonly refusedFiles: Set<string> = new Set();

  private bytes: number = 0;

  private constructor(file: string, folders: PageFolders, host: IPagesHost) {
    this.directory = dirname(file);
    this.files = new FolderFiles(folders.all, host);
  }

  public static embed(file: PageFile, folders: PageFolders, host: IPagesHost): string {
    const images = new PageImages(file.path, folders, host);
    const embedded = PageMarkup.embed(file.html, t => KeptPictures.refuseMark(t),
      t => images.dataOf(t.trim()), t => images.refuseMerged(t.trim()), t => images.refuseFile(t.trim()));
    if (images.refusals.size > 0 || images.refusedFiles.size > 0)
      throw new PageException(ToolFailureCode.Refused, PagesResources.formatPageRefused([...images.refusals], [...images.refusedFiles]));
    return embedded;
  }

  private dataOf(source: string): string | null {
    if (PageImages.isKeptAsWritten(source))
      return null;
    const end = source.search(PagesResources.sourceSuffix);
    const path = end < 0 ? source : source.slice(0, end);
    const image = this.embedded.get(path) ?? this.read(source, path);
    if (Object.isNull(image))
      return null;
    this.bytes += image.length;
    this.requireSize(this.bytes);
    return `${image}${PageImages.fragmentOf(source)}`;
  }

  private refuseMerged(source: string): null {
    return PageImages.isKeptAsWritten(source) ? null : this.refuse(PagesResources.formatImageMerged(source));
  }

  private refuseFile(source: string): null {
    if (!PageImages.isKeptAsWritten(source))
      this.refusedFiles.add(source);
    return null;
  }

  private read(source: string, path: string): string | null {
    const located = this.locate(path);
    if (located.isOutside)
      return this.refuse(PagesResources.formatImageOutside(source));
    if (Object.isNull(located.path))
      return this.refuse(PagesResources.formatImageMissing(source));
    const type = PagesResources.imageTypes.get(extname(located.path).toLowerCase());
    if (Object.isUndefined(type))
      return this.refuse(PagesResources.formatImageNotImage(source));
    const name = PagesResources.formatPictureName(basename(PageImages.decoded(path)));
    this.sizes.push(new PictureSize(name, located.bytes));
    this.requireSize(this.bytes + PagesResources.imageDataBytesOf(type, name, located.bytes));
    const content = this.files.read(located.path, located);
    if (Object.isNull(content))
      return this.refuse(PagesResources.formatImageChanged(source));
    const image = PagesResources.formatImageData(type, name, content);
    this.embedded.set(path, image);
    return image;
  }

  private locate(path: string): LocatedFile {
    if (!PagesResources.fileSource.test(path))
      return this.files.locate(resolve(this.directory, PageImages.decoded(path)));
    try {
      return this.files.locate(fileURLToPath(path));
    }
    catch {
      return LocatedFile.outside;
    }
  }

  private refuse(reason: string): null {
    this.refusals.add(reason);
    return null;
  }

  private requireSize(bytes: number): void {
    if (bytes > PagesResources.maximumBytes)
      throw new PageException(ToolFailureCode.TooLarge, PagesResources.formatPicturesTooLarge(this.sizes));
  }

  private static isKeptAsWritten(source: string): boolean {
    return source.length === 0 || PagesResources.externalSource.test(source);
  }

  private static fragmentOf(source: string): string {
    const start = source.indexOf(PagesResources.fragmentMark);
    return start < 0 ? String.empty : new URL(source.slice(start), PagesResources.fragmentBase).hash;
  }

  private static decoded(path: string): string {
    try {
      return decodeURIComponent(path);
    }
    catch {
      return path;
    }
  }
}
