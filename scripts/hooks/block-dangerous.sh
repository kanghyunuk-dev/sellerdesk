#!/bin/bash
# 위험 명령 차단 Hook — PreToolUse (Claude Code: Bash|PowerShell, Codex: Bash)
# 입력 JSON에서 위험한 명령 패턴을 찾아, 있으면 차단한다.
#   - rm -rf, git push --force, git reset --hard, DROP TABLE, Remove-Item -Recurse
#   - main·develop 직접 push (git push origin develop, git push origin HEAD:main 등). feat-* 브랜치 push는 허용
#     push 검사는 명령 문자열 안에서만 한다 ([^"]*). Claude 입력의 description 같은 다른 필드까지 읽어 잘못 막지 않게
# Windows에서 Codex는 훅을 PowerShell로 실행해 종료 코드가 그대로 전달되지 않을 수 있으므로,
# exit 2 대신 JSON(permissionDecision = "deny")으로 차단한다. Claude Code도 같은 형식을 받는다.

INPUT=$(cat)

DANGEROUS='rm\s+-rf|git\s+push\s+--force|git\s+reset\s+--hard|DROP\s+TABLE|Remove-Item\s.*-Recurse'
PROTECTED_PUSH='git\s+push\b[^"]*[[:space:]:](main|develop)([[:space:]"]|$)'

if printf '%s' "$INPUT" | grep -qE "$DANGEROUS|$PROTECTED_PUSH"; then
  cat << 'EOF'
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": "BLOCKED: 위험한 명령어가 감지되었습니다. (rm -rf, 강제 push, reset --hard, DROP TABLE, Remove-Item -Recurse, main·develop 직접 push)"
  }
}
EOF
fi

exit 0
