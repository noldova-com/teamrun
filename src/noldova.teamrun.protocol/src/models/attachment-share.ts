/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class AttachmentShare {
  public readonly grant: string;
  public readonly shownWidth: number | null;
  public readonly shownHeight: number | null;

  public constructor(grant: string, shownWidth: number | null = null, shownHeight: number | null = null) {
    ArgumentException.throwIfNullOrWhitespace(grant, Resources.grantField);
    if (Object.isNull(shownWidth) !== Object.isNull(shownHeight))
      throw new ArgumentException(Resources.attachmentImageSizeInvalid, Resources.shownWidthField);
    for (const length of [shownWidth, shownHeight]) {
      if (!Object.isNull(length) && !(length > 0 && Number.isFinite(length)))
        throw new ArgumentOutOfRangeException(Resources.shownWidthField, length);
    }

    this.grant = grant;
    this.shownWidth = shownWidth;
    this.shownHeight = shownHeight;
  }

  public static fromJson(value: unknown, path?: string): AttachmentShare {
    const reader = JsonReader.fromValue(value, path);
    const lengthOf = (field: string): number | null => reader.hasField(field) ? reader.readNumber(field) : null;
    return new AttachmentShare(reader.readNonBlankString(Resources.grantField), lengthOf(Resources.shownWidthField), lengthOf(Resources.shownHeightField));
  }

  public toJson(): JsonObject {
    return { [Resources.grantField]: this.grant,
      ...Object.isNull(this.shownWidth) ? {} : { [Resources.shownWidthField]: this.shownWidth, [Resources.shownHeightField]: this.shownHeight } };
  }
}
