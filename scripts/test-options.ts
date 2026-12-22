/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SpecPart } from "./parts/spec-part.ts";
import { TestOptionsException } from "./test-options.exception.ts";

export class TestOptions {
  private static readonly DOCUMENTS: string = "documents";
  private static readonly ANGULAR: string = "angular";
  private static readonly FILTER: string = "--filter";
  private static readonly REPEAT: string = "--repeat";
  private static readonly RERUN_FAILED: string = "--rerun-failed";
  private static readonly SKIP_TEST_DETAILS: string = "--skip-test-details";
  private static readonly SKIP_COVERAGE_DETAILS: string = "--skip-coverage-details";
  private static readonly SHARD: string = "--shard=";
  private static readonly MERGE: string = "--merge";
  private static readonly OPTION_PREFIX: string = "--";
  private static readonly COUNT: RegExp = /^[1-9]\d*$/;
  private static readonly DOCUMENTS_ALONE: string = "documents takes no other option.";
  private static readonly ANGULAR_ALONE: string = "angular takes no other option but --shard=<part>/<parts> or --merge <folder>.";
  private static readonly SHARD_VALUE: string = `--shard takes a part and the parts, such as 2/3, with 2 to ${SpecPart.MOST_PARTS} parts.`;
  private static readonly SHARD_WHOLE: string = "--shard runs a part of the whole run, so it takes no --filter, --repeat or --rerun-failed.";
  private static readonly SHARD_ONCE: string = "--shard may be given only once.";
  private static readonly MERGE_VALUE: string = "--merge takes the folder that holds the parts' blob reports.";
  private static readonly FILTER_VALUE: string = "--filter takes a text that is not blank and does not start with --.";
  private static readonly REPEAT_VALUE: string = "--repeat takes a whole number from 1.";
  private static readonly REPEAT_ONCE: string = "--repeat may be given only once.";
  private static readonly RERUN_FAILED_ONCE: string = "--rerun-failed may be given only once.";

  public readonly isDocuments: boolean;
  public readonly isAngular: boolean;
  public readonly filters: readonly string[];
  public readonly repeat: number;
  public readonly isRerunningFailed: boolean;
  public readonly skipsTestDetails: boolean;
  public readonly skipsCoverageDetails: boolean;
  public readonly angularPart: SpecPart | null;
  public readonly mergedParts: string | null;
  public readonly packagePart: SpecPart | null;

  private constructor(isDocuments: boolean, isAngular: boolean, filters: readonly string[], repeat: number, isRerunningFailed: boolean, skipsTestDetails: boolean,
    skipsCoverageDetails: boolean, angularPart: SpecPart | null = null, mergedParts: string | null = null, packagePart: SpecPart | null = null) {
    this.isDocuments = isDocuments;
    this.isAngular = isAngular;
    this.filters = filters;
    this.repeat = repeat;
    this.isRerunningFailed = isRerunningFailed;
    this.skipsTestDetails = skipsTestDetails;
    this.skipsCoverageDetails = skipsCoverageDetails;
    this.angularPart = angularPart;
    this.mergedParts = mergedParts;
    this.packagePart = packagePart;
  }

  public static parse(args: readonly string[]): TestOptions {
    if (args[0] === TestOptions.DOCUMENTS) {
      if (args.length !== 1)
        throw new TestOptionsException(TestOptions.DOCUMENTS_ALONE);
      return new TestOptions(true, false, [], 1, false, false, false);
    }
    if (args[0] === TestOptions.ANGULAR)
      return TestOptions.parseAngular(args.slice(1));

    const filters: string[] = [];
    let repeat: number | null = null;
    let isRerunningFailed = false;
    let skipsTestDetails = false;
    let skipsCoverageDetails = false;
    let part: SpecPart | null = null;
    for (let index = 0; index < args.length; index++) {
      const option = args[index];
      if (option === TestOptions.RERUN_FAILED) {
        if (isRerunningFailed)
          throw new TestOptionsException(TestOptions.RERUN_FAILED_ONCE);
        isRerunningFailed = true;
      }
      else if (option === TestOptions.SKIP_TEST_DETAILS)
        skipsTestDetails = true;
      else if (option === TestOptions.SKIP_COVERAGE_DETAILS)
        skipsCoverageDetails = true;
      else if (option?.startsWith(TestOptions.SHARD) === true) {
        if (!Object.isNull(part))
          throw new TestOptionsException(TestOptions.SHARD_ONCE);
        part = TestOptions.readPart(option);
      }
      else if (option === TestOptions.FILTER)
        filters.push(TestOptions.readText(args[++index]));
      else if (option === TestOptions.REPEAT) {
        const value = args[++index] ?? "";
        if (!Object.isNull(repeat))
          throw new TestOptionsException(TestOptions.REPEAT_ONCE);
        if (!TestOptions.COUNT.test(value))
          throw new TestOptionsException(TestOptions.REPEAT_VALUE);
        repeat = Number(value);
      }
      else
        throw new TestOptionsException(`${JSON.stringify(option)} is not an option of npm test.`);
    }
    if (!Object.isNull(part) && (filters.length > 0 || !Object.isNull(repeat) || isRerunningFailed))
      throw new TestOptionsException(TestOptions.SHARD_WHOLE);
    return new TestOptions(false, false, filters, repeat ?? 1, isRerunningFailed, skipsTestDetails, skipsCoverageDetails, null, null, part);
  }

  private static parseAngular(args: readonly string[]): TestOptions {
    const option = args[0];
    if (Object.isUndefined(option))
      return new TestOptions(false, true, [], 1, false, false, false);
    if (option.startsWith(TestOptions.SHARD) && args.length === 1)
      return new TestOptions(false, true, [], 1, false, false, false, TestOptions.readPart(option));
    if (option === TestOptions.MERGE && args.length <= 2) {
      const folder = args[1];
      if (Object.isUndefined(folder) || folder.trim() === "" || folder.startsWith(TestOptions.OPTION_PREFIX))
        throw new TestOptionsException(TestOptions.MERGE_VALUE);
      return new TestOptions(false, true, [], 1, false, false, false, null, folder);
    }
    throw new TestOptionsException(TestOptions.ANGULAR_ALONE);
  }

  private static readPart(option: string): SpecPart {
    const part = SpecPart.parse(option.slice(TestOptions.SHARD.length));
    if (Object.isNull(part))
      throw new TestOptionsException(TestOptions.SHARD_VALUE);
    return part;
  }

  private static readText(value: string | undefined): string {
    if (Object.isUndefined(value) || value.trim() === "" || value.startsWith(TestOptions.OPTION_PREFIX))
      throw new TestOptionsException(TestOptions.FILTER_VALUE);
    return value;
  }
}
