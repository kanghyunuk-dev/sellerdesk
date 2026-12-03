#!/bin/bash
# develop 브랜치에 PR이 머지될 때마다 다음 버전의 개발 태그(vX.Y-dev.N)를 붙인다.
# GitHub Actions(.github/workflows/dev-version-tag.yml)가 develop에 push될 때 실행한다.
#
# - 다음 버전 = 가장 최근 릴리스 태그(vX.Y)의 Y + 1  (릴리스 태그가 없으면 v0.0 기준)
#   예) 최근 릴리스가 v0.0 → v0.1-dev.N,  v0.1 릴리스 후 → v0.2-dev.N
# - N = 그 버전의 기존 개발 태그 중 가장 큰 번호 + 1
# - HEAD에 이미 개발 태그가 있으면 아무것도 하지 않는다
#
# 사용:
#   bash scripts/dev-version-tag.sh              # 태그를 만들고 origin에 push
#   DRY_RUN=1 bash scripts/dev-version-tag.sh    # 계산 결과만 출력
set -euo pipefail

EXISTING=$(git tag --points-at HEAD | grep -E '^v[0-9]+\.[0-9]+-dev\.[0-9]+$' || true)
if [ -n "$EXISTING" ]; then
  echo "이미 개발 태그가 있어 건너뜀: ${EXISTING//$'\n'/ }"
  exit 0
fi

LATEST=$(git tag --list 'v*' | grep -E '^v[0-9]+\.[0-9]+$' | sort -V | tail -n1 || true)
LATEST=${LATEST:-v0.0}
VER=${LATEST#v}
MAJOR=${VER%%.*}
MINOR=${VER#*.}
NEXT="v${MAJOR}.$((MINOR + 1))"

LAST_N=$(git tag --list "${NEXT}-dev.*" | sed -n "s/^${NEXT}-dev\.\([0-9][0-9]*\)$/\1/p" | sort -n | tail -n1 || true)
TAG="${NEXT}-dev.$(( ${LAST_N:-0} + 1 ))"

SUBJECT=$(git log -1 --format=%s)
echo "최근 릴리스: ${LATEST} → 다음 버전: ${NEXT} → 새 개발 태그: ${TAG}"
echo "대상 커밋: $(git rev-parse --short HEAD) ${SUBJECT}"

if [ "${DRY_RUN:-0}" = "1" ]; then
  echo "(DRY_RUN: 태그를 만들지 않음)"
  exit 0
fi

git tag -a "$TAG" -m "${TAG}: develop 개발 버전" -m "${SUBJECT}"
git push origin "$TAG"
