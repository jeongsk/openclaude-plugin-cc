# openclaude-plugin-cc Design Spec

**Date**: 2026-04-04
**Status**: Approved

## Overview

Claude Code 플러그인으로, OpenClaude(멀티 프로바이더 코딩 에이전트 CLI)를 통해 다른 모델에게 코드 리뷰 및 작업을 위임한다. codex-plugin-cc의 구조를 기반으로 하되, 백엔드를 OpenClaude로 교체한다.

## Requirements

- **목적**: 코드 리뷰 위임 + 구조 요청(rescue) 패턴 모두 지원
- **모델 선택**: OpenClaude 프로바이더 프로필 기본, `--model` 플래그로 모델 오버라이드, `--provider` 플래그로 프로바이더 전환 (예: `--provider openai --model gpt-4o`)
- **커맨드 접두사**: `/oc:` (예: `/oc:review`, `/oc:rescue`)
- **커맨드 범위**: 7개 전체 (review, adversarial-review, rescue, status, result, cancel, setup)
- **통합 방식**: Process-based App Server — `openclaude -p` 서브프로세스 관리
- **배포**: 마켓플레이스 등록 (anpigon/openclaude-plugin-cc)

## Architecture Decision

### 왜 Process-based 방식인가

OpenClaude에는 Codex의 app server protocol(JSON-RPC 2.0)이 없다. 3가지 대안을 검토:

1. **Process-based App Server (채택)**: `openclaude -p` 서브프로세스 관리. 버전 호환성 보장, 구현 단순, upstream 분리 용이.
2. **Embedded App Server**: OpenClaude 모듈 직접 import. `main.tsx` 800KB+로 모듈 분리 어려움.
3. **Hybrid**: 설정은 import, 실행은 subprocess. 의존성 경계 복잡.

App server wrapper는 이 프로젝트 안에서 자체 구현하고, 나중에 OpenClaude upstream에 PR로 분리한다.

## Project Structure

```
openclaude-plugin-cc/
├── .claude-plugin/
│   └── marketplace.json
├── plugins/oc/
│   ├── .claude-plugin/
│   │   └── plugin.json
│   ├── agents/
│   │   └── oc-rescue.md
│   ├── commands/
│   │   ├── review.md
│   │   ├── adversarial-review.md
│   │   ├── rescue.md
│   │   ├── status.md
│   │   ├── result.md
│   │   ├── cancel.md
│   │   └── setup.md
│   ├── hooks/
│   │   └── hooks.json
│   ├── prompts/
│   │   ├── adversarial-review.md
│   │   └── stop-review-gate.md
│   ├── schemas/
│   │   └── review-output.schema.json
│   ├── scripts/
│   │   ├── oc-companion.mjs
│   │   ├── app-server-broker.mjs
│   │   ├── session-lifecycle-hook.mjs
│   │   ├── stop-review-gate-hook.mjs
│   │   └── lib/
│   │       ├── app-server.mjs
│   │       ├── args.mjs
│   │       ├── broker-endpoint.mjs
│   │       ├── broker-lifecycle.mjs
│   │       ├── openclaude.mjs
│   │       ├── git.mjs
│   │       ├── job-control.mjs
│   │       ├── render.mjs
│   │       ├── state.mjs
│   │       ├── tracked-jobs.mjs
│   │       └── process.mjs
│   └── skills/
│       ├── oc-cli-runtime/
│       └── oc-result-handling/
├── tests/
├── package.json
├── tsconfig.app-server.json
└── LICENSE
```

## App Server Wrapper Architecture

### Core Module: `lib/openclaude.mjs`

codex-plugin-cc의 `lib/codex.mjs` + `lib/app-server.mjs`를 대체한다.

```
oc-companion.mjs (orchestrator)
  → lib/openclaude.mjs (OpenClaude CLI wrapper)
    → child_process.spawn("openclaude", ["-p", prompt, ...])
      → stdout capture → structured result
```

**주요 함수:**

