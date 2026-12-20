import { useEffect, useRef } from 'react'

/** Animated stick figure showing how an exercise moves. Each motion is a loop of 2-5 key poses
 *  (side view unless noted), drawn in a 100×100 box with the floor at y=91. */

type Pt = [number, number]
interface Pose {
  hd: Pt; sh: Pt; el: Pt; ha: Pt; hp: Pt; kn: Pt; an: Pt
  el2?: Pt; ha2?: Pt; kn2?: Pt; an2?: Pt; md?: Pt // second arm/leg; md = mid-spine for a curved back
}
type Prop = 'wall' | 'bench' | 'seat' | 'box' | 'chair' | 'bike'
interface MotionDef { poses: Pose[]; ms: number; prop?: Prop }

export type Motion =
  | 'squat' | 'wallsit' | 'hinge' | 'bridge' | 'legcurl' | 'legext' | 'lunge' | 'stepup' | 'kickback' | 'sidelift'
  | 'bench' | 'pushup' | 'press' | 'raise' | 'pike' | 'row' | 'pulldown' | 'superman' | 'curl' | 'extension' | 'dip'
  | 'plank' | 'sideplank' | 'deadbug' | 'legraise' | 'walk' | 'bike' | 'run' | 'burpee' | 'climber' | 'jumpsquat'
  | 'skater' | 'jack' | 'march' | 'squatreach' | 'catcow' | 'hipstretch' | 'child' | 'downdog'

const S: Pose = { hd: [50, 17], sh: [50, 28], el: [53, 40], ha: [57, 51], hp: [50, 52], kn: [50, 72], an: [50, 91] }
const at = (p: Pose, o: Partial<Pose>): Pose => ({ ...p, ...o })
const ARMS_UP = { el: [52, 16] as Pt, ha: [53, 4] as Pt }
const SQ: Pose = { hd: [61, 36], sh: [56, 46], el: [66, 46], ha: [77, 44], hp: [42, 68], kn: [61, 76], an: [50, 91] }
const SQ_HANDS: Pose = { hd: [66, 52], sh: [59, 57], el: [62, 72], ha: [64, 90], hp: [44, 72], kn: [58, 75], an: [50, 91] }
const JUMP: Pose = { hd: [50, 12], sh: [50, 23], el: [51, 12], ha: [52, 1], hp: [50, 47], kn: [50, 67], an: [50, 85] }
const HINGE: Pose = { hd: [71, 43], sh: [63, 47], el: [63, 59], ha: [62, 70], hp: [40, 54], kn: [53, 73], an: [50, 91] }
const PLANK_HI: Pose = { an: [12, 90], kn: [30, 82], hp: [48, 74], sh: [72, 64], hd: [80, 59], el: [72, 77], ha: [72, 90] }
const LIE: Pose = { hd: [14, 85], sh: [24, 89], el: [34, 90], ha: [44, 90], hp: [50, 89], kn: [68, 89], an: [86, 90] }
const PRONE: Pose = { hd: [14, 84], sh: [24, 88], el: [18, 90], ha: [8, 90], hp: [52, 89], kn: [70, 89], an: [88, 89] }
const QUAD: Pose = { hd: [76, 66], sh: [66, 70], el: [66, 80], ha: [66, 91], hp: [40, 70], kn: [40, 89], an: [24, 91] }
const WALK_A: Partial<Pose> = { kn: [55, 72], an: [58, 91], kn2: [46, 72], an2: [40, 90], el: [46, 40], ha: [44, 51], el2: [54, 40], ha2: [58, 50] }
const WALK_B: Partial<Pose> = { kn: [46, 72], an: [40, 90], kn2: [55, 72], an2: [58, 91], el: [54, 40], ha: [58, 50], el2: [46, 40], ha2: [44, 51] }
const mirror = (p: Pose): Pose => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [100 - (v as Pt)[0], (v as Pt)[1]]])) as unknown as Pose
const SKATE: Pose = { hd: [40, 25], sh: [41, 35], el: [52, 44], ha: [60, 52], el2: [32, 43], ha2: [28, 53], hp: [40, 58], kn: [35, 74], an: [38, 91], kn2: [48, 74], an2: [30, 88] }

