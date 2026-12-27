/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { promisify } from "node:util";
import { constants, zstdCompress, zstdDecompressSync } from "node:zlib";

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";

import { PagesResources } from "./pages-resources.js";

export class PagePacking {
  private static readonly compressAsync: typeof zstdCompress.__promisify__ = promisify(zstdCompress);

  public static async packAsync(html: string, base: string | null): Promise<string> {
    const text = Buffer.from(html, PagesResources.textEncoding);
    const params = { [constants.ZSTD_c_compressionLevel]: PagesResources.packLevel, [constants.ZSTD_c_windowLog]: PagesResources.packWindow };
    const packed = await PagePacking.compressAsync(text, Object.isNull(base) ? { params }
      : { params, dictionary: Buffer.from(base, PagesResources.textEncoding) });
    return packed.toString(PagesResources.packedEncoding);
  }

  public static htmlOf(record: DataRecord): string {
    return PagePacking.unpack(record.readString(PagesResources.packedColumn), record.readString(PagesResources.htmlColumn), PagePacking.baseOf(record));
  }

  public static wholeOf(record: DataRecord): string {
    return PagePacking.unpack(record.readString(PagesResources.packedColumn), record.readString(PagesResources.htmlColumn), null);
  }

  public static baseOf(record: DataRecord): string | null {
    const html = record.readNullableString(PagesResources.baseHtmlColumn);
    return Object.isNull(html) ? null : PagePacking.unpack(record.readString(PagesResources.basePackedColumn), html, null);
  }

  private static unpack(packed: string, html: string, base: string | null): string {
    if (packed.length === 0)
      return html;
    const data = Buffer.from(packed, PagesResources.packedEncoding);
    return zstdDecompressSync(data, Object.isNull(base) ? {} : { dictionary: Buffer.from(base, PagesResources.textEncoding) }).toString(PagesResources.textEncoding);
  }
}
