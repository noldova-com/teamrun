/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IOpenedFile } from "@noldova/teamrun.core";
import type { AttachmentInput, MessageAttachment } from "@noldova/teamrun.protocol";

export interface IOpenedAttachmentPreparer {
  prepareOpenedAttachmentAsync(input: AttachmentInput, source: IOpenedFile): Promise<MessageAttachment>;
}
