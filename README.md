**ChatGPT 아스트라 6.3과 함께 만든 프리스타일 서핑 게임**

# ALBA Carve

**[브라우저에서 바로 플레이](https://hjlhjl0128-maker.github.io/alba-carve/)**　·　[7초 플레이 영상](Alba-Carve-530PM.mp4)

방향키로 파도 벽을 타고 올라가 한 바퀴를 돌거나, 원하는 순간에 뛰어올라 착지하는 3D 프리스타일 서핑 게임입니다.

![파도 벽을 타고 올라가는 ALBA](preview.png)

### ALBA Waves · 다른 작업에 파도 사용하기

**[파도만 체험하기](https://hjlhjl0128-maker.github.io/alba-carve/waves/)**　·　[파도 소스 ZIP](https://hjlhjl0128-maker.github.io/alba-carve/waves/alba-waves.zip)　·　[한국어 / English](waves/README.md)　·　[AI 개발 안내](waves/AGENTS.md)

다른 게임이나 영상 작업에 파도를 가져다 쓸 수 있도록 수면 계산과 렌더링을 분리했습니다. 데모에서 **파도 단면**을 누르고 금색 선을 움직이면 같은 자리에서 수면 높이가 여러 개 나오는 이유를 볼 수 있습니다. 부표 예제와 [브라우저 검사](https://hjlhjl0128-maker.github.io/alba-carve/waves/checks.html)에는 이 문제를 재현할 수 있는 좌표와 확인 방법이 있습니다.

The standalone WebGL 2 library, floating buoy, cross-section viewer and troubleshooting notes are in [waves/](waves/). The [MIT license](waves/LICENSE) applies only to that wave kit. The game, character, assets and gameplay video are excluded.

**MIT 허가는 `waves/` 폴더의 파도 코드·예제·문서와 동일한 키트 ZIP에만 적용됩니다.** 본편 게임, 캐릭터, 게임 리소스와 영상은 제외됩니다.

### 플레이

WebGL 2를 지원하는 PC 브라우저에서 플레이하세요. [게임 파일](index.html)을 다운로드해 열면 인터넷 연결 없이도 실행됩니다.

처음에는 **H**로 연습 구간에 진입한 뒤 **←**를 길게 누르세요. 파도를 타고 올라가면서 키를 계속 누르면 360도를 돌 수 있습니다. 반대 방향으로 눌러 내려오거나 **Space**로 점프해 보세요.

| 조작 | 키 |
| --- | --- |
| 좌우 카빙 | ← → 또는 A D |
| 가속과 감속 | ↑ ↓ 또는 W S |
| 점프 | Space |
| 터보 | Shift |
| 드리프트와 공중 다이브 | Z |
| 공중 180° 회전 | Q |
| 킥플립, 팝 쇼빗, 백플립 | J, K, I |
| 역동적인 시점과 기본 시점 전환 | M |
| 시점 초기화 | V |
| 시점 회전과 거리 조정 | 마우스 드래그, 휠 |
| 파도 벽 연습과 재시작 | H, R |
| 일시 정지 | P |

오후 5시 반의 낮은 햇빛이 파도 끝을 통과하고, 얕은 곳에서는 물결 아래로 모래가 비칩니다. 역동적인 시점에서는 턴과 착지에 맞춰 렌즈에 물방울이 맺히고, 속도가 붙으면 화면 가장자리에 모션 블러가 생깁니다. **M**으로 기본 시점을 선택하면 두 효과를 끌 수 있습니다.

### 개발

[개발용 소스 ZIP](alba-carve-source.zip)을 풀면 `src/` 폴더와 빌드 도구, 테스트가 들어 있습니다. 파도와 포말은 `ocean/`, 보드와 공중 동작은 `physics/`, 시점은 `camera/`, 수면과 렌즈 셰이더는 `render/`, 조작과 점수 처리는 `game/`에서 수정할 수 있습니다. 스크립트는 `src/order.json` 순서로 하나의 스코프에서 실행됩니다.

별도 패키지 없이 Node.js로 압축을 푼 폴더에서 순서대로 실행하세요.

```sh
node build.cjs
node build.cjs --check
node tests/controls.cjs
node tests/lens.cjs
```

빌드하면 GitHub Pages용 `index.html`과 오프라인용 `outputs/Alba-Carve.html`이 생성됩니다. 두 파일에는 같은 코드와 캐릭터 데이터가 들어 있습니다. `--check`는 배포 파일이 최신 소스와 일치하는지 확인합니다. 조작 테스트는 24, 30, 60, 120fps에서 조향, 점프, 착지, 수면 접촉을 검사합니다.
