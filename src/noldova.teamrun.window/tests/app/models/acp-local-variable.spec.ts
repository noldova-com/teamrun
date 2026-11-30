/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AcpLocalVariable } from "../../../src/app/models/acp-local-variable";

describe("AcpLocalVariable", () => {
  it("keeps a variable's name and value", () => {
    const variable = new AcpLocalVariable("LOG_LEVEL", "debug");

    expect([variable.name, variable.value]).toEqual(["LOG_LEVEL", "debug"]);
  });
});
