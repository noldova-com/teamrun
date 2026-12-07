/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { AttachmentShare, MessageAttachment, Resources } from "@noldova/teamrun.protocol";

import type { IFilesContext } from "../interfaces/i-files-context.js";

export class FileShareMethod implements IMethodHandler {
  private readonly method: IMethodHandler;
  private readonly context: IFilesContext;

  public constructor(method: IMethodHandler, context: IFilesContext) {
    this.method = method;
    this.context = context;
  }

  public async handleAsync(request: RequestContext): Promise<JsonValue> {
    const file = MessageAttachment.fromJson(await this.method.handleAsync(request));
    return new AttachmentShare(await this.context.files.shareAsync(file.path, request, { mediaType: file.mediaType, lifetime: Resources.fileShareLifetime })).toJson();
  }
}
