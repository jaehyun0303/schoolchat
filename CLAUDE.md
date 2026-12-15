# 디톡 (schoolchat) 작업 규칙

- 사용자에게 보이는 기능을 바꾸거나 추가하면, 커밋하기 전에 **`public/patchnotes.js`의 `PATCH_NOTES` 맨 위에 새 항목을 추가**해요.
  - `v`는 `YYYY.MM.DD` (같은 날 여러 번이면 `YYYY.MM.DD.2`, `.3` …). 앞 항목보다 커야 해요(문자열 비교).
  - 학생이 읽는 글이라 쉬운 말로, 항목마다 이모지 하나로 시작해요.
  - 패치노트 파일을 바꾸면 `public/sw.js`의 `CACHE` 버전도 올려요.
- 테스트: `npm test` (smoke + spy + kart).
