# openclaude-plugin-cc

Claude Code 플러그인 — OpenClaude CLI를 통해 멀티 모델 코드 리뷰 및 작업 위임.

## 프로젝트 구조

```
plugins/oc/
├── .claude-plugin/plugin.json      # 플러그인 매니페스트
├── agents/oc-rescue.md             # rescue 서브에이전트
├── commands/                       # 슬래시 커맨드 정의
├── hooks/hooks.json                # SessionStart/End/Stop 훅
├── prompts/                        # adversarial-review, stop-review-gate 프롬프트
├── schemas/review-output.schema.json
├── scripts/
│   ├── oc-companion.mjs            # 메인 오케스트레이터 (CLI 진입점)
│   ├── session-lifecycle-hook.mjs
│   ├── stop-review-gate-hook.mjs
│   └── lib/
│       ├── args.mjs                # CLI 인수 파싱
│       ├── git.mjs                 # git diff/status 유틸리티
│       ├── job-control.mjs         # 잡 상태 조회/스냅샷
│       ├── openclaude.mjs          # openclaude CLI 래퍼 (핵심)
│       ├── process.mjs             # 서브프로세스 실행
│       ├── render.mjs              # 터미널 출력 렌더링
│       ├── state.mjs               # 파일 기반 상태/잡 영속성
│       └── tracked-jobs.mjs        # 잡 생명주기 관리
└── skills/
    ├── oc-cli-runtime/
    └── oc-result-handling/
```

## 개발 명령어

```bash
# 전체 테스트 실행
node --test tests/*.test.mjs

# 설치 상태 확인 (드라이런)
node plugins/oc/scripts/oc-companion.mjs setup

# 특정 서브커맨드 직접 실행
node plugins/oc/scripts/oc-companion.mjs status
node plugins/oc/scripts/oc-companion.mjs review --wait
```

## 아키텍처 핵심

- **Process-based**: `openclaude -p <prompt>` 서브프로세스를 spawn하는 방식. JSON-RPC 없음.
- **상태 디렉토리**: `~/.openclaude-plugin/<slug>-<hash>/` (또는 `$CLAUDE_PLUGIN_DATA/state/`)
- **잡 파일**: `jobs/<job-id>.json` (결과), `jobs/<job-id>.log` (로그)
- **프로바이더 선택**: `--provider openai --model gpt-4o` → 환경변수(`CLAUDE_CODE_USE_OPENAI=1`, `OPENAI_MODEL=gpt-4o`)로 변환

## 테스트 격리

`CLAUDE_PLUGIN_DATA` 환경변수를 임시 디렉토리로 설정하면 실제 상태를 오염시키지 않음 (state.test.mjs, job-control.test.mjs 참고).

## 외부 의존성

- `openclaude` >= 0.1.7: `npm install -g @gitlawb/openclaude`
- Node.js >= 18.18.0
- npm 패키지 없음 (Node.js 내장 모듈만 사용)
