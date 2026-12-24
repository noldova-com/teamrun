/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "./i-turn-listener.js";

export type ITaskListener = Pick<ITurnListener, "onTaskStartedAsync" | "onTaskOutput" | "onTaskEndedAsync">;