- `runReview(opts)`: diff 수집 → 리뷰 프롬프트 구성 → openclaude -p 실행 → JSON 결과 파싱
- `runTask(opts)`: 작업 프롬프트 → openclaude -p 실행 → 결과 반환
- `checkSetup()`: 바이너리 존재, 버전, 프로바이더 설정 확인
- `getProviderInfo()`: 현재 활성 프로바이더/모델 정보 조회

### Process Management

| 작업 유형 | 실행 방식 | 타임아웃 |
|-----------|-----------|----------|
| review | foreground 또는 background spawn | 15분 |
| adversarial-review | foreground 또는 background spawn | 15분 |
| task (rescue) | foreground 또는 background spawn | 30분 |
| setup check | foreground, 동기 | 10초 |
| status/result/cancel | 로컬 상태 파일 조회 | 즉시 |

### Model/Provider Selection

```bash
# 기본: OpenClaude 프로바이더 프로필 사용
openclaude -p "review this code"

# --model 플래그 오버라이드: 환경변수 주입
OPENAI_MODEL=gpt-4o openclaude -p "review this code"

# 프로바이더 변경
CLAUDE_CODE_USE_OPENAI=1 OPENAI_MODEL=gpt-4o openclaude -p "task"
CLAUDE_CODE_USE_GEMINI=1 GEMINI_MODEL=gemini-2.0-flash openclaude -p "task"
```

`--model`과 `--provider` 플래그는 `oc-companion.mjs`에서 파싱 → 환경변수로 변환 → 서브프로세스에 주입.

**플래그-환경변수 매핑:**
- `--provider openai --model gpt-4o` → `CLAUDE_CODE_USE_OPENAI=1 OPENAI_MODEL=gpt-4o`
- `--provider gemini --model gemini-2.0-flash` → `CLAUDE_CODE_USE_GEMINI=1 GEMINI_MODEL=gemini-2.0-flash`
- `--model qwen2.5-coder:7b` (provider 생략) → 현재 프로바이더 유지, 모델만 변경
- 둘 다 생략 → OpenClaude의 기본 프로바이더 프로필 사용

### State Management

```
~/.openclaude-plugin/
├── jobs/
│   ├── <job-id>.json      # 메타데이터 (상태, 시작시간, PID 등)
│   └── <job-id>.output    # 결과 출력
├── state.json              # 세션 상태
└── broker.sock             # 브로커 Unix 소켓 (선택)
```

## Command Specifications

### `/oc:setup`

- `which openclaude` + `openclaude --version` → 설치/버전 확인
- 프로바이더 프로필 또는 환경변수 확인
- 미설치 시 `npm install -g @gitlawb/openclaude` 자동 설치 제안
- 최소 요구 버전: 0.1.7+ (`-p` 플래그 지원)
- `--enable-review-gate` / `--disable-review-gate` 옵션

### `/oc:review`

- **인자**: `[--wait|--background] [--base <ref>] [--provider <provider>] [--model <model>]`
- git diff 수집 → 리뷰 프롬프트 구성 → `openclaude -p` 실행
- 결과를 `review-output.schema.json` 형식으로 파싱
- 리뷰 크기에 따라 foreground/background 추천
- **읽기 전용** — 코드 수정 없음

### `/oc:adversarial-review`

- `/oc:review`와 동일한 인자 + 자유 텍스트 포커스 지시
- `prompts/adversarial-review.md` 프롬프트 사용
- 트레이드오프, 실패 모드, 대안적 접근 압박 질문

### `/oc:rescue`

- **인자**: `[--background|--wait] [--resume|--fresh] [--provider <provider>] [--model <model>] [작업 설명]`
- `oc:oc-rescue` 서브에이전트를 통해 실행
- `--resume`: 이전 세션 컨텍스트 이어서 작업
- `--fresh`: 새 세션 시작
- 둘 다 없으면: 이전 작업 확인 후 사용자 선택 요청
- 기본 write 모드

### `/oc:status`

- **인자**: `[task-id]` (선택)
- `~/.openclaude-plugin/jobs/`에서 메타데이터 조회
- PID 확인으로 실제 실행 상태 검증
- 작업 ID, 유형, 상태, 시작 시간, 경과 시간 표시

