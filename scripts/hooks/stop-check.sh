#!/bin/bash
# 마무리 검사 Hook — Codex Stop
# .claude/settings.json의 Stop 훅과 같은 검사(lint → build → test)를 Codex 형식으로 한다.
#   - 통과했거나 검사할 것이 없으면 아무것도 출력하지 않고 exit 0
#     (Codex의 Stop 훅은 exit 0일 때 JSON만 받는다. 일반 텍스트를 출력하면 훅 실패로 처리된다)
#   - 실패하면 {"decision": "block", "reason": ...}을 출력한다. Codex는 reason을 새 프롬프트로 받아 이어서 고친다
#   - 이미 이 훅 때문에 한 번 이어서 고친 턴(stop_hook_active)이면 다시 막지 않는다 (무한 반복 방지)

INPUT=$(cat)

if printf '%s' "$INPUT" | grep -qE '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0

# 프로젝트 셋업 전(package.json 없음)에는 검사하지 않음
[ -f "$ROOT/package.json" ] || exit 0

LOG=$(cd "$ROOT" && npm run lint 2>&1 && npm run build 2>&1 && npm run test 2>&1)
if [ $? -eq 0 ]; then
  exit 0
fi

# 실패한 출력의 끝부분을 reason에 담는다 (JSON 이스케이프는 node로)
printf '%s' "$LOG" | tail -n 60 | node -e '
let s = "";
process.stdin.on("data", d => s += d).on("end", () => {
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: "lint·build·test 중 실패한 것이 있다. 아래 출력을 보고 고친 뒤 다시 확인하라.\n\n" + s,
  }));
});'

exit 0
