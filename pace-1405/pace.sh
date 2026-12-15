root=$PWD; mkdir -p _build; mv _v27 _build/v27; ( cd _build/v27 && git init -q && git add -A >/dev/null 2>&1 && git -c user.name=p -c user.email=p@p commit -qm p )
one() { ( cd "$2"; { npm ci --no-audit --no-fund && npm run build; } > _b.log 2>&1 || { tail -30 _b.log; exit 1; }
  { npm run install:app && node patchpace.mjs && npm run build:app; } > _b2.log 2>&1 || { tail -30 _b2.log; exit 1; }
  node node_modules/playwright/cli.js test --config src/noldova.teamrun/tests/e2e/playwright.config.ts --global-timeout=0 pace-1326; s=$?
  echo "#### $1"; cat _build/h1326/log.txt; cat _build/h1326/rt.log; exit $s ); }
[ -n "$SKIP27" ] || one before $root/_build/v27; one after $root
