/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { WatchEnvironment } from "../watch-environment.ts";

describe("WatchEnvironment", () => {
  it("passes the watch's tools only what Windows and PowerShell need to start as the tests' own do, whatever their names' case, and none of the job's tokens", () => {
    const job = { SystemRoot: "C:\\Windows", WINDIR: "C:\\Windows", Path: "C:\\Windows\\System32", TEMP: "C:\\Temp", tmp: "C:\\Temp", PSModulePath: "C:\\Modules",
      PATHEXT: ".EXE", ComSpec: "cmd.exe", SystemDrive: "C:", GITHUB_TOKEN: "abc123", ACTIONS_RUNTIME_TOKEN: "abc123", ACTIONS_ID_TOKEN_REQUEST_URL: "https://example.com",
      NODE_AUTH_TOKEN: "abc123", USERNAME: "someone", USERPROFILE: "C:\\Users\\someone", RUNNER_TEMP: "D:\\temp", NPM_CONFIG_USERCONFIG: "D:\\npmrc", EMPTY: undefined };

    assert.deepEqual(Object.keys(WatchEnvironment.of(job)).sort(), ["ComSpec", "PATHEXT", "PSModulePath", "Path", "SystemDrive", "SystemRoot", "TEMP", "USERPROFILE", "WINDIR", "tmp"]);
    assert.deepEqual(Object.values(WatchEnvironment.of(job)).filter(t => t === "abc123" || t === "https://example.com"), []);
  });
});
