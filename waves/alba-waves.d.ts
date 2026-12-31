// SPDX-License-Identifier: MIT · Copyright (c) 2026 hjlhjl0128-maker
// Browser global created by the classic script alba-waves.js.
declare namespace AlbaWaves {
  type Vec3 = [number, number, number]
  type Canvas = HTMLCanvasElement | OffscreenCanvas
  type Choice =
    | { layer?: "bottom" | "top"; referenceY?: number }
    | { layer: "nearest"; referenceY: number }
  type Point = { x: number; z: number } & Choice
  interface Crossing {
    height: number
    normal: Vec3
    /** X before horizontal displacement. Distinguishes branches of a fold. */
    materialX: number
  }
  interface Hit extends Crossing {
    x: number
    z: number
    /** Sorted by ascending world height. Can contain more than one crossing. */
    layers: Crossing[]
  }
  interface Frame {
    gl: WebGL2RenderingContext
    viewProjection: Float32Array
    eye: Vec3
    mirrored: boolean
    time: number
  }
  interface View {
    eye: Vec3
    target: Vec3
    /** Vertical field of view in degrees, 10–140. */
    fov: number
  }
  interface Camera extends Partial<View> {
    up?: Vec3
    spray?: boolean
    /** Called twice per rendered frame. Submit geometry only. */
    draw?: (frame: Frame) => void
  }
  interface Ocean {
    readonly gl: WebGL2RenderingContext
    readonly canvas: Canvas
    readonly time: number
    setTime(seconds: number): void
    /** Use before a sample if this frame needs updated heights. */
    sample(x: number, z: number, options?: Choice): Hit | null
    /** At most 32 queries per batch, in input order. */
    sampleMany(points: readonly Point[]): (Hit | null)[]
    /** Material-space strip, ordered by materialX. World X can reverse. */
    section(x: number, z: number, span?: number, count?: number):
      { x: number; z: number; height: number; materialX: number }[]
    cameraAt(seconds: number, z?: number, id?: number): View
    render(seconds: number, camera?: Camera): Float32Array
    resize(width: number, height: number, pixelRatio?: number): void
    dispose(): void
  }
  const version: "1.0.0"
  /** Centre of a wave packet in metres, not a water-height query. */
  function ridgeAt(z: number, seconds: number, id?: number): number
  function create(canvas: Canvas, options?: {quality?: "low" | "high"; time?: number}): Ocean
}
