/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ContentPathSegment } from "../models/content-path-segment.js";
import { Resources } from "../resources.js";

export class ContentPathReader {
  public static read(path: string): readonly (string | number)[] | null {
    if (!path.startsWith(Resources.contentPathRoot))
      return null;
    const segments: (string | number)[] = [];
    let start = Resources.contentPathRoot.length;
    while (start < path.length) {
      const segment = ContentPathReader.keyAt(path, start) ?? ContentPathReader.indexAt(path, start);
      if (Object.isNull(segment))
        return null;
      segments.push(segment.value);
      start = segment.end;
    }
    return segments.length === 0 ? null : segments;
  }

  private static keyAt(path: string, start: number): ContentPathSegment | null {
    if (!path.startsWith(Resources.contentPathKeyOpening, start))
      return null;
    const from = start + Resources.contentPathKeyOpening.length;
    const special = new RegExp(Resources.contentPathSpecialPattern.source, Resources.contentPathSpecialPattern.flags);
    special.lastIndex = from;
    for (let found = special.exec(path); !Object.isNull(found); found = special.exec(path)) {
      if (found[0] === Resources.contentPathQuote)
        return new ContentPathSegment(path.slice(from, found.index).replace(Resources.contentPathEscapedPattern, "$1"), special.lastIndex);
      if (!path.startsWith(Resources.contentPathQuote, special.lastIndex) && !path.startsWith(Resources.contentPathEscape, special.lastIndex))
        return null;
      special.lastIndex++;
    }
    return null;
  }

  private static indexAt(path: string, start: number): ContentPathSegment | null {
    if (!path.startsWith(Resources.contentPathIndexOpening, start))
      return null;
    const from = start + Resources.contentPathIndexOpening.length;
    const end = path.indexOf(Resources.contentPathIndexClosing, from);
    return end <= from || Resources.notDigitPattern.test(path.slice(from, end)) ? null
      : new ContentPathSegment(Number(path.slice(from, end)), end + Resources.contentPathIndexClosing.length);
  }
}
