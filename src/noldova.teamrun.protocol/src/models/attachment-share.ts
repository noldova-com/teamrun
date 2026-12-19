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
  public readonly shownLength: number | null;

  public constructor(grant: string, shownLength: number | null = null) {
    ArgumentException.throwIfNullOrWhitespace(grant, Resources.grantField);
    if (!Object.isNull(shownLength) && !(shownLength > 0 && Number.isFinite(shownLength)))
      throw new ArgumentOutOfRangeException(Resources.shownLengthField, shownLength);

    this.grant = grant;
    this.shownLength = shownLength;
  }

  public static fromJson(value: unknown, path?: string): AttachmentShare {
    const reader = JsonReader.fromValue(value, path);
    return new AttachmentShare(reader.readNonBlankString(Resources.grantField),
      reader.hasField(Resources.shownLengthField) ? reader.readNumber(Resources.shownLengthField) : null);
  }

  public toJson(): JsonObject {
    return { [Resources.grantField]: this.grant, ...Object.isNull(this.shownLength) ? {} : { [Resources.shownLengthField]: this.shownLength } };
  }
}
