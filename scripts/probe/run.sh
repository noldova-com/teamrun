# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

set -u
PROBE_LOG=/tmp/noldova-signal-probe.log
: > "$PROBE_LOG"
ps -axo pid=,lstart= > /tmp/noldova-signal-probe.baseline
ps -axo pid=,ppid=,pgid=,comm= | grep -iE 'runner|bash|npm|node' || true
tail -n +1 -F "$PROBE_LOG" &
follow=$!
code=0
NOLDOVA_SEPARATE_TEST=angular npm run test -- --skip-test-details --skip-coverage-details || code=$?
sleep 2
kill "$follow"
echo "PROBE tests exit $code; refused $(grep -c ' REFUSED ' "$PROBE_LOG")"
grep ' REFUSED ' "$PROBE_LOG" || true