const M: Record<Motion, MotionDef> = {
  squat: { ms: 2600, poses: [at(S, { el: [61, 31], ha: [72, 31] }), SQ] },
  wallsit: { ms: 3000, prop: 'wall', poses: [
    { hd: [40, 40], sh: [40, 51], el: [47, 59], ha: [55, 63], hp: [40, 72], kn: [60, 72], an: [60, 91] },
    { hd: [40, 41], sh: [40, 52], el: [47, 60], ha: [55, 64], hp: [40, 72], kn: [60, 72], an: [60, 91] }] },
  hinge: { ms: 2800, poses: [S, HINGE] },
  bridge: { ms: 2400, poses: [at(LIE, { kn: [64, 74], an: [72, 91] }), at(LIE, { hp: [50, 74], kn: [66, 72], an: [72, 91] })] },
  legcurl: { ms: 2200, poses: [PRONE, at(PRONE, { an: [76, 72] })] },
  legext: { ms: 2200, prop: 'seat', poses: [
    { hd: [40, 31], sh: [40, 42], el: [42, 54], ha: [46, 64], hp: [40, 66], kn: [58, 66], an: [58, 86] },
    { hd: [40, 31], sh: [40, 42], el: [42, 54], ha: [46, 64], hp: [40, 66], kn: [58, 66], an: [76, 64] }] },
  lunge: { ms: 2600, poses: [
    { hd: [50, 18], sh: [50, 28], el: [50, 40], ha: [51, 52], hp: [50, 52], kn: [59, 71], an: [66, 91], kn2: [42, 71], an2: [31, 90] },
    { hd: [50, 36], sh: [50, 46], el: [50, 58], ha: [51, 70], hp: [50, 70], kn: [67, 73], an: [66, 91], kn2: [38, 87], an2: [20, 91] }] },
  stepup: { ms: 2600, prop: 'box', poses: [
    { hd: [47, 17], sh: [46, 28], el: [46, 40], ha: [47, 52], hp: [44, 52], kn: [60, 60], an: [64, 76], kn2: [44, 72], an2: [44, 91] },
    { hd: [64, 7], sh: [64, 17], el: [64, 29], ha: [65, 40], hp: [64, 40], kn: [64, 58], an: [64, 76], kn2: [58, 57], an2: [56, 74] }] },
  kickback: { ms: 2200, poses: [at(QUAD, { kn2: [40, 89], an2: [24, 91] }), at(QUAD, { kn: [22, 66], an: [8, 58], kn2: [40, 89], an2: [24, 91] })] },
  sidelift: { ms: 2200, poses: [
    { hd: [14, 82], sh: [24, 86], el: [34, 80], ha: [44, 84], hp: [52, 88], kn: [70, 89], an: [88, 90], kn2: [70, 89], an2: [88, 90] },
    { hd: [14, 82], sh: [24, 86], el: [34, 80], ha: [44, 84], hp: [52, 88], kn: [70, 89], an: [88, 90], kn2: [70, 80], an2: [87, 72] }] },
  bench: { ms: 2400, prop: 'bench', poses: [
    { hd: [14, 76], sh: [24, 79], el: [32, 86], ha: [34, 74], hp: [54, 79], kn: [70, 76], an: [72, 91] },
    { hd: [14, 76], sh: [24, 79], el: [26, 68], ha: [27, 56], hp: [54, 79], kn: [70, 76], an: [72, 91] }] },
  pushup: { ms: 2400, poses: [PLANK_HI, { an: [12, 90], kn: [30, 85], hp: [48, 81], sh: [72, 80], hd: [81, 77], el: [62, 82], ha: [72, 90] }] },
  press: { ms: 2400, poses: [at(S, { el: [58, 34], ha: [58, 22] }), at(S, ARMS_UP)] },
  raise: { ms: 2400, poses: [S, at(S, { el: [61, 29], ha: [73, 29] })] },
  pike: { ms: 2400, poses: [
    { hp: [50, 54], sh: [68, 74], hd: [74, 80], el: [72, 82], ha: [76, 90], kn: [40, 73], an: [32, 91] },
    { hp: [50, 56], sh: [66, 80], hd: [72, 88], el: [62, 86], ha: [76, 90], kn: [40, 73], an: [32, 91] }] },
  row: { ms: 2200, poses: [HINGE, at(HINGE, { el: [52, 52], ha: [58, 62] })] },
  pulldown: { ms: 2400, poses: [at(S, ARMS_UP), at(S, { el: [44, 38], ha: [50, 26] })] },
  superman: { ms: 2400, poses: [
    at(PRONE, { el: [12, 90], ha: [2, 90] }),
    at(PRONE, { hd: [13, 79], sh: [24, 84], el: [13, 82], ha: [3, 79], kn: [70, 87], an: [88, 82] })] },
  curl: { ms: 2000, poses: [S, at(S, { ha: [63, 31] })] },
  extension: { ms: 2000, poses: [at(S, { ha: [63, 32] }), S] },
  dip: { ms: 2400, prop: 'chair', poses: [
    { hd: [46, 31], sh: [44, 42], el: [42, 52], ha: [40, 62], hp: [46, 64], kn: [64, 64], an: [66, 91] },
    { hd: [46, 43], sh: [44, 54], el: [33, 54], ha: [40, 62], hp: [46, 76], kn: [64, 68], an: [66, 91] }] },
  plank: { ms: 3000, poses: [
    { an: [12, 90], kn: [30, 84], hp: [48, 78], sh: [72, 72], hd: [80, 67], el: [72, 90], ha: [84, 90] },
    { an: [12, 90], kn: [30, 83], hp: [48, 76], sh: [72, 71], hd: [80, 66], el: [72, 90], ha: [84, 90] }] },
  sideplank: { ms: 3000, poses: [
    { an: [12, 90], kn: [30, 84], hp: [48, 78], sh: [72, 72], hd: [80, 67], el: [72, 90], ha: [84, 90] },
    { an: [12, 90], kn: [30, 82], hp: [48, 74], sh: [72, 71], hd: [80, 66], el: [72, 90], ha: [84, 90] }] },
  deadbug: { ms: 2800, poses: [
    { hd: [14, 85], sh: [24, 89], el: [26, 77], ha: [28, 65], hp: [50, 89], kn: [54, 71], an: [70, 71], el2: [26, 77], ha2: [28, 65], kn2: [54, 71], an2: [70, 71] },
    { hd: [14, 85], sh: [24, 89], el: [14, 86], ha: [3, 86], hp: [50, 89], kn: [66, 80], an: [84, 84], el2: [26, 77], ha2: [28, 65], kn2: [54, 71], an2: [70, 71] }] },
  legraise: { ms: 2600, poses: [LIE, at(LIE, { kn: [60, 72], an: [68, 55] })] },
  walk: { ms: 1200, poses: [at(S, WALK_A), at(S, WALK_B)] },
  run: { ms: 800, poses: [
    { hd: [57, 18], sh: [55, 29], hp: [52, 52], kn: [64, 66], an: [62, 84], kn2: [44, 70], an2: [32, 78], el: [60, 36], ha: [66, 28], el2: [48, 40], ha2: [42, 34] },
    { hd: [57, 18], sh: [55, 29], hp: [52, 52], kn: [44, 70], an: [32, 78], kn2: [64, 66], an2: [62, 84], el: [48, 40], ha: [42, 34], el2: [60, 36], ha2: [66, 28] }] },
  bike: { ms: 1000, prop: 'bike', poses: [
    { hd: [56, 26], sh: [52, 36], el: [60, 46], ha: [68, 52], hp: [42, 58], kn: [58, 62], an: [56, 82], kn2: [52, 70], an2: [44, 74] },
    { hd: [56, 26], sh: [52, 36], el: [60, 46], ha: [68, 52], hp: [42, 58], kn: [52, 70], an: [44, 74], kn2: [58, 62], an2: [56, 82] }] },
  burpee: { ms: 4400, poses: [S, SQ_HANDS, PLANK_HI, SQ_HANDS, JUMP] },
  climber: { ms: 900, poses: [
    at(PLANK_HI, { kn: [58, 80], an: [44, 88], kn2: [30, 82], an2: [12, 90] }),
    at(PLANK_HI, { kn: [30, 82], an: [12, 90], kn2: [58, 80], an2: [44, 88] })] },
  jumpsquat: { ms: 1800, poses: [SQ, JUMP] },
  skater: { ms: 1500, poses: [SKATE, mirror(SKATE)] },
  jack: { ms: 1100, poses: [
    { hd: [50, 17], sh: [50, 28], el: [44, 39], ha: [42, 51], el2: [56, 39], ha2: [58, 51], hp: [50, 52], kn: [47, 72], an: [46, 91], kn2: [53, 72], an2: [54, 91] },
    { hd: [50, 13], sh: [50, 24], el: [38, 16], ha: [31, 6], el2: [62, 16], ha2: [69, 6], hp: [50, 48], kn: [41, 67], an: [33, 85], kn2: [59, 67], an2: [67, 85] }] },
  march: { ms: 2000, poses: [S, at(S, { kn: [68, 56], an: [68, 75], el: [60, 40], ha: [62, 50] }), S, at(S, { kn2: [68, 56], an2: [68, 75], el2: [60, 40], ha2: [62, 50] })] },
  squatreach: { ms: 2400, poses: [SQ, at(S, ARMS_UP)] },
  catcow: { ms: 3200, poses: [at(QUAD, { md: [53, 61], hd: [74, 77] }), at(QUAD, { md: [53, 76], hd: [77, 61] })] },
  hipstretch: { ms: 3200, poses: [
    { hd: [48, 38], sh: [48, 49], el: [55, 58], ha: [62, 70], hp: [48, 73], kn: [64, 73], an: [66, 91], kn2: [36, 89], an2: [20, 91] },
    { hd: [50, 40], sh: [51, 51], el: [57, 60], ha: [63, 71], hp: [52, 75], kn: [65, 73], an: [66, 91], kn2: [36, 89], an2: [20, 91] }] },
  child: { ms: 3400, poses: [QUAD, { hd: [64, 88], sh: [56, 86], el: [70, 88], ha: [82, 90], hp: [28, 84], kn: [40, 89], an: [24, 91] }] },
  downdog: { ms: 3000, poses: [PLANK_HI, { hp: [50, 52], sh: [68, 73], hd: [71, 81], el: [70, 82], ha: [72, 90], kn: [40, 72], an: [30, 91] }] },
}

