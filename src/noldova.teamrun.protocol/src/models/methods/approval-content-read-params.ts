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

import { Resources } from "../../resources.js";
import { ContentClip } from "../content-clip.js";

export class ApprovalContentReadParams {
  public readonly approvalId: string;
  public readonly paths: readonly string[];
  public readonly offset: number;

  public constructor(approvalId: string, paths: readonly string[], offset: number) {
    ArgumentException.throwIfNullOrWhitespace(approvalId, Resources.approvalIdField);
    if (paths.length === 0 || !paths.every(t => ContentClip.isPath(t)))
      throw new ArgumentException(Resources.invalidContentPath, Resources.pathsField);
    if (!Number.isInteger(offset) || offset < 0)
      throw new ArgumentOutOfRangeException(Resources.offsetField, offset);

    this.approvalId = approvalId;
    this.paths = [...paths];
    this.offset = offset;
  }

  public static fromJson(value: unknown, path?: string): ApprovalContentReadParams {
    const reader = JsonReader.fromValue(value, path);
    return new ApprovalContentReadParams(reader.readNonBlankString(Resources.approvalIdField), reader.readStringArray(Resources.pathsField),
      reader.readInteger(Resources.offsetField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.approvalIdField]: this.approvalId,
      [Resources.pathsField]: [...this.paths],
      [Resources.offsetField]: this.offset
    };
  }
}
