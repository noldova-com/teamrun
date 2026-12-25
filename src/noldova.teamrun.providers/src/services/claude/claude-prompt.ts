/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { UUID } from "node:crypto";

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { ContentBlockParam } from "@anthropic-ai/sdk/resources";
import type { TurnRequest } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { AttachmentFile } from "../attachment-file.js";

export class ClaudePrompt {
  public static create(request: TurnRequest, text: string, uuid: UUID): SDKUserMessage {
    return ClaudePrompt.of(text, request.attachments, uuid);
  }

  public static of(text: string, attachments: readonly MessageAttachment[], uuid: UUID): SDKUserMessage {
    const images: ContentBlockParam[] = [];
    for (const attachment of attachments) {
      const mediaType = attachment.mediaType;
      if (mediaType === Resources.pngMediaType || mediaType === Resources.jpegMediaType || mediaType === Resources.gifMediaType || mediaType === Resources.webpMediaType)
        images.push({ type: Resources.imageInputType, source: {
          type: Resources.base64SourceType, media_type: mediaType, data: AttachmentFile.read(attachment).toString(Resources.base64SourceType)
        } });
    }
    const content: string | ContentBlockParam[] = images.length === 0 ? text : [{ type: Resources.textInputType, text }, ...images];
    return { type: Resources.userMessageType, message: { role: Resources.userMessageType, content }, parent_tool_use_id: null, uuid };
  }
}
