/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class FolderShowLabel {
  public static of(platform: string): string {
    return FolderShowLabel.named(platform, Resources.openContainingFolderLabel);
  }

  public static ofFolder(platform: string): string {
    return FolderShowLabel.named(platform, Resources.showInFileManagerLabel);
  }

  private static named(platform: string, other: string): string {
    if (platform.startsWith(Resources.macPlatformPrefix))
      return Resources.showInFinderLabel;
    return platform.startsWith(Resources.windowsPlatformPrefix) ? Resources.showInFileExplorerLabel : other;
  }
}
