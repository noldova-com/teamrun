/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotPutBackNotice } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class SampleNotices {
  public static of(folder: string, paths: readonly string[] = ["menu.html"], rootPath: string = SampleData.project.rootPath): NotPutBackNotice {
    return new NotPutBackNotice(SampleData.project.id, rootPath, `${rootPath}/${folder}`, folder, paths, "v1", "7:9");
  }
}
