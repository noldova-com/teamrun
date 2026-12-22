/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";

import { LocalMcpParameters } from "../../../src/services/local/local-mcp-parameters.js";
import { LocalSavedValues } from "../../../src/services/local/local-saved-values.js";

@TestClass
export class LocalMcpParametersTests {
  @TestMethod
  public hidesSavedValuesInFreeTextOnly(): void {
    const label = "[saved value of KEY]";

    Assert.areEqual(JSON.stringify({
      type: "object",
      title: `Takes a ${label}`,
      $comment: `The ${label}`,
      properties: {
        name: { type: ["string", "null"], description: `Your ${label}`, default: "Ada", minLength: 8080, pattern: "^name$" },
        list: { type: "array", items: { anyOf: [{ title: label, const: "name" }] } }
      },
      $defs: { name: { description: label } },
      "x-name": { description: label, note: "name" }
    }), LocalMcpParametersTests.shown({
      type: "object",
      title: "Takes a name",
      $comment: "The name",
      properties: {
        name: { type: ["string", "null"], description: "Your name", default: "Ada", minLength: 8080, pattern: "^name$" },
        list: { type: "array", items: { anyOf: [{ title: "name", const: "name" }] } }
      },
      $defs: { name: { description: "name" } },
      "x-name": { description: "name", note: "name" }
    }));
  }

  @TestMethod
  @TestData({ properties: { name: { $ref: "#/$defs/name" } }, required: ["name"], $defs: { name: { type: "string" } } })
  @TestData({ enum: ["name", 8080], const: { title: "name", default: "name" } })
  @TestData({ properties: { default: { type: "string" } }, required: ["default"], dependentRequired: { default: ["name"] } })
  @TestData({ default: "Ada", properties: { list: { default: ["Ada", 1, { key: null }] } } })
  @TestData({ properties: { title: { enum: ["name"] }, description: true, examples: { const: "name" } } })
  @TestData({ dependentRequired: { examples: ["name"], title: ["name"] }, dependencies: { examples: ["name"] } })
  @TestData({ properties: "name", title: 1, description: null })
  @TestData(true)
  public leavesNamesAllowedChoicesAndOrdinaryDefaultsAsTheServerSendsThem(schema: JsonValue): void {
    Assert.areEqual(JSON.stringify(schema), LocalMcpParametersTests.shown(schema));
  }

  @TestMethod
  @TestData({ examples: ["name", 8080, { key: ["my name"] }, "Ada", 1] }, { examples: ["Ada", 1] })
  @TestData({ examples: ["name"] }, { examples: [] })
  @TestData({ type: "string", examples: { first: "name" } }, { type: "string" })
  @TestData({ examples: { first: "Ada" } }, { examples: { first: "Ada" } })
  public dropsAnExampleThatHoldsASavedValue(schema: JsonValue, expected: JsonValue): void {
    Assert.areEqual(JSON.stringify(expected), LocalMcpParametersTests.shown(schema));
  }

  @TestMethod
  @TestData({ type: "string", default: "name" }, { type: "string" })
  @TestData({ default: "Bearer name" }, {})
  @TestData({ default: 8080 }, {})
  @TestData({ default: ["Ada", { key: "name" }] }, {})
  @TestData({ properties: { login: { type: "object", properties: { key: { type: "string", default: "name" } } } } },
    { properties: { login: { type: "object", properties: { key: { type: "string" } } } } })
  @TestData({ items: { default: "name" }, prefixItems: [{ default: "name" }] }, { items: {}, prefixItems: [{}] })
  @TestData({ $defs: { key: { default: "name" } }, definitions: { key: { default: "name" } } }, { $defs: { key: {} }, definitions: { key: {} } })
  @TestData({ anyOf: [{ default: "name" }, { type: "null" }], oneOf: [{ default: "name" }] }, { anyOf: [{}, { type: "null" }], oneOf: [{}] })
  public dropsADefaultThatHoldsASavedValueAtEveryDepth(schema: JsonValue, expected: JsonValue): void {
    Assert.areEqual(JSON.stringify(expected), LocalMcpParametersTests.shown(schema));
  }

  private static shown(schema: JsonValue): string {
    return JSON.stringify(new LocalMcpParameters(schema, new LocalSavedValues(new Map([["KEY", "name"], ["PORT", "8080"]]))).schema);
  }
}
