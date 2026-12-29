/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LeftoverActions } from "./fixtures/leftover-actions.fixture";

const actions = new LeftoverActions(window.__vitest_browser_runner__.commands);

beforeEach(({ signal }) => {
  actions.start();
  return () => actions.endAsync(signal.aborted);
});

afterAll(() => actions.release());
