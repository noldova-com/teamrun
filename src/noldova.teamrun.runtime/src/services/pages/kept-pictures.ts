/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import { ToolFailureCode } from "@noldova/desktop.runtime";
import "@noldova/context.core";

import { PageException } from "../../exceptions/pages/page.exception.js";
import { PictureSize } from "../../models/pages/picture-size.js";
import { PageMarkup } from "./page-markup.js";
import { PagesResources } from "./pages-resources.js";

export class KeptPictures {
  public readonly text: string;
  private readonly data: Map<string, string> = new Map();
  private readonly sizes: Map<string, PictureSize> = new Map();

  public constructor(html: string) {
    this.text = html.replace(PagesResources.keptPicture, (data: string, name: string, content: string) => this.keep(data, name, content));
  }

  public static requireSize(html: string): void {
    if (Buffer.byteLength(html, "utf8") <= PagesResources.maximumBytes)
      return;
    const sizes = [...new KeptPictures(html).sizes.values()];
    throw new PageException(ToolFailureCode.TooLarge, sizes.length === 0 ? PagesResources.tooLarge : PagesResources.formatPicturesTooLarge(sizes));
  }

  public static requireWhole(html: string): void {
    PageMarkup.checkAddresses(html, t => KeptPictures.requireWholeAddress(t));
  }

  public expand(html: string): string {
    const used = new Set<PictureSize>();
    let bytes = 0;
    return html.replace(PagesResources.pictureMark, mark => {
      const data = this.data.get(mark);
      const size = this.sizes.get(mark);
      if (Object.isUndefined(data) || Object.isUndefined(size))
        throw new PageException(ToolFailureCode.Refused, PagesResources.formatPictureUnknown(mark));
      used.add(size);
      bytes += data.length;
      if (bytes > PagesResources.maximumBytes)
        throw new PageException(ToolFailureCode.TooLarge, PagesResources.formatPicturesTooLarge([...used]));
      return data;
    });
  }

  private static requireWholeAddress(source: string): null {
    const address = PagesResources.pictureAddress.exec(source.replace(PagesResources.addressBreaks, String.empty).trim());
    if (!Object.isNull(address) && !PagesResources.wholePictureAddress.test(address[0]))
      throw new PageException(ToolFailureCode.Refused, PagesResources.formatPictureUnknown(address[0]));
    return null;
  }

  private keep(data: string, name: string, content: string): string {
    const size = new PictureSize(name, Buffer.byteLength(content, "base64"));
    const hash = createHash(PagesResources.keyAlgorithm).update(data).digest("hex").slice(0, PagesResources.pictureHashLength);
    const mark = PagesResources.formatPictureMark(hash, size);
    this.data.set(mark, data);
    this.sizes.set(mark, size);
    return mark;
  }
}
