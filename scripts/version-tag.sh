#!/bin/bash
# 버전 태그 자동 생성 (GitHub Actions .github/workflows/version-tag.yml에서 실행)
#
#   dev     : feat 브랜치가 develop에 머지될 때 → 다음 버전의 개발 태그 vX.Y-dev.N
#   release : develop이 main에 머지(릴리스)될 때 → 다음 정식 버전 태그 vX.Y
#
# - 다음 버전 = 가장 최근 릴리스 태그(vX.Y)의 Y + 1  (릴리스 태그가 없으면 v0.0 기준)
#   예) 최근 릴리스 v0.0 → 개발 태그 v0.1-dev.1, v0.1-dev.2 … → 릴리스 태그 v0.1
#       v0.1 릴리스 후    → 개발 태그 v0.2-dev.1 …
# - 개발 태그 번호 N = 그 버전의 기존 개발 태그 중 가장 큰 번호 + 1
# - HEAD에 이미 같은 종류의 태그가 있으면 아무것도 하지 않는다
# - 메이저 버전(v1.0 등)은 자동으로 올리지 않는다
#
# 사용:
#   bash scripts/version-tag.sh dev|release              # 태그를 만들고 origin에 push
#   DRY_RUN=1 bash scripts/version-tag.sh dev|release    # 계산 결과만 출력
set -euo pipefail

MODE=${1:-}
case "$MODE" in
  dev)     SAME_KIND='^v[0-9]+\.[0-9]+-dev\.[0-9]+$'; KIND="개발" ;;
  release) SAME_KIND='^v[0-9]+\.[0-9]+$';             KIND="릴리스" ;;
  *) echo "사용법: $0 dev|release" >&2; exit 1 ;;
esac

EXISTING=$(git tag --points-at HEAD | grep -E "$SAME_KIND" || true)
if [ -n "$EXISTING" ]; then
  echo "이미 ${KIND} 태그가 있어 건너뜀: ${EXISTING//$'\n'/ }"
  exit 0
fi

LATEST=$(git tag --list 'v*' | grep -E '^v[0-9]+\.[0-9]+$' | sort -V | tail -n1 || true)
LATEST=${LATEST:-v0.0}
VER=${LATEST#v}
MAJOR=${VER%%.*}
MINOR=${VER#*.}
NEXT="v${MAJOR}.$((MINOR + 1))"

if [ "$MODE" = "dev" ]; then
  LAST_N=$(git tag --list "${NEXT}-dev.*" | sed -n "s/^${NEXT}-dev\.\([0-9][0-9]*\)$/\1/p" | sort -n | tail -n1 || true)
  TAG="${NEXT}-dev.$(( ${LAST_N:-0} + 1 ))"
  TITLE="${TAG}: develop 개발 버전"
else
  TAG="$NEXT"
  TITLE="${TAG}: 릴리스"
fi

if git rev-parse -q --verify "refs/tags/${TAG}" >/dev/null; then
  echo "오류: 태그 ${TAG}가 이미 다른 커밋에 있습니다. 태그 상태를 확인하세요." >&2
  exit 1
fi

SUBJECT=$(git log -1 --format=%s)
echo "최근 릴리스: ${LATEST} → 다음 버전: ${NEXT} → 새 ${KIND} 태그: ${TAG}"
echo "대상 커밋: $(git rev-parse --short HEAD) ${SUBJECT}"

if [ "${DRY_RUN:-0}" = "1" ]; then
  echo "(DRY_RUN: 태그를 만들지 않음)"
  exit 0
fi

git tag -a "$TAG" -m "$TITLE" -m "$SUBJECT"
git push origin "$TAG"
