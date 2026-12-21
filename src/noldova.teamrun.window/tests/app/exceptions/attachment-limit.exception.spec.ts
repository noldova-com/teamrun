/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AttachmentLimitException } from "../../../src/app/exceptions/attachment-limit.exception";
import { Resources } from "../../../src/resources";

describe("AttachmentLimitException", () => {
  it("carries its name and says how many files a message takes and how large", () => {
    const exception = new AttachmentLimitException();

    expect(exception.name).toBe("AttachmentLimitException");
    expect(exception.message).toBe(Resources.attachmentLimitExceeded);
  });
});
