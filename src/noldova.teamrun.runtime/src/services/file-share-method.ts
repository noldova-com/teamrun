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
import { ImageSizeReader } from "@noldova/teamrun.core";
import { AttachmentShare, type ImageHeader, MessageAttachment, Resources } from "@noldova/teamrun.protocol";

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
    const grant = await this.context.files.shareAsync(file.path, request, { mediaType: file.mediaType, lifetime: Resources.fileShareLifetime });
    const header = file.isImage ? FileShareMethod.headerOf(file.path) : null;
    return (Object.isNull(header) ? new AttachmentShare(grant) : new AttachmentShare(grant, header.shownWidth, header.shownHeight)).toJson();
  }

  private static headerOf(path: string): ImageHeader | null {
    try {
      return ImageSizeReader.readFile(path);
    }
    catch {
      return null;
    }
  }
}
