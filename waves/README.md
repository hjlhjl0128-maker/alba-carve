**ChatGPT 아스트라 6.3과 함께 만든 파도를 다른 프로젝트에서도 쓸 수 있도록 분리했습니다.**

# ALBA Waves

[파도 체험 · Live demo](https://hjlhjl0128-maker.github.io/alba-carve/waves/) · [예제와 소스 ZIP · Download](https://hjlhjl0128-maker.github.io/alba-carve/waves/alba-waves.zip) · [자동 검사 · Checks](https://hjlhjl0128-maker.github.io/alba-carve/waves/checks.html) · [AI 안내 · Agent notes](AGENTS.md)

A standalone WebGL 2 breaking wave from ALBA Carve. Reuse it as a moving background, inspect the geometry of a curling wave, or sample the water under a boat. The library is one readable JavaScript file with embedded GLSL. It needs no bundler, external assets or network connection.

## 1. 파도만 가져가기 · Quick start

ZIP을 풀고 **minimal.html**을 브라우저에서 열어 보세요. 프로젝트에는 **alba-waves.js**와 **LICENSE**만 복사하면 됩니다. 아래 HTML을 같은 폴더에 저장하면 파도가 그려집니다. 수면의 시간 단위는 초, 좌표 단위는 미터이고 위쪽이 +Y입니다.

Copy [alba-waves.js](alba-waves.js) and [LICENSE](LICENSE) beside a new HTML file. Use a dedicated canvas with hardware-accelerated WebGL 2.

```html
<canvas id="sea" width="960" height="540"></canvas>
<script src="./alba-waves.js"></script>
<script>
  const ocean = AlbaWaves.create(document.getElementById("sea"))
  let start
  function frame(ms) {
    start ??= ms
    const t = 19.65 + (ms - start) / 1000
    ocean.render(t)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
</script>
```

[최소 예제](minimal.html)에는 창 크기 조절도 들어 있습니다. 배경 작업은 `ocean.render(19.65)`처럼 시간을 고정하면 같은 구도를 다시 볼 수 있습니다. [데모](index.html)의 짧은 시간 구간은 반복 재생용으로 선택했습니다. 라이브러리는 외부에서 받은 시각을 따릅니다.

## 2. 물체를 띄우기 · Floating objects

In the demo, select **Buoy**. The red buoy uses five samples from the displacement shader. Four points estimate the slope across its footprint. The centre sets its height. To move your own mesh, update its pose once before drawing.

```js
const t = 19.65
ocean.setTime(t)
const hit = ocean.sample(42.16, 106)
if (hit) {
  console.log(hit.height, hit.normal, hit.layers.length)
}
ocean.render(t)
```

실제 3D 물체를 파도에 가려지도록 그리는 코드는 [buoy.js](buoy.js)에 있습니다. `buoy.js`를 로드한 뒤 `const buoy = makeBuoy(ocean)`을 한 번 실행하세요. 매 프레임 `ocean.setTime(t)`, `buoy.update(x, z)`, `ocean.render(t, { draw: buoy.draw })` 순서로 호출합니다. 반사와 본 화면에서 같은 자세를 두 번 그립니다. 예제 부표는 수면을 따라 움직이며 무게, 부력, 저항을 푸는 강체 시뮬레이션은 포함하지 않습니다.

## 3. 파도가 접힐 때 · A reproducible failure case

**단면**을 누르면 시간을 21.32초에 멈춥니다. 금색 세로선을 움직여 보세요. 똑같은 X와 Z에서 파도 아래 수면, 지붕 안쪽, 지붕 위쪽이 모두 검출됩니다. 매번 가장 높은 교점을 고르면 부표가 수 미터 튀어 오를 수 있습니다.

```js
const time = 21.32, z = 121
const x = AlbaWaves.ridgeAt(z, time) - 9.5
ocean.setTime(time)
const floor = ocean.sample(x, z)
const roof = ocean.sample(x, z, { layer: "top" })
const near = ocean.sample(x, z, { layer: "nearest", referenceY: 7.7 })
console.table(floor?.layers)
```

One reference run returned roughly **−0.11 m, 7.69 m and 8.55 m**. Compare their order and separation across GPUs. The numbers can vary. For motion along a folded face, retain the previous point's height and consider material X, distance and normal continuity before accepting the next hit. A single vertical query cannot decide how a vehicle should invert or land.

## 4. API

| Call | Meaning |
| --- | --- |
| `AlbaWaves.create(canvas, options)` | Owns a dedicated WebGL 2 context. Options include `quality` of `"low"` or `"high"` and initial `time` in seconds. Defaults are high and 19.65. |
| `ocean.resize(w, h, ratio)` | Sets drawing-buffer pixels from the supplied dimensions. Ratio defaults to 1. CSS size is yours. |
| `ocean.setTime(t)` | Updates the wind textures and sampling clock. Pass absolute simulation seconds. |
| `ocean.render(t, camera)` | Updates time, draws, returns the view-projection matrix. Camera fields include `eye`, `target`, `up`, `fov` in degrees, `spray` and `draw`. |
| `ocean.cameraAt(t, z, id)` | A moving view relative to the wave centre. Z defaults to 106, packet id to 1. Free camera paths need their own collision handling. |
| `AlbaWaves.ridgeAt(z, t, id)` | Approximate packet centre X before the crest overturns. Returns a coordinate in metres. |
| `ocean.sample(x, z, options)` | Returns `height`, `normal`, `materialX`, `x`, `z` and sorted `layers`. Returns `null` if the sampling strip misses. Choose `bottom`, `top` or `nearest` with `referenceY`. |
| `ocean.sampleMany(points)` | Up to 32 objects with `x`, `z` and optional layer settings. One synchronous GPU readback. Results preserve input order. |
| `ocean.section(x, z, span, count)` | A strip in material order. Defaults to 40 m and 385 samples. Each sample includes displaced X, Z and height. |
| `ocean.dispose()` | Releases library resources. Stop your animation loop and dispose any custom meshes separately. |

[TypeScript declarations](alba-waves.d.ts) · [Integration notes and troubleshooting](AGENTS.md) · [Plain text index for AI tools](llms.txt)

## Scope and limitations

- This is an experimental real-time graphics tool. It uses a parametric crest, gravity-shaped lip, two wind bands and procedural foam. It is suitable for visual and game experiments. It has no validated oceanographic predictions.
- The sampler and renderer run the same displacement source at different grid densities. Expect small deviations near a thin lip. Foam transparency and spray are separate from contact geometry.
- A synchronous GPU readback can stall a busy frame. Batch nearby probes, lower resolution or use `quality: "low"` on slower devices.
- Use a fresh canvas. A draw callback runs once for reflection and once for the main view. Keep the framebuffer, viewport and texture bindings intact. A shared Three.js or Babylon.js renderer needs a separate integration layer.
- 커브와 광학 표현은 게임에서 분리했습니다. 서핑 캐릭터, 보드 조작, 코스, 카메라 충돌 처리, 게임 전용 후처리는 들어 있지 않습니다.

## License

[MIT](LICENSE) applies to the ALBA Waves code, examples and documentation in this directory and its kit ZIP. You may use, modify and redistribute them in commercial work. Keep the copyright and license notice in copies or substantial portions. The parent game, characters, assets, screenshots and video are outside this grant.

이 폴더와 파도 키트 ZIP에 담긴 코드·예제·문서만 MIT로 공개합니다. 상업용 게임과 다른 작업에도 사용할 수 있습니다. 복사본이나 상당 부분을 재배포할 때에는 저작권과 허가 문구를 유지해 주세요. 원본 게임과 캐릭터, 게임 리소스, 스크린샷, 영상은 이 허가 범위에서 제외됩니다.
