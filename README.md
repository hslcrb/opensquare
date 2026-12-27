# OpenSquare

[개발 사이트](https://dev.opensquare.rhee.life) · [개발기와 참고 구현](public/devlog.txt) · [라이선스](LICENSE)

회원가입 없이 자신의 API 키로 대화하고 작업 파일을 편집하는 브라우저용 AI 클라이언트입니다. 정적 파일만 호스팅합니다.

## 시작하기

1. 모델 선택에서 OpenAI, Gemini, OpenRouter 또는 OpenAI 호환 API 기본 주소를 고릅니다. 키를 입력하고 포커스를 옮기면 기본 제공자의 모델 목록을 조회합니다. 직접 입력한 주소는 **모델 목록 조회**를 누르세요.
2. 채팅을 지원하는 모델을 선택하고 적용합니다. 첫 질문을 작성했다면 전송을 다시 누릅니다. Enter로 전송하고 Shift+Enter로 줄을 바꿉니다.
3. 에이전트 모드는 도구 호출을 지원하는 모델이 필요합니다. **파일**에서 브라우저 저장소를 열거나 데스크톱 Chromium의 **폴더 연결**로 작업 범위를 바꿉니다. 예를 들어 “notes.txt를 읽고 세 줄로 요약해 줘”라고 요청하세요.
4. 선택 사항으로 **MCP 연결**에 신뢰하는 Streamable HTTP 서버 주소를 입력합니다. initialize, tools/list 첫 페이지, tools/call과 JSON 및 SSE 응답을 지원합니다. stdio, OAuth, 자동 재연결은 지원하지 않습니다.

## 보안과 제약

- 키와 채팅은 페이지 메모리에만 있습니다. 새로고침하면 사라집니다. 모델 API로 대화, 첨부한 텍스트, 활성 도구 설명과 승인한 도구 결과가 전송됩니다. 제공자 정책과 요금을 확인하세요. 모델을 바꾸면 기존 대화도 전달될 수 있습니다.
- 브라우저 전용 파일은 OPFS에 남습니다. 사이트 데이터를 지우기 전에 다운로드하세요. 실제 폴더 쓰기는 원본을 덮어씁니다. 민감한 폴더를 연결하지 마세요. 모델과 도구의 출력을 신뢰하지 말고 호출 인자와 경로를 검토하세요.
- UTF-8 파일은 100 KB까지 읽고 씁니다. 폴더 목록은 최상위만 표시하며 기존 하위 디렉터리의 상대 경로를 사용할 수 있습니다. 셸 실행은 제공하지 않습니다.
- API는 HTTPS와 브라우저 CORS가 필요합니다. 로컬 개발에는 localhost 또는 127.0.0.1도 가능합니다. 모델 API는 GET /models 및 POST /chat/completions를 사용합니다. MCP 서버는 필요 시 Mcp-Session-Id를 노출하고 MCP-Protocol-Version 등 요청 헤더를 허용해야 합니다.

## 개발과 기여

빌드 과정은 없습니다. 저장소 루트에서 다음 명령을 실행한 뒤 브라우저에서 localhost의 3000번 포트를 엽니다.

```sh
python -m http.server 3000 --directory public
```

Node.js 22 이상과 Python Playwright 및 Chromium이 있는 환경에서 다음 검사를 실행합니다. 브라우저 검사는 별도의 임시 프로필과 모의 HTTP 응답을 사용합니다.

```sh
node --test tests/engine.mjs
python tests/browser.py
```

public/engine.js는 API·파일·도구 실행, public/app.js는 화면과 세션, public/landscape.js는 픽셀 풍경을 담당합니다. 동작 변경에는 재현 절차와 테스트를 포함해 주세요. 키나 실제 대화 내용을 이슈와 PR에 올리지 마세요.

Cloudflare Workers Static Assets 배포는 wrangler.jsonc에 정의합니다. 포크에서는 본인 소유의 이름과 도메인으로 교체한 다음 권한이 있는 계정에서 `npx wrangler deploy`를 실행하세요.

## 이용 조건

소스는 공개합니다. [OpenSquare No Claude License](LICENSE)는 Claude 모델 및 Claude Code에 대한 특정 용도를 제한하므로 OSI 정의의 오픈소스 라이선스에 해당하지 않습니다. [Space Grotesk](public/FONT-LICENSE.txt)와 [Lucide](public/ICON-LICENSE.txt)는 각 원본 라이선스를 따릅니다.
