#!/bin/bash
# TDD Guard Hook — PreToolUse
# 구현 코드를 작성하려 할 때, 해당 모듈의 테스트 파일이 먼저 존재하는지 체크.
# 테스트 없이 구현 코드를 작성하려 하면 차단.
#
# 원본: https://github.com/jha0313/ch5-silicon-valley-vibe-coding-technique/blob/main/scripts/hooks/tdd-guard.sh
# Codex용 수정:
#   - Codex는 파일 수정을 apply_patch 도구로 한다 (.codex/hooks.json의 PreToolUse matcher "^apply_patch$").
#     수정할 파일 경로는 tool_input.command에 담긴 패치 본문의
#     "*** Add File: <경로>", "*** Update File: <경로>", "*** Move to: <경로>" 줄에서 읽는다
#   - 패치의 상대 경로는 입력 JSON의 cwd를 기준으로 푼다
#   - 프로젝트 폴더는 cwd의 git 최상위 폴더다 (Codex는 CLAUDE_PROJECT_DIR 같은 환경변수를 주지 않음)
#   - 차단 응답(hookSpecificOutput.permissionDecision = "deny")은 Codex와 Claude Code가 같은 형식을 쓴다
#   - Claude Code 입력(Edit|Write의 tool_input.file_path, CLAUDE_PROJECT_DIR)도 계속 읽는다
#     (.claude/settings.json이 이 스크립트를 쓰고 있음)
# Windows용 수정:
#   - jq 대신 node로 입력 JSON을 읽음 (Windows Git Bash에는 jq가 기본으로 없음)
#   - 경로의 역슬래시(\)를 슬래시(/)로 바꿔서 아래 패턴들이 Windows 경로에도 맞도록 함
#   - 프로젝트 폴더 밖의 파일은 검사하지 않음

INPUT=$(cat)

