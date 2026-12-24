/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackupStillKeptException } from "../../../src/app/exceptions/backup-still-kept.exception";
import { WindowException } from "../../../src/app/exceptions/window.exception";

describe("BackupStillKeptException", () => {
  it("carries its name and says that not every backup was deleted", () => {
    const exception = new BackupStillKeptException();

    expect([exception instanceof WindowException, exception.name, exception.message]).toEqual([true, "BackupStillKeptException",
      "Not every backup was deleted, since one changed or couldn't be deleted. Settings shows which ones are kept now."]);
  });
});
