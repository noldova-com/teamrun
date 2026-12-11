/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CreatedPullRequest {
  public readonly chatId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly number: number;
  public readonly branch: string;
  public readonly url: string;
  public readonly createdAt: string;

  public constructor(chatId: string, host: string, path: string, number: number, branch: string, url: string, createdAt: string) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    if (!Number.isSafeInteger(number) || number < 1)
      throw new ArgumentOutOfRangeException(Resources.numberField, number);
    ArgumentException.throwIfNullOrWhitespace(branch, Resources.branchField);
    ArgumentException.throwIfNullOrWhitespace(url, Resources.urlField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);

    this.chatId = chatId;
    this.host = host;
    this.path = path;
    this.number = number;
    this.branch = branch;
    this.url = url;
    this.createdAt = createdAt;
  }

  public static fromJson(value: unknown, path?: string): CreatedPullRequest {
    return CreatedPullRequest.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): CreatedPullRequest {
    return new CreatedPullRequest(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.hostField),
      reader.readNonBlankString(Resources.pathField), reader.readInteger(Resources.numberField), reader.readNonBlankString(Resources.branchField),
      reader.readNonBlankString(Resources.urlField), reader.readNonBlankString(Resources.createdAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.numberField]: this.number,
      [Resources.branchField]: this.branch,
      [Resources.urlField]: this.url,
      [Resources.createdAtField]: this.createdAt
    };
  }
}