const full = (p: Pose): Required<Pose> => ({
  ...p, el2: p.el2 ?? p.el, ha2: p.ha2 ?? p.ha, kn2: p.kn2 ?? p.kn, an2: p.an2 ?? p.an,
  md: p.md ?? [(p.sh[0] + p.hp[0]) / 2, (p.sh[1] + p.hp[1]) / 2],
})
const mix = (a: Required<Pose>, b: Required<Pose>, t: number) =>
  Object.fromEntries((Object.keys(a) as (keyof Pose)[]).map(k => [k, [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t]])) as Required<Pose>

const PROPS: Record<Prop, string> = {
  wall: 'M33 20V91',
  bench: 'M10 81H62M18 81V91M54 81V91',
  seat: 'M30 67H58M32 40V67M44 67V91',
  box: 'M58 76H82V91M58 76V91',
  chair: 'M22 63H42M24 63V91M40 63V91M22 63V40',
  bike: 'M42 59L50 78L68 53M50 78A5 5 0 1 0 50.01 78',
}

function draw(svg: SVGSVGElement, p: Required<Pose>) {
  const q = (id: string) => svg.querySelector<SVGElement>(`[data-k="${id}"]`)!
  const L = (a: Pt, b: Pt, c?: Pt) => `M${a[0]} ${a[1]}L${b[0]} ${b[1]}${c ? `L${c[0]} ${c[1]}` : ''}`
  q('arm2').setAttribute('d', L(p.sh, p.el2, p.ha2))
  q('leg2').setAttribute('d', L(p.hp, p.kn2, p.an2))
  q('body').setAttribute('d', `M${p.sh[0]} ${p.sh[1]}Q${2 * p.md[0] - (p.sh[0] + p.hp[0]) / 2} ${2 * p.md[1] - (p.sh[1] + p.hp[1]) / 2} ${p.hp[0]} ${p.hp[1]}`)
  q('neck').setAttribute('d', L(p.sh, p.hd))
  q('leg').setAttribute('d', L(p.hp, p.kn, p.an))
  q('arm').setAttribute('d', L(p.sh, p.el, p.ha))
  const h = q('head')
  h.setAttribute('cx', String(p.hd[0])); h.setAttribute('cy', String(p.hd[1]))
}

