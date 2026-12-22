/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { ProductInfo } from "@noldova/desktop.runtime";

export class ProductFile implements Disposable {
  private static readonly VERSION: string = "9.8.7";
  private static readonly SLUG: string = "fixture-app";
  private static readonly ATTEMPTS: number = 10;
  private static readonly PRODUCT: Readonly<Record<string, unknown>> = {
    name: "Fixture App",
    slug: ProductFile.SLUG,
    applicationId: "org.fixtures.app",
    developmentApplicationId: "org.fixtures.app.development",
    dataFolder: ".fixtures/app",
    deviceFolders: { windows: "Fixtures/App", macos: "Fixtures/App", linux: "fixtures/app" },
    dataDirectoryVariable: "FIXTURE_APP_DATA_DIR",
    icons: "assets/fixture-icons",
    windowsPublisher: "CN=Fixtures, O=Fixtures, C=US",
    updateFeed: null,
    version: ProductFile.VERSION,
    build: "fixture-build"
  };

  public readonly version: string = ProductFile.VERSION;
  public readonly slug: string = ProductFile.SLUG;
  private readonly file: string;
  private readonly created: boolean;

  public constructor(file: string = ProductInfo.file) {
    this.file = file;
    mkdirSync(dirname(file), { recursive: true });
    let created = false;
    for (let attempt = 1; ; attempt++) {
      const failure = ProductFile.readFailure(file);
      if (Object.isNull(failure))
        break;
      if (attempt === ProductFile.ATTEMPTS)
        throw failure;
      created = ProductFile.create(file) || created;
    }
    this.created = created;
  }

  public [Symbol.dispose](): void {
    if (this.created)
      rmSync(this.file, { force: true });
  }

  private static create(file: string): boolean {
    const written = join(dirname(file), `product-${randomUUID()}.json`);
    writeFileSync(written, JSON.stringify(ProductFile.PRODUCT), { flag: "wx" });
    try {
      linkSync(written, file);
      return true;
    }
    catch (error) {
      if (ProductFile.isTaken(error))
        return false;
      throw error;
    }
    finally {
      rmSync(written, { force: true });
    }
  }

  private static readFailure(file: string): unknown {
    try {
      ProductFile.read(file);
      return null;
    }
    catch (error) {
      return error;
    }
  }

  private static read(file: string): ProductInfo {
    return file === ProductInfo.file ? ProductInfo.current : ProductInfo.read(file);
  }

  private static isTaken(error: unknown): boolean {
    return error instanceof Error && "code" in error && error.code === "EEXIST";
  }
}