# 첫 줄: cwd, 둘째 줄부터: 수정하려는 파일 경로 (한 줄에 하나)
EXTRACTED=$(printf '%s' "$INPUT" | node -e '
let s = "";
process.stdin.on("data", d => s += d).on("end", () => {
  try {
    const j = JSON.parse(s);
    const ti = j.tool_input || {};
    const files = [];
    // Claude Code (Edit|Write)
    if (ti.file_path) files.push(String(ti.file_path));
    // Codex (apply_patch): 패치 본문의 파일 헤더에서 경로를 읽는다. 이름을 바꾸면 새 경로만 검사한다
    if (j.tool_name === "apply_patch" && typeof ti.command === "string") {
      for (const line of ti.command.split(/\r?\n/)) {
        let m;
        if ((m = line.match(/^\*\*\* (?:Add|Update) File: (.+)$/))) files.push(m[1].trim());
        else if ((m = line.match(/^\*\*\* Move to: (.+)$/)) && files.length) files[files.length - 1] = m[1].trim();
      }
    }
    process.stdout.write([String(j.cwd || ""), ...files].join("\n"));
  } catch (e) {}
});' 2>/dev/null)

HOOK_CWD=$(printf '%s\n' "$EXTRACTED" | head -n 1)
FILES=$(printf '%s\n' "$EXTRACTED" | tail -n +2)

# 파일 경로가 없으면 통과
if [ -z "$FILES" ]; then
  exit 0
fi

# Windows 경로(C:\a\b)를 C:/a/b 형태로 통일
HOOK_CWD="${HOOK_CWD//\\//}"
HOOK_CWD="${HOOK_CWD%/}"

# 프로젝트 폴더: Claude Code는 CLAUDE_PROJECT_DIR, Codex는 cwd의 git 최상위 폴더
# 프로젝트 경로를 모르면 건너뛰지 않고 아래 검사를 그대로 함
PROJECT_DIR=""
if [ -n "$CLAUDE_PROJECT_DIR" ]; then
  PROJECT_DIR="$CLAUDE_PROJECT_DIR"
elif [ -n "$HOOK_CWD" ]; then
  PROJECT_DIR=$(git -C "$HOOK_CWD" rev-parse --show-toplevel 2>/dev/null)
fi
if [ -n "$PROJECT_DIR" ]; then
  # C:\... 와 /c/... 경로 형식 모두 C:/... 로 맞춤
  PROJECT_DIR=$(cygpath -m "$PROJECT_DIR" 2>/dev/null || printf '%s' "${PROJECT_DIR//\\//}")
  PROJECT_DIR="${PROJECT_DIR%/}"
fi

# 파일 하나를 검사한다. 테스트가 필요한데 없으면 1을 돌려준다
check_file() {
  local FILE_PATH=$1

  # 프로젝트 밖의 파일은 검사하지 않음
  if [ -n "$PROJECT_DIR" ]; then
    case "${FILE_PATH,,}" in
      "${PROJECT_DIR,,}"/*) ;;
      *) return 0 ;;
    esac
  fi

  # 테스트 파일 자체를 수정하는 건 허용
  case "$FILE_PATH" in
    *test*|*spec*|*.test.*|*.spec.*|*__tests__*)
      return 0
      ;;
  esac

  # 설정/타입/스타일 파일은 테스트 불필요 — 허용
  case "$FILE_PATH" in
    *.json|*.css|*.scss|*.md|*.yml|*.yaml|*.env*|*.config.*|*tailwind*|*postcss*|*next.config*|*tsconfig*)
      return 0
      ;;
  esac

  # types/ 폴더는 테스트 불필요 — 허용
  case "$FILE_PATH" in
    */types/*|*/types.ts|*/types.d.ts)
      return 0
      ;;
  esac

  # Next.js 프레임워크 파일은 허용 (layout, page, loading, error, not-found, global styles)
  case "$FILE_PATH" in
    */layout.tsx|*/layout.ts|*/page.tsx|*/page.ts|*/loading.tsx|*/error.tsx|*/not-found.tsx|*/globals.css)
      return 0
      ;;
  esac

  # lib/ 또는 소스 파일이면 테스트 파일 존재 여부 확인
  case "$FILE_PATH" in
    *.ts|*.tsx|*.js|*.jsx)
      local DIR BASENAME PARENT PROJECT_ROOT EXT
      DIR=$(dirname "$FILE_PATH")
      BASENAME=$(basename "$FILE_PATH" | sed -E 's/\.(ts|tsx|js|jsx)$//')

      # 같은 폴더에 .test 파일
      for EXT in ts tsx js jsx; do
        if [ -f "${DIR}/${BASENAME}.test.${EXT}" ] || [ -f "${DIR}/${BASENAME}.spec.${EXT}" ]; then
          return 0
        fi
      done

      # __tests__ 폴더
      PARENT=$(dirname "$DIR")
      for EXT in ts tsx js jsx; do
        if [ -f "${PARENT}/__tests__/${BASENAME}.test.${EXT}" ] || [ -f "${DIR}/__tests__/${BASENAME}.test.${EXT}" ]; then
          return 0
        fi
      done

      # src/__tests__/ 루트 테스트 폴더
      PROJECT_ROOT=${PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || echo ".")}
      for EXT in ts tsx js jsx; do
        if [ -f "${PROJECT_ROOT}/src/__tests__/${BASENAME}.test.${EXT}" ]; then
          return 0
        fi
      done

      return 1
      ;;
  esac

  return 0
}

MISSING=""
FIRST_MISSING=""
while IFS= read -r FILE_PATH; do
  [ -z "$FILE_PATH" ] && continue
  FILE_PATH="${FILE_PATH//\\//}"
  # 상대 경로(Codex 패치)는 cwd 기준으로 푼다
  case "$FILE_PATH" in
    /*|[A-Za-z]:/*) ;;
    *) [ -n "$HOOK_CWD" ] && FILE_PATH="${HOOK_CWD}/${FILE_PATH}" ;;
  esac

  if ! check_file "$FILE_PATH"; then
    NAME=$(basename "$FILE_PATH" | sed -E 's/\.(ts|tsx|js|jsx)$//')
    MISSING="${MISSING:+${MISSING}, }${NAME}"
    FIRST_MISSING=${FIRST_MISSING:-$NAME}
  fi
done <<< "$FILES"

if [ -n "$MISSING" ]; then
  cat << EOF
{
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "deny",
    "permissionDecisionReason": "TDD GUARD: '${MISSING}'에 대한 테스트 파일이 존재하지 않습니다. 구현 코드를 작성하기 전에 테스트를 먼저 작성하세요. (테스트 파일 예: ${FIRST_MISSING}.test.ts)"
  }
}
EOF
fi

exit 0
