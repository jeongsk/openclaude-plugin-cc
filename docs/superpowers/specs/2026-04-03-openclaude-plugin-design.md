# OpenClaude Plugin for Claude Code — Design Spec

**Date**: 2026-04-03
**Status**: Draft
**Reference**: openai/codex-plugin-cc (Apache-2.0)

## Overview

Claude Code 안에서 OpenClaude CLI를 통해 다양한 LLM 프로바이더(GPT, Gemini, Ollama 등)에 작업을 위임하는 플러그인. 코드 리뷰, 적대적 리뷰, 구조 요청(rescue), 백그라운드 작업 관리를 지원한다.

**아키텍처 흐름:**

```
Claude Code → /oc:* 커맨드 → oc-companion.mjs → openclaude CLI (subprocess) → 다양한 LLM API
```

## Approach: Process-based App Server

OpenClaude에 Codex의 app server protocol(JSON-RPC 2.0)이 없으므로, 이 플러그인 안에서 app server wrapper를 자체 구현한다. 나중에 upstream(Gitlawb/openclaude)에 PR로 분리하는 것을 목표로 한다.

**선택 이유:**
- OpenClaude의 main.tsx(800KB+)를 import하는 것은 불안정
- `-p` 플래그 기반 통합이 버전 호환성 보장
- codex-plugin-cc의 스크립트 구조를 거의 그대로 재활용 가능

## Project Structure

```
openclaude-plugin-cc/
├── .claude-plugin/
│   └── marketplace.json              # 마켓플레이스 등록 (이름: "openclaude-cc")
├── plugins/oc/
│   ├── .claude-plugin/
│   │   └── plugin.json               # 플러그인 매니페스트
│   ├── agents/
│   │   └── oc-rescue.md              # 작업 위임 서브에이전트
│   ├── commands/
│   │   ├── review.md                 # /oc:review
│   │   ├── adversarial-review.md     # /oc:adversarial-review
│   │   ├── rescue.md                 # /oc:rescue
│   │   ├── status.md                 # /oc:status
│   │   ├── result.md                 # /oc:result
│   │   ├── cancel.md                 # /oc:cancel
│   │   └── setup.md                  # /oc:setup
│   ├── hooks/
│   │   └── hooks.json                # SessionStart/End + Stop 리뷰 게이트
│   ├── prompts/
│   │   ├── adversarial-review.md     # 적대적 리뷰 프롬프트
│   │   └── stop-review-gate.md       # Stop 게이트 프롬프트
│   ├── schemas/
│   │   └── review-output.schema.json # 리뷰 출력 스키마
│   ├── scripts/
│   │   ├── oc-companion.mjs          # 메인 오케스트레이터
│   │   ├── app-server-broker.mjs     # JSON-RPC 브로커
│   │   ├── session-lifecycle-hook.mjs
│   │   ├── stop-review-gate-hook.mjs
│   │   └── lib/
│   │       ├── app-server.mjs        # OpenClaude 프로세스 관리 + JSON-RPC 클라이언트
│   │       ├── args.mjs              # 인자 파서
│   │       ├── broker-endpoint.mjs   # 브로커 엔드포인트
│   │       ├── broker-lifecycle.mjs  # 브로커 생명주기
│   │       ├── openclaude.mjs        # 핵심: openclaude CLI 호출 래퍼
│   │       ├── git.mjs               # Git 유틸리티
│   │       ├── job-control.mjs       # 백그라운드 작업 관리
│   │       ├── render.mjs            # 출력 렌더링
│   │       ├── state.mjs             # 상태 관리
│   │       ├── tracked-jobs.mjs      # 작업 추적
│   │       └── process.mjs           # 프로세스 유틸리티
│   └── skills/
│       ├── oc-cli-runtime/           # OpenClaude CLI 런타임 스킬
│       └── oc-result-handling/       # 결과 처리 스킬
├── tests/
├── package.json
├── tsconfig.app-server.json
└── LICENSE
```

## Core Module: lib/openclaude.mjs

codex-plugin-cc의 `lib/codex.mjs` + `lib/app-server.mjs`를 대체하는 핵심 모듈.

### API

```
runReview(opts)    → openclaude -p "review prompt" --output-format json
                    → stdout 파싱 → 구조화된 리뷰 결과 반환

runTask(opts)      → openclaude -p "task prompt" [--model X]
                    → stdout 캡처 → 결과 반환

checkSetup()       → which openclaude + openclaude --version
                    → 설치 상태, 버전, 프로바이더 설정 확인

getProviderInfo()  → 현재 활성 프로바이더/모델 정보 조회
```

