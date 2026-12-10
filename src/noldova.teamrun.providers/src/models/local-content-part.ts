/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { LocalResources } from "../services/local/local-resources.js";

export class LocalContentPart {
  public readonly text: string | null;
  public readonly imageUrl: string | null;

  private constructor(text: string | null, imageUrl: string | null) {
    this.text = text;
    this.imageUrl = imageUrl;
  }

  public static ofText(text: string): LocalContentPart {
    return new LocalContentPart(text, null);
  }

  public static ofImage(mediaType: string, data: string): LocalContentPart {
    return new LocalContentPart(null, LocalResources.formatImageUrl(mediaType, data));
  }

  public static fromJson(reader: JsonReader): LocalContentPart {
    return reader.readString(LocalResources.typeField) === LocalResources.textType ? new LocalContentPart(reader.readString(LocalResources.textField), null)
      : new LocalContentPart(null, reader.readObject(LocalResources.imageUrlField).readString(LocalResources.urlField));
  }

  public toJson(): JsonObject {
    return Object.isNull(this.text)
      ? { [LocalResources.typeField]: LocalResources.imageUrlType, [LocalResources.imageUrlField]: { [LocalResources.urlField]: this.imageUrl } }
      : { [LocalResources.typeField]: LocalResources.textType, [LocalResources.textField]: this.text };
  }
}
