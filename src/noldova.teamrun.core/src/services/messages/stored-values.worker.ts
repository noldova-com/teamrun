/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { parentPort, workerData } from "node:worker_threads";

import { Resources } from "../../resources.js";
import { StoredValues } from "./stored-values.js";

const stored = new StoredValues(workerData);

parentPort?.on(Resources.messageEvent, (json: string) => parentPort?.postMessage(stored.prepare(json)));