### Process Management

| 작업 유형 | 실행 방식 | 타임아웃 |
|-----------|-----------|----------|
| review | foreground 또는 background spawn | 15분 |
| adversarial-review | foreground 또는 background spawn | 15분 |
| task (rescue) | foreground 또는 background spawn | 30분 |
| setup check | foreground, 동기 | 10초 |
| status/result/cancel | 로컬 상태 파일 조회 | 즉시 |

### Model/Provider Selection

기본은 OpenClaude의 현재 프로바이더 프로필을 사용. `--model` 플래그는 환경변수로 변환하여 서브프로세스에 주입.

```bash
# 기본: OpenClaude 프로필 사용
openclaude -p "review this code"

# --model 플래그로 오버라이드
OPENAI_MODEL=gpt-4o openclaude -p "review this code"

# 프로바이더 변경
CLAUDE_CODE_USE_OPENAI=1 OPENAI_MODEL=gpt-4o openclaude -p "task"
CLAUDE_CODE_USE_GEMINI=1 GEMINI_MODEL=gemini-2.0-flash openclaude -p "task"
```

`oc-companion.mjs`에서 `--model` 플래그를 파싱하여 적절한 환경변수로 변환한다.

## State Management

```
~/.openclaude-plugin/
├── jobs/
│   ├── <job-id>.json          # 작업 메타데이터 (상태, 시작시간, PID 등)
│   └── <job-id>.output        # 작업 결과 출력
├── state.json                 # 세션 상태 (최근 작업 ID, 리뷰 게이트 설정 등)
└── broker.sock                # 브로커 Unix 소켓 (선택사항)
```

## Commands

### /oc:setup

OpenClaude 설치 상태와 프로바이더 설정 확인.

- `which openclaude` → 바이너리 존재 확인
- `openclaude --version` → 버전 확인
- 프로바이더 프로필 또는 환경변수 확인
- 미설치 시 `npm install -g @gitlawb/openclaude` 안내
- `--enable-review-gate` / `--disable-review-gate` 옵션으로 리뷰 게이트 토글

### /oc:review

현재 작업 상태에 대해 OpenClaude로 코드 리뷰 실행.

- **인자**: `[--wait|--background] [--base <ref>] [--model <model>]`
- **동작**: git diff 수집 → 리뷰 프롬프트 구성 → `openclaude -p` 실행
- 결과를 `review-output.schema.json` 형식에 맞춰 파싱
- `--base main`이면 branch diff, 없으면 working tree 변경사항
- **읽기 전용** — 코드 수정 없음

### /oc:adversarial-review

구현과 설계를 도전적으로 검토하는 리뷰.

- `/oc:review`와 동일한 인자 + 자유 텍스트 포커스 지시
- 별도 프롬프트(`prompts/adversarial-review.md`) 사용
- 트레이드오프, 실패 모드, 대안적 접근 등 압박 질문
- 예: `/oc:adversarial-review --base main 캐싱 전략의 race condition 가능성`

### /oc:rescue

OpenClaude에게 작업 위임. `oc:oc-rescue` 서브에이전트를 통해 실행.

- **인자**: `[--background|--wait] [--resume|--fresh] [--model <model>] [작업 설명]`
- `--resume`: 이전 세션 컨텍스트 이어서 작업
- `--fresh`: 새로운 세션으로 시작
- 둘 다 없으면: 이전 작업 확인 후 사용자에게 선택 요청
- 기본은 write 가능 모드

### /oc:status

실행 중이거나 최근 완료된 작업 조회.

- **인자**: `[task-id]` (선택)
- `~/.openclaude-plugin/jobs/`에서 메타데이터 조회
- PID로 실제 실행 상태 검증

### /oc:result

완료된 작업의 최종 출력 표시.

- **인자**: `[task-id]` (선택, 없으면 최근 완료 작업)
- 결과를 그대로 반환 (요약/재작성 없음)

### /oc:cancel

실행 중인 백그라운드 작업 취소.

- **인자**: `[task-id]` (선택, 없으면 최근 실행 중 작업)
- PID로 `SIGTERM` 전송, 상태를 `cancelled`로 업데이트

