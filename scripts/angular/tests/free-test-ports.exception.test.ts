/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Exception, ExceptionOptions } from "@noldova/context.exceptions";

import { FreeTestPortsException } from "../free-test-ports.exception.ts";

describe("FreeTestPortsException", () => {
  it("is an Exception that carries its name, its message and the failure that caused it", () => {
    const cause = new Error("cause");

    const exception = new FreeTestPortsException("failed", new ExceptionOptions(cause));

    assert.equal(exception instanceof Exception, true);
    assert.deepEqual([exception.name, exception.message, exception.cause], ["FreeTestPortsException", "failed", cause]);
  });
});
