/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { GitRemote, RemoteTransport } from "@noldova/git.protocol";

import { GitHubReferenceLinks } from "../../../src/app/services/github-reference-links";

describe("GitHubReferenceLinks", () => {
  it("takes the chat's repository from a GitHub remote's owner/repository path, and none from another host, a remote without a path or another path", () => {
    const remote = (host: string | null, path: string | null): GitRemote => new GitRemote("origin", host, path, RemoteTransport.Https);
    expect([
      remote("github.com", "noldova-com/teamrun"), null, remote("gitlab.com", "noldova-com/teamrun"), remote(null, null), remote("github.com", null),
      remote("github.com", "group/sub/teamrun"), remote("github.com", "octo_cat/teamrun"), remote("github.com", "noldova-com")
    ].map(t => GitHubReferenceLinks.homeOf(t))).toEqual(["noldova-com/teamrun", null, null, null, null, null, null, null]);
  });
});
