/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NpmOutput } from "@noldova/teamrun.providers";

@TestClass
export class NpmOutputTests {
  @TestMethod
  public namesTheFirstWholeSentenceOfNpmsError(): void {
    const outputs = [
      ["npm warn deprecated old@1.0.0: This is no longer supported.", "npm error code EACCES", "npm error syscall mkdir", "npm error path /usr/lib/node_modules/x",
        "npm error errno -13", "npm error Error: EACCES: permission denied, mkdir '/usr/lib/node_modules/x'", "npm error     at async mkdir (node:internal/fs/promises:860:10) {",
        "npm error   errno: -13,", "npm error }", "npm error", "npm error The operation was rejected by your operating system.",
        "npm error It is likely you do not have the permissions to access this file as the current user"],
      ["npm error code ETARGET", "npm error notarget No matching version found for x@9.9.9.",
        "npm error notarget In most cases you or one of your dependencies are requesting a package version that doesn't exist."],
      ["npm ERR! code E404", "npm ERR! 404 Not Found - GET https://registry.npmjs.org/x - Not found", "npm ERR! 404 ",
        "npm ERR! 404  'x@1.0.0' is not in this registry."]
    ];

    const reasons = outputs.map(t => new NpmOutput(t.join("\r\n")).reason);

    Assert.areEqual("The operation was rejected by your operating system.|No matching version found for x@9.9.9.|'x@1.0.0' is not in this registry.", reasons.join("|"));
  }

  @TestMethod
  public namesTheFirstLineThatSaysAnythingWithoutAWholeSentenceAndNothingWithoutOne(): void {
    const outputs = [
      "npm error code EEXIST\nnpm error path /usr/bin/x\nnpm error EEXIST: file already exists\nnpm error File exists: /usr/bin/x",
      "npm error code 1\nnpm error path /usr/lib/node_modules/x\nnpm error command failed\nnpm error command sh -c node install.js",
      "EACCES: permission denied\n",
      "npm notice New version of npm available.\nnpm error code 1\nnpm error A complete log of this run can be found in: /logs/debug-0.log",
      ""
    ];

    const reasons = outputs.map(t => new NpmOutput(t).reason);

    Assert.areEqual(JSON.stringify(["EEXIST: file already exists", "command failed", "EACCES: permission denied", null, null]), JSON.stringify(reasons));
  }
}
