/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModelListSource } from "@noldova/teamrun.protocol";

@TestClass
export class ModelListSourceTests {
  @TestMethod
  public roundTripsThroughJsonWithAndWithoutAFolder(): void {
    const sources = [new ModelListSource("a1", null), new ModelListSource("a1", "/work")];

    const read = sources.map(t => ModelListSource.fromJson(t.toJson()));

    Assert.areEqual(JSON.stringify(sources), JSON.stringify(read));
    Assert.areEqual(JSON.stringify([{ providerId: "a1", workingDirectory: null }, { providerId: "a1", workingDirectory: "/work" }]),
      JSON.stringify(sources.map(t => t.toJson())));
  }

  @TestMethod
  public hasOneKeyForEachProviderAndFolder(): void {
    const keys = [new ModelListSource("a1", null), new ModelListSource("a1", "/work"), new ModelListSource("a2", null)].map(t => t.key);

    Assert.areEqual(3, new Set(keys).size);
    Assert.areEqual(keys[1], new ModelListSource("a1", "/work").key);
  }

  @TestMethod
  public rejectsABlankProviderAndNamesAnInvalidField(): void {
    const exception = Assert.throws(() => ModelListSource.fromJson({ providerId: "a1", workingDirectory: 1 }), JsonException);

    Assert.areEqual("$.workingDirectory", exception.path);
    Assert.throws(() => new ModelListSource(" ", null), ArgumentException);
  }
}
