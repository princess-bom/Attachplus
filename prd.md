📌 PRD – Obsidian Media Embed Helper Plugin
1. 목적(Purpose)

사용자가 PDF, 이미지, 오디오, 비디오 등 다양한 멀티미디어 파일을 Obsidian 노트에 빠르게 임베드할 수 있게 도와주는 플러그인.

기존 Obsidian도 이미지/파일 드래그는 가능하지만,

원하는 폴더 구조로 자동 정리되기 어렵고

PDF/Video/Audio 등은 커스텀 처리 여지가 적으며

여러 파일을 한 번에 처리하기 어렵다.

👉 본 플러그인은 "vault에 자동 저장 + 노트에 자동 임베드"를 하나의 UX로 통합하는 것이 핵심 목적이다.

2. 기능 요구사항 (Functional Requirements)
🔹 2.1 멀티미디어 파일 자동 저장 & 임베드

사용자가 다음 중 어떤 행동을 하든:

드래그 앤 드랍

파일 선택(Finder/Dialog)

플러그인은 다음을 수행해야 한다:

파일을 지정된 폴더에 자동 저장 (/Media 기본값)

저장이 완료되면 에디터에 다음 형식으로 자동 삽입

![[Media/파일이름.ext]]


여러 파일을 동시에 처리 가능

🔹 2.2 지원하는 파일 유형
유형	확장자 예시
이미지	jpg, png, gif, webp
PDF	pdf
오디오	mp3, wav, m4a
비디오	mp4, mov, webm

※ Obsidian 기본 렌더러가 지원하는 범위 내에서 처리.

🔹 2.3 폴더 자동 생성 기능

설정에서 지정한 폴더가 없으면 자동 생성해야 한다.

🔹 2.4 중복 파일명 처리

파일이 이미 존재하는 경우:

example.pdf
example 1.pdf
example 2.pdf


이런 식으로 rename 자동 처리.

🔹 2.5 Settings UI 제공

Settings Tab 에서 다음 옵션 제공:

설정 항목	설명
Target Folder	파일 저장 폴더 지정
"Type-based subfolders" 옵션	켜면 /Media/Images, /Media/Videos 등으로 자동 정리
"Preview before embed" 옵션 (선택)	임베드 전 미리보기 창 제공
🔹 2.6 에러 처리

저장 실패 시 Notice 표시

폴더 생성 불가 시 경고

지원하지 않는 파일일 경우 안내

3. 비기능 요구사항 (Non-functional Requirements)

Obsidian 1.5 이상 호환

데스크톱 우선 (mobile optional)

반응 속도 ≤ 100ms (임베드 문구 삽입 기준)

대용량 파일(최대 수백 MB)도 처리 가능해야 함

4. 사용자 시나리오(User Flow)
시나리오 1: 드래그 앤 드랍

사용자가 video.mp4 를 노트로 드래그한다

플러그인이 /Media/video.mp4 로 저장

커서 위치에

![[Media/video.mp4]]


자동 삽입

사용자 즉시 재생 가능

시나리오 2: Finder 선택

사용자가 Command Palette → "Insert Media…" 실행

Finder에서 여러 파일 선택

지정 폴더에 저장

노트에 순차적 임베드