/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SilentAgent } from "./silent-agent.fixture.js";

new SilentAgent(String(process.argv[2])).run();
