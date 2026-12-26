/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class PullRequestTextParams {
  public readonly host: string;
  public readonly path: string;
  public readonly url: string;
  public readonly commitId: string;
  public readonly text: string;

  public constructor(host: string, path: string, url: string, commitId: string, text: string) {
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    ArgumentException.throwIfNullOrWhitespace(url, Resources.urlField);
    ArgumentException.throwIfNullOrWhitespace(commitId, Resources.commitIdField);

    this.host = host;
    this.path = path;
    this.url = url;
    this.commitId = commitId;
    this.text = text;
  }

  public static fromJson(value: unknown, path?: string): PullRequestTextParams {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestTextParams(reader.readNonBlankString(Resources.hostField), reader.readNonBlankString(Resources.pathField),
      reader.readNonBlankString(Resources.urlField), reader.readNonBlankString(Resources.commitIdField), reader.readString(Resources.textField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.urlField]: this.url,
      [Resources.commitIdField]: this.commitId,
      [Resources.textField]: this.text
    };
  }
}
