/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export enum SendHold {
  Preparing = "Preparing",
  ReadsDraft = "ReadsDraft",
  ReadsChat = "ReadsChat",
  Acting = "Acting",
  NoKind = "NoKind",
  ReadsModels = "ReadsModels",
  ImagesUnsupported = "ImagesUnsupported",
  NeedsProvider = "NeedsProvider",
  SignedOut = "SignedOut",
  TeammateStopped = "TeammateStopped",
  Empty = "Empty"
}
