/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatIdParams, FilesNotPutBack, NotPutBackDoneParams, NotPutBackNotice } from "@noldova/teamrun.protocol";

export interface INotPutBackService {
  listAsync(params: ChatIdParams): Promise<readonly NotPutBackNotice[]>;
  keepAsync(identity: string, folders: readonly FilesNotPutBack[]): Promise<void>;
  endAsync(params: NotPutBackDoneParams): Promise<void>;
}
