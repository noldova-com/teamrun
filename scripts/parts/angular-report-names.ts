/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { TotalsException } from "../totals/totals.exception.ts";

export class AngularReportNames {
  public static readonly WORKFLOW: string = ".github/workflows/build-and-test.yml";

  private static readonly MAIN_TARGETS: RegExp = /github\.event_name == 'push' && '(?<targets>\[\{"target":[^']+)'/u;

  public static async readAsync(root: string): Promise<readonly string[]> {
    const workflow = await readFile(path.join(root, AngularReportNames.WORKFLOW), "utf8");
    const targets = AngularReportNames.MAIN_TARGETS.exec(workflow)?.groups?.["targets"];
    if (Object.isUndefined(targets))
      throw new TotalsException(`${AngularReportNames.WORKFLOW} names no targets of the Angular tests for main.`);
    const fields = JsonFields.parse(`{"targets":${targets}}`, AngularReportNames.WORKFLOW);
    return fields.objects("targets").flatMap(t => {
      const parts = JsonFields.parse(`{"parts":${t.text("parts")}}`, AngularReportNames.WORKFLOW).list("parts");
      return parts.length > 1 ? parts.map(part => `angular-blob-${t.text("target")}-${String(part)}`) : [];
    });
  }
}