## Subagent: oc-rescue

Thin forwarding wrapper. 사용자의 요청을 `node "${CLAUDE_PLUGIN_ROOT}/scripts/oc-companion.mjs" task ...`로 전달.

**동작 규칙:**
- 단일 `Bash` 호출만 사용
- 직접 파일 탐색, 진행 상황 확인, 결과 요약 금지
- `--model`, `--resume`, `--fresh` 플래그 적절히 라우팅
- stdout을 그대로 반환

**프로액티브 사용 트리거:**
- Claude가 동일한 문제에 2회 이상 실패
- 사용자가 "다른 모델로 시도해봐" 등 요청
- 대규모 디버깅이나 코드 조사 필요 시

## Hooks

```json
{
  "hooks": {
    "SessionStart": ["node .../session-lifecycle-hook.mjs SessionStart"],
    "SessionEnd": ["node .../session-lifecycle-hook.mjs SessionEnd"],
    "Stop": ["node .../stop-review-gate-hook.mjs"]
  }
}
```

- **SessionStart**: 상태 디렉토리 초기화, 고아 프로세스 정리
- **SessionEnd**: 백그라운드 작업 정리, 상태 파일 업데이트
- **Stop (리뷰 게이트)**: 활성화 시 OpenClaude가 Claude의 응답을 검토, 이슈 있으면 stop 차단

## Skills

- **oc-cli-runtime**: OpenClaude CLI 호출 방법, 환경변수 설정, 프로바이더 선택 지식
- **oc-result-handling**: OpenClaude 출력 형식 파싱, 구조화된 결과 추출 안내

## Review Prompt Design

### Review Prompt Flow

1. git diff 수집 (working tree 또는 branch diff)
2. 변경된 파일 목록 + 통계
3. 프롬프트 템플릿에 주입
4. `openclaude -p "<prompt>" --output-format json` 실행

### Review Output Schema

```json
{
  "$schema": "https://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "summary": { "type": "string" },
    "issues": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "severity": { "enum": ["critical", "warning", "suggestion", "praise"] },
          "file": { "type": "string" },
          "line": { "type": "integer" },
          "title": { "type": "string" },
          "description": { "type": "string" },
          "suggestion": { "type": "string" }
        },
        "required": ["severity", "title", "description"]
      }
    },
    "stats": {
      "type": "object",
      "properties": {
        "filesReviewed": { "type": "integer" },
        "issuesFound": { "type": "integer" },
        "critical": { "type": "integer" },
        "warnings": { "type": "integer" },
        "suggestions": { "type": "integer" }
      }
    },
    "model": { "type": "string" },
    "provider": { "type": "string" }
  },
  "required": ["summary", "issues"]
}
```

codex-plugin-cc 대비 추가 필드: `model`과 `provider` — 멀티 프로바이더 환경에서 추적용.

### Output Rendering (lib/render.mjs)

- severity별 색상: critical=빨강, warning=노랑, suggestion=파랑, praise=초록
- 파일:라인 형식으로 위치 표시
- 하단에 통계 요약 + 사용된 모델/프로바이더 표시

## Marketplace & Packaging

### marketplace.json

```json
{
  "name": "openclaude-cc",
  "displayName": "OpenClaude for Claude Code",
  "description": "Claude Code 안에서 OpenClaude를 통해 다양한 LLM에 작업을 위임합니다.",
  "repository": "https://github.com/<owner>/openclaude-plugin-cc",
  "plugins": ["oc"]
}
```

### package.json

- 런타임 의존성 없음 — `openclaude` CLI는 외부 바이너리로 취급
- `optionalDependencies`로만 참조
- 순수 JavaScript (ESM), `.mjs` 사용, 빌드/번들링 불필요
- `engines.node >= 18.0.0`

### 설치 경로

```
~/.claude/plugins/cache/<marketplace>/openclaude-cc/<version>/
```

### 선행 조건

1. `npm install -g @gitlawb/openclaude`
2. OpenClaude 프로바이더 설정 (API 키 등)
3. `/oc:setup`으로 설치 확인

## Future Work

- OpenClaude app server 모드를 upstream(Gitlawb/openclaude)에 PR로 분리
- JSON-RPC 2.0 프로토콜을 네이티브로 지원하면 Process-based에서 Embedded 방식으로 전환 가능
- Streaming 지원 (SSE 또는 WebSocket 기반)
