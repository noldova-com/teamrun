/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { parentPort, workerData } from "node:worker_threads";

import { StoredValues } from "./stored-values.js";

const { json, threshold } = workerData;

parentPort?.postMessage(new StoredValues(threshold).prepare(json));