export function ExerciseFigure({ motion, size = 76 }: { motion: Motion; size?: number }) {
  const ref = useRef<SVGSVGElement>(null)
  const def = M[motion]
  useEffect(() => {
    const svg = ref.current
    if (!svg) return
    const poses = def.poses.map(full)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) { draw(svg, poses[Math.min(1, poses.length - 1)]); return }
    const seg = def.ms / poses.length
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = (now - start) / seg
      const i = Math.floor(t) % poses.length
      const f = t % 1
      // hold briefly at each pose, then ease to the next
      const e = f < 0.15 ? 0 : (1 - Math.cos(Math.PI * Math.min(1, (f - 0.15) / 0.85))) / 2
      draw(svg, mix(poses[i], poses[(i + 1) % poses.length], e))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [def])

  return (
    <svg ref={ref} className="ex-fig" viewBox="-4 -4 108 100" width={size} height={size * 100 / 108} aria-hidden>
      <path d="M-2 92H102" className="ex-floor" />
      {def.prop && <path d={PROPS[def.prop]} className="ex-prop" />}
      <path data-k="arm2" className="ex-limb back" />
      <path data-k="leg2" className="ex-limb back" />
      <path data-k="body" className="ex-limb" />
      <path data-k="neck" className="ex-limb" />
      <path data-k="leg" className="ex-limb" />
      <path data-k="arm" className="ex-limb" />
      <circle data-k="head" r="6.5" className="ex-head" />
    </svg>
  )
}
