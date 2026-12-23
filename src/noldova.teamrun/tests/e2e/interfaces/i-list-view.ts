/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IListView {
  readonly empty: number;
  readonly tops: ReadonlyMap<number, number>;
  readonly first: number;
  readonly last: number;
  readonly drawn: readonly number[];
}
