/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { LocalMcpParameters } from "../../../src/services/local/local-mcp-parameters.js";
import { LocalSavedValues } from "../../../src/services/local/local-saved-values.js";

@TestClass
export class LocalMcpParametersTests {
  private static readonly ALIAS: string = "_saved_value_of_KEY__2";

  @TestMethod
  public keepsTheSchemasOwnWordsAndHidesSavedValuesInTheRest(): void {
    const alias = LocalMcpParametersTests.ALIAS;
    const parameters = LocalMcpParametersTests.create();

    Assert.areEqual(JSON.stringify({
      type: "object",
      title: "Takes a [saved value of KEY]",
      properties: {
        [alias]: { type: ["string", "null"], default: "my [saved value of KEY]", minLength: 8080 },
        _saved_value_of_KEY_: { type: "integer", default: "[saved value of PORT]", maximum: "[saved value of PORT]", examples: [1, true] },
        who: { $ref: `#/$defs/${alias}` },
        kind: { type: "[saved value of KEY]", pattern: "^a$", format: 1, $ref: "#/$defs/a~1b" },
        list: { type: "array", items: { anyOf: [{ properties: { [alias]: { type: "string" } } }] } },
        odd: { $ref: 1, required: true, properties: "[saved value of KEY]" },
        far: { $ref: "https://example.invalid/[saved value of KEY]" }
      },
      required: [alias, 1],
      dependentRequired: { [alias]: ["who", alias] },
      additionalProperties: false,
      "x-_saved_value_of_KEY_": { [alias]: "[saved value of KIND]" },
      $defs: { [alias]: { enum: ["[saved value of KEY]", "b"] }, "a/b": {} }
    }), JSON.stringify(parameters.schema));
  }

  @TestMethod
  public givesArgumentsTheServersOwnNamesAndLeavesTheirValues(): void {
    const alias = LocalMcpParametersTests.ALIAS;
    const parameters = LocalMcpParametersTests.create();

    const input = parameters.nativeInputOf({ [alias]: "[saved value of KEY]", _saved_value_of_KEY_: 2, list: [{ [alias]: "Ada" }], other: null });

    Assert.areEqual(JSON.stringify({ name: "[saved value of KEY]", _saved_value_of_KEY_: 2, list: [{ name: "Ada" }], other: null }), JSON.stringify(input));
  }

  private static create(): LocalMcpParameters {
    return new LocalMcpParameters({
      type: "object",
      title: "Takes a name",
      properties: {
        name: { type: ["string", "null"], default: "my name", minLength: 8080 },
        _saved_value_of_KEY_: { type: "integer", default: 8080, maximum: "8080", examples: [1, true] },
        who: { $ref: "#/$defs/name", pattern: "^name$" },
        kind: { type: "name", pattern: "^a$", format: 1, $ref: "#/$defs/a~1b" },
        list: { type: "array", items: { anyOf: [{ properties: { name: { type: "string" } } }] } },
        odd: { $ref: 1, required: true, properties: "name" },
        far: { $ref: "https://example.invalid/name" }
      },
      required: ["name", 1],
      dependentRequired: { name: ["who", "name"] },
      additionalProperties: false,
      "x-name": { name: "string" },
      $defs: { name: { enum: ["name", "b"] }, "a/b": {} }
    }, new LocalSavedValues(new Map([["KEY", "name"], ["KIND", "string"], ["PORT", "8080"], ["WORD", "items"]])));
  }
}
