/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ChatArchive {
  public readonly at: string;
  public readonly seenAt: string;
  public readonly hasNews: boolean;

  public constructor(at: string, seenAt: string = at, hasNews: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(at, Resources.atField);
    ArgumentException.throwIfNullOrWhitespace(seenAt, Resources.seenAtField);

    this.at = at;
    this.seenAt = seenAt;
    this.hasNews = hasNews;
  }

  public static fromReader(reader: JsonReader): ChatArchive {
    return new ChatArchive(reader.readNonBlankString(Resources.atField), reader.readNonBlankString(Resources.seenAtField),
      reader.readBoolean(Resources.hasNewsField));
  }

  public withReply(endedAt: string): ChatArchive {
    return !this.hasNews && endedAt > this.seenAt ? new ChatArchive(this.at, this.seenAt, true) : this;
  }

  public seen(seenAt: string): ChatArchive {
    return new ChatArchive(this.at, seenAt);
  }

  public toJson(): JsonObject {
    return { [Resources.atField]: this.at, [Resources.seenAtField]: this.seenAt, [Resources.hasNewsField]: this.hasNews };
  }
}
