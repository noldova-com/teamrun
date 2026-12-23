/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { PullRequestHead } from "./pull-request-head.js";

export class TeammatePullRequest {
  public readonly teammateId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly head: PullRequestHead;
  public readonly createdAt: string;

  public constructor(teammateId: string, host: string, path: string, head: PullRequestHead, createdAt: string) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);

    this.teammateId = teammateId;
    this.host = host;
    this.path = path;
    this.head = head;
    this.createdAt = createdAt;
  }

  public get url(): string {
    return this.head.url;
  }

  public static fromJson(value: unknown, path?: string): TeammatePullRequest {
    return TeammatePullRequest.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): TeammatePullRequest {
    return new TeammatePullRequest(reader.readNonBlankString(Resources.teammateIdField), reader.readNonBlankString(Resources.hostField),
      reader.readNonBlankString(Resources.pathField), PullRequestHead.fromReader(reader), reader.readNonBlankString(Resources.createdAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      ...this.head.toJson(),
      [Resources.createdAtField]: this.createdAt
    };
  }
}