### `/oc:result`

- **인자**: `[task-id]` (선택, 없으면 가장 최근 완료 작업)
- `<job-id>.output` 파일에서 결과 읽기
- 결과를 그대로 반환 (요약/재작성 없음)

### `/oc:cancel`

- **인자**: `[task-id]` (선택)
- 해당 PID로 `SIGTERM` 전송
- 작업 상태를 `cancelled`로 업데이트

## Subagent: oc-rescue

```yaml
name: oc-rescue
description: Claude Code가 막혔을 때 OpenClaude를 통해 작업을 위임하는 서브에이전트
tools: Bash
skills:
  - oc-cli-runtime
```

- Thin forwarding wrapper — 단일 Bash 호출로 `oc-companion.mjs task` 실행
- 직접 파일 탐색, 진행 확인, 결과 요약 등 자체 작업 금지
- stdout 그대로 반환
- 프로액티브 사용: Claude가 2회+ 실패 시, 사용자 요청 시, 대규모 디버깅 시

## Hooks

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command",
      "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/session-lifecycle-hook.mjs\" SessionStart",
      "timeout": 5 }] }],
    "SessionEnd": [{ "hooks": [{ "type": "command",
      "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/session-lifecycle-hook.mjs\" SessionEnd",
      "timeout": 5 }] }],
    "Stop": [{ "hooks": [{ "type": "command",
      "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/stop-review-gate-hook.mjs\"",
      "timeout": 900 }] }]
  }
}
```

- **SessionStart**: 상태 디렉토리 초기화, 고아 프로세스 정리
- **SessionEnd**: 백그라운드 작업 정리, 상태 업데이트
- **Stop (리뷰 게이트)**: 활성화 시 Claude 응답을 OpenClaude가 검토

## Skills

- **oc-cli-runtime**: OpenClaude CLI 호출 방법, 환경변수 설정, 프로바이더 선택 런타임 지식
- **oc-result-handling**: 출력 형식 파싱, 구조화된 결과 추출 안내

## Review Output Schema

```json
{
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

`model`과 `provider` 필드는 codex-plugin-cc 대비 추가 — 멀티 프로바이더 환경에서 추적용.

## Output Rendering

- severity별 색상: critical=빨강, warning=노랑, suggestion=파랑, praise=초록
- 파일:라인 형식으로 위치 표시
- 하단에 통계 요약 + 사용된 모델/프로바이더 표시

## Marketplace & Installation

```json
// .claude-plugin/marketplace.json
{
  "name": "openclaude-cc",
  "owner": { "name": "anpigon" },
  "metadata": {
    "description": "OpenClaude를 통해 Claude Code에서 멀티 모델 코드 리뷰 및 작업 위임",
    "version": "0.1.0"
  },
  "plugins": [{
    "name": "oc",
    "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
    "version": "0.1.0",
    "author": { "name": "anpigon" },
    "source": "./plugins/oc"
  }]
}
```

**설치 흐름:**
```bash
/plugin marketplace add anpigon/openclaude-plugin-cc
/plugin install oc@openclaude-cc
/reload-plugins
/oc:setup
```

## package.json

```json
{
  "name": "@anpigon/openclaude-plugin-cc",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "description": "Use OpenClaude from Claude Code for multi-model code review and task delegation.",
  "license": "MIT",
  "engines": { "node": ">=18.18.0" },
  "scripts": { "test": "node --test tests/*.test.mjs" }
}
```

외부 npm 의존성 없이 Node.js 내장 모듈만 사용.

## Dependencies

- **런타임**: Node.js >= 18.18.0 (내장 모듈만 사용)
- **외부 바이너리**: `openclaude` >= 0.1.7 (`npm install -g @gitlawb/openclaude`)
- **npm 패키지**: 없음

## Testing Strategy

- `tests/` 디렉토리에 Node.js 내장 test runner 사용
- 단위 테스트: args 파싱, 상태 관리, 작업 추적, 렌더링
- 통합 테스트: openclaude CLI mock을 통한 e2e 흐름
- setup check 테스트: 다양한 설치 상태 시나리오
