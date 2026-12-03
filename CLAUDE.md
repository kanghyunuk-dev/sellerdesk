# 프로젝트: {프로젝트명}

## 기술 스택
- {프레임워크 (예: Next.js 15)}
- {언어 (예: TypeScript strict mode)}
- {스타일링 (예: Tailwind CSS)}

## 아키텍처 규칙
- CRITICAL: {절대 지켜야 할 규칙 1 (예: 모든 API 로직은 app/api/ 라우트 핸들러에서만 처리)}
- CRITICAL: {절대 지켜야 할 규칙 2 (예: 클라이언트 컴포넌트에서 직접 외부 API를 호출하지 말 것)}
- {일반 규칙 (예: 컴포넌트는 components/ 폴더에, 타입은 types/ 폴더에 분리)}

## 개발 프로세스
- CRITICAL: 새 기능 구현 시 반드시 테스트를 먼저 작성하고, 테스트가 통과하는 구현을 작성할 것 (TDD)
- 커밋 메시지는 conventional commits 형식을 따를 것 (feat:, fix:, docs:, refactor:)

## Git 규칙
- CRITICAL: 커밋 메시지, PR 제목·본문, 이슈는 모두 한국어로 작성할 것. conventional commits 접두사(feat:, fix: 등)와 코드 식별자는 영어 그대로 둔다 (예: `feat: 로그인 폼 유효성 검사 추가`)
- 브랜치: main(릴리스, v0.0 = 하네스 기초 뼈대) ← develop(개발 통합) ← feat-<작업명>(기능 작업)
- main과 develop에는 직접 커밋하지 않는다. develop에서 feat-<작업명> 브랜치를 만들어 작업하고, develop으로 PR을 연다
- scripts/execute.py는 develop 브랜치에서 실행한다 (실행한 브랜치를 기준으로 feat-<작업명> 브랜치가 만들어진다)

## 버전 규칙
- 버전 태그는 GitHub Actions(.github/workflows/version-tag.yml → scripts/version-tag.sh)가 자동으로 붙인다. 직접 붙이지 않는다
  - feat → develop 머지: 다음 버전의 개발 태그 vX.Y-dev.N (예: v0.1-dev.1, v0.1-dev.2)
  - develop → main 머지(릴리스): 다음 정식 버전 태그 vX.Y (예: v0.1). 이후 개발 태그는 그다음 버전으로 이어진다 (v0.2-dev.1)
- main에는 develop에서 온 릴리스 PR만 머지한다 (main에 머지될 때마다 릴리스 태그가 붙기 때문)
- 한 번 붙인 태그는 옮기지 않는다
- 메이저 버전(v1.0 등)은 자동으로 올라가지 않으므로, 필요하면 사용자와 상의해 직접 정한다

## 명령어
npm run dev      # 개발 서버
npm run build    # 프로덕션 빌드
npm run lint     # ESLint
npm run test     # 테스트
