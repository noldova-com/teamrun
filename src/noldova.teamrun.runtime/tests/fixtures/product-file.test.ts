/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProductFileException, ProductInfo } from "@noldova/desktop.runtime";

import { ProductFile } from "./product-file.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

@TestClass
export class ProductFileTests {
  private static readonly NAME: string = "product.json";

  @TestMethod
  public writesTheFileOnceAndRemovesOnlyTheFileItWrote(): void {
    using directory = new TemporaryDirectory();
    const file = directory.resolve("build", ProductFileTests.NAME);

    const first = new ProductFile(file);
    new ProductFile(file)[Symbol.dispose]();

    Assert.areEqual(first.slug, ProductInfo.read(file).slug);
    Assert.areEqual(ProductFileTests.NAME, readdirSync(directory.resolve("build")).join());

    first[Symbol.dispose]();

    Assert.isFalse(existsSync(file));
  }

  @TestMethod
  public failsWithTheReadErrorWhenTheNameIsTakenByAnEntryThatIsGoneOnEveryRead(): void {
    using directory = new TemporaryDirectory();
    const file = directory.resolve(ProductFileTests.NAME);
    symlinkSync(directory.resolve("missing"), file, "junction");

    Assert.throws(() => new ProductFile(file), ProductFileException);

    Assert.areEqual(ProductFileTests.NAME, readdirSync(directory.path).join());
  }

  @TestMethod
  public failsWithTheReadErrorAndKeepsAProductFileThatAnotherRunLeftUnfinished(): void {
    using directory = new TemporaryDirectory();
    const file = directory.resolve(ProductFileTests.NAME);
    writeFileSync(file, "{\"name\": \"Fixture");

    Assert.throws(() => new ProductFile(file), ProductFileException);

    Assert.areEqual("{\"name\": \"Fixture", readFileSync(file, "utf8"));
    Assert.areEqual(ProductFileTests.NAME, readdirSync(directory.path).join());
  }
}
