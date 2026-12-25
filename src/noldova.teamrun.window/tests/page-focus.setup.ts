/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

beforeEach(async () => {
  window.focus();
  await userEvent.keyboard("{Shift}");
});
