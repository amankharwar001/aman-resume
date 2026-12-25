import * as T from "three";
import { H, LIFT, SEATS, type createBuilding } from "./building";
import { loadMoves, loadPerson, reach, type Person, type Pose } from "./people";

type House = Awaited<ReturnType<typeof createBuilding>>;
type Spot = { x: number; z: number; level: number; yaw: number };
const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b);
const floor = (level: number) => level * H + 0.17;
const UP = new T.Vector3(0, 1, 0);
const STRIDE = 1.214, STEP_TIME = 1.2; // metres and seconds of one recorded walking cycle

// Distances he walks. Every path ends where the next action begins.
const path = (level: number, ...points: [number, number][]) => ({ level, curve: new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)), false, "centripetal") });
const toChair = path(2, [2.3, 0.9], [1.5, -0.3], [0.95, -0.76], [0.53, -0.8]);
const toLift = path(2, [0.394, -0.965], [1.3, -0.75], [2.6, 0.1], [3.5, 1.1], [LIFT.x, LIFT.z]);
const toRacks = path(1, [LIFT.x, LIFT.z], [3.5, 1.25], [2.3, 1.45], [0.8, 1.2], [0.3, 0.2], [0.32, -0.75]);
const fromRacks = path(1, [0.32, -0.75], [0.3, 0.2], [0.8, 1.2], [2.3, 1.45], [3.5, 1.25], [LIFT.x, LIFT.z]);
const toBench = path(0, [LIFT.x, LIFT.z], [3.5, 1.2], [2.4, 0.1], [1.5, -0.72], [0.05, -0.8]);
const toDesk = path(0, [0.05, -0.8], [-1.2, -0.95], [-2.3, -0.65], [-2.92, -0.1], [SEATS.deploy.x, 0.4]);

/** Brings the people in. `rooms` are the reflections of each floor, lowest first. */
export async function createTeam(house: House, rooms: T.Texture[], outside: T.Texture, manager: T.LoadingManager) {
  const moves = await loadMoves();
  const [aman, dev, lead, design, data, ops] = await Promise.all(["aman", "dev", "lead", "design", "data", "ops"].map((n) => loadPerson(n, moves, manager)));
  const root = new T.Group();
  for (const p of [aman, dev, lead, design, data, ops]) root.add(p.root);
  const hipBone = moves.bones.indexOf("Bip01") * 4;
  const fingers = moves.bones.map((b, i) => (/Finger|Hand/.test(b) ? i * 4 : -1)).filter((i) => i >= 0);

  const now = moves.pose(), next = moves.pose(), spare = moves.pose();
  const turn = new T.Quaternion(), own = new T.Quaternion(), v = new T.Vector3(), w = new T.Vector3();
  /** Turns a recorded pose into one standing at a place in the building, so that any two can be blended. */
  const put = (p: Pose, x: number, y: number, z: number, yaw: number) => {
    turn.setFromAxisAngle(UP, yaw);
    own.fromArray(p.turns, hipBone).premultiply(turn).toArray(p.turns, hipBone);
    p.hips.applyQuaternion(turn).add(v.set(x, y, z).multiplyScalar(100));
    return p;
  };
  const still = (p: Pose, clip: string, clock: number, s: Spot) => put(moves.read(clip, clock, p, true), s.x, floor(s.level), s.z, s.yaw);
  const seated = (p: Pose, clip: string, clock: number, s: Spot) => {
    still(p, clip, clock, s);
    moves.read("m_idle_neutral_01", 0, spare);
    for (const i of fingers) for (let k = 0; k < 4; k++) p.turns[i + k] = spare.turns[i + k]; // open hands
    return p;
  };
  const light = (p: Person, level: number) => {
    if (p.root.userData.level === level) return;
    p.root.userData.level = level;
    p.materials.forEach((m) => { m.envMap = rooms[level] ?? outside; m.envMapIntensity = 1; });
  };

  /* ---------- hands on a keyboard ---------- */
  const f1 = new T.Vector3(), f2 = new T.Vector3(), f3 = new T.Vector3(), base = new T.Matrix4(), want = new T.Matrix4(), parent = new T.Quaternion();
  const basis = (m: T.Matrix4, ahead: T.Vector3, side: T.Vector3) => {
    ahead.normalize();
    side.addScaledVector(ahead, -side.dot(ahead)).normalize();
    return m.makeBasis(ahead, side, w.crossVectors(ahead, side));
  };
  const type = (p: Person, s: Spot, clock: number, share: number, seed = 0) => {
    if (share <= 0) return;
    const ahead = v.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)).clone(), right = new T.Vector3(-Math.cos(s.yaw), 0, Math.sin(s.yaw));
    p.root.updateMatrixWorld(true);
    for (const side of ["R", "L"] as const) {
      const sign = side === "R" ? 1 : -1, busy = Math.max(0, Math.sin(clock * 0.9 + seed)) > 0.08 ? 1 : 0.15;
      const hand = p.bone(`${side}_Hand`);
      const goal = new T.Vector3(s.x, floor(s.level) + 0.822 + Math.sin(clock * 11 + sign + seed) * 0.003 * busy, s.z)
        .addScaledVector(ahead, 0.365 + Math.sin(clock * 1.7 + sign) * 0.006).addScaledVector(right, sign * 0.105 + Math.sin(clock * 2.3 + sign * 2 + seed) * 0.014 * busy);
      reach(p.bone(`${side}_UpperArm`), p.bone(`${side}_Forearm`), hand, goal, share);
      // palm down, fingers forward and slightly inward
      const wrist = hand.getWorldPosition(f3);
      const point = p.bone(`${side}_Finger2`).getWorldPosition(f1).sub(wrist).clone();
      const across = p.bone(`${side}_Finger4`).getWorldPosition(f2).sub(p.bone(`${side}_Finger1`).getWorldPosition(new T.Vector3())).clone();
      basis(base, point, across);
      basis(want, ahead.clone().addScaledVector(right, -sign * 0.22).addScaledVector(UP, -0.16), right.clone().multiplyScalar(sign));
      turn.setFromRotationMatrix(want.multiply(base.transpose()));
      hand.getWorldQuaternion(own).premultiply(turn);
      hand.parent!.getWorldQuaternion(parent).invert();
      hand.quaternion.slerp(parent.multiply(own), share);
      hand.updateWorldMatrix(false, true);
      for (let n = 1; n <= 4; n++) {
        const tap = Math.max(0, Math.sin(clock * (8.3 + n * 1.7) + n * 2.1 + sign * 1.3 + seed)) ** 3 * busy;
        const joint = p.bone(`${side}_Finger${n}`), axis = right.clone().applyQuaternion(joint.parent!.getWorldQuaternion(parent).invert());
        joint.quaternion.premultiply(turn.setFromAxisAngle(axis, -(0.3 + tap * 0.24) * share));
      }
    }
  };

  /* ---------- Aman, moment by moment ---------- */
  const at = new T.Vector3(), heading = new T.Vector3();
  let way = 1, last = 0, pace = 0;
  const walk = (out: Pose, route: ReturnType<typeof path>, share: number, clock: number, from: number, to: number) => {
    const length = route.curve.getLength(), u = T.MathUtils.clamp(share, 0, 1), eased = u * u * (3 - 2 * u) * 0.35 + u * 0.65, gone = eased * length;
    route.curve.getPointAt(eased, at);
    route.curve.getTangentAt(eased, heading);
    let yaw = Math.atan2(heading.x, heading.z);
    const near = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    yaw = near(yaw, from, 1 - smooth(0, 0.35, gone));
    yaw = near(yaw, to, smooth(length - 0.45, length, gone));
    yaw += (Math.PI * (1 - way)) / 2; // scrolling back: he turns round instead of walking backwards
    const y = floor(route.level);
    put(moves.read("m_idle_neutral_01", clock, out, true), at.x, y, at.z, yaw);
    const step = (((way * gone) / STRIDE) % 1 + 1) % 1;
    moves.read("m_walk_neutral_01", step * STEP_TIME, next);
    next.hips.z -= step * STRIDE * 100;
    put(next, at.x, y, at.z, yaw);
    return moves.blend(out, next, Math.min(smooth(0, 0.25, gone), smooth(0, 0.25, length - gone)) * Math.min(1, pace * 6));
  };
  const facing = { lift: Math.PI, racks: 1.05, bench: 0.12 };
  const sitDown = (out: Pose, seat: Spot, share: number) => {
    const yaw = seat.yaw + Math.PI / 2, reachOut = 0.6493;
    return put(moves.read("m_sit_down_table_left", share * moves.seconds("m_sit_down_table_left"), out), seat.x - Math.sin(yaw) * reachOut, floor(seat.level), seat.z - Math.cos(yaw) * reachOut, yaw);
  };
  const chairHand = new T.Vector3();
  /** Rolls the chair out from under the desk, then in again once he sits. */
  const rollChair = (chair: T.Object3D, seat: Spot, out: number, askew: number) => {
    const push = 0.3 * (1 - out);
    chair.position.x = seat.x + Math.sin(seat.yaw) * push;
    chair.position.z = seat.z + Math.cos(seat.yaw) * push;
    chair.rotation.y = seat.yaw - Math.PI + askew;
  };

  const act = (t: number, clock: number) => {
    let level = 2, typing = 0, seat: Spot = SEATS.aman, grip = 0, chair = house.chairs.aman, touch = 0;
    let liftAt = 2;
    const seatA = SEATS.aman, seatD = SEATS.deploy;
    if (t < 0.4) still(now, "m_idle_neutral_01", clock, { level: 2, x: 2.3, z: 0.9, yaw: -0.5 });
    else if (t < 0.62) walk(now, toChair, (t - 0.4) / 0.22, clock, -0.5, -Math.PI / 2);
    else if (t < 0.7) { still(now, "m_idle_neutral_01", clock, { ...seatA, x: 0.53, yaw: -Math.PI / 2 }); grip = smooth(0.62, 0.64, t) * (1 - smooth(0.68, 0.7, t)); }
    else if (t < 2.08) {
      sitDown(now, seatA, (t - 0.7) / 0.24);
      if (t > 0.9) moves.blend(now, seated(next, "m_sit_table_idle_neutral_01", clock, seatA), smooth(0.9, 0.95, t));
      typing = smooth(0.94, 0.99, t) * (1 - smooth(2.03, 2.07, t));
    } else if (t < 2.28) {
      put(moves.read("m_sit_stand_up_table_right", ((t - 2.08) / 0.2) * moves.seconds("m_sit_stand_up_table_right"), now), seatA.x, floor(2), seatA.z, seatA.yaw);
      if (t < 2.11) { seated(next, "m_sit_table_idle_neutral_01", clock, seatA); moves.blend(now, next, 1 - smooth(2.08, 2.11, t)); }
    } else if (t < 2.52) walk(now, toLift, (t - 2.28) / 0.24, clock, Math.PI / 2, facing.lift);
    else if (t < 2.72) {
      liftAt = 2 - smooth(2.54, 2.7, t); level = liftAt > 1.5 ? 2 : 1;
      still(now, "m_idle_neutral_01", clock, { level: 0, x: LIFT.x, z: LIFT.z, yaw: facing.lift }); now.hips.y += liftAt * H * 100;
    } else if (t < 2.94) { level = 1; liftAt = 1; walk(now, toRacks, (t - 2.72) / 0.22, clock, facing.lift, facing.racks); }
    else if (t < 3.1) {
      level = 1; liftAt = 1;
      still(now, "m_idle_look_around_03", clock, { level: 1, x: 0.32, z: -0.75, yaw: facing.racks });
      touch = smooth(2.94, 2.98, t) * (1 - smooth(3.06, 3.1, t));
    } else if (t < 3.34) { level = 1; liftAt = 1; walk(now, fromRacks, (t - 3.1) / 0.24, clock, facing.racks, facing.lift); }
    else if (t < 3.54) {
      liftAt = 1 - smooth(3.36, 3.52, t); level = liftAt > 0.5 ? 1 : 0;
      still(now, "m_idle_neutral_01", clock, { level: 0, x: LIFT.x, z: LIFT.z, yaw: facing.lift }); now.hips.y += liftAt * H * 100;
    } else if (t < 3.84) { level = 0; liftAt = 0; walk(now, toBench, (t - 3.54) / 0.3, clock, facing.lift, facing.bench); }
    else if (t < 4.2) {
      level = 0; liftAt = 0;
      const spot = { level: 0, x: 0.05, z: -0.8, yaw: facing.bench };
      still(now, "m_idle_neutral_01", clock, spot);
      moves.blend(now, still(next, "m_gestic_talk_neutral_01", clock, spot), smooth(3.84, 3.9, t) * (1 - smooth(4.14, 4.2, t)));
    } else if (t < 4.52) { level = 0; liftAt = 0; walk(now, toDesk, (t - 4.2) / 0.32, clock, facing.bench, 0); }
    else if (t < 6.3) {
      level = 0; liftAt = 0; seat = seatD; chair = house.chairs.deploy;
      if (t < 4.6) { still(now, "m_idle_neutral_01", clock, { ...seatD, z: 0.4, yaw: 0 }); grip = smooth(4.52, 4.54, t) * (1 - smooth(4.58, 4.6, t)); }
      else {
        sitDown(now, seatD, (t - 4.6) / 0.26);
        if (t > 4.82) moves.blend(now, seated(next, "m_sit_table_idle_neutral_01", clock, seatD), smooth(4.82, 4.87, t));
        typing = smooth(4.86, 4.91, t);
      }
    } else { level = 3; still(now, "m_idle_neutral_01", clock, { level: 0, x: -1.5, z: 5.3, yaw: -0.5 }); now.hips.y -= 28; }

    rollChair(house.chairs.aman, seatA, smooth(0.63, 0.69, t), smooth(2.12, 2.24, t) * -0.7);
    rollChair(house.chairs.deploy, seatD, smooth(4.53, 4.59, t), 0);
    house.lift.position.y = liftAt * H + 0.15;

    aman.wear(now, true);
    light(aman, level);
    aman.root.updateMatrixWorld(true);
    if (grip > 0) {
      chairHand.set(0.12, 1.06, 0.34).applyAxisAngle(UP, chair.rotation.y).add(chair.position).setY(floor(seat.level) + 1.06);
      reach(aman.bone("L_UpperArm"), aman.bone("L_Forearm"), aman.bone("L_Hand"), chairHand, grip);
    }
    if (touch > 0) reach(aman.bone("L_UpperArm"), aman.bone("L_Forearm"), aman.bone("L_Hand"), w.set(0.8, floor(1) + 1.32 + Math.sin(clock * 0.8) * 0.05, -0.8).clone(), touch);
    type(aman, seat, clock, typing);
    return level;
  };

  /* ---------- the people he works with ---------- */
  const others = (t: number, clock: number) => {
    const late = t > 3.6 && t < 6.3; // two of them come down to help with the launch
    const upstairs = t < 2.65 || t > 6.3;
    const show = (p: Person, on: boolean) => { p.root.visible = on; return on; };
    if (show(dev, upstairs)) {
      dev.wear(seated(now, "m_sit_table_idle_neutral_01", clock + 3, SEATS.team), true); light(dev, 2); type(dev, SEATS.team, clock + 5, 1, 2);
    }
    if (show(lead, upstairs || late)) {
      const s = late ? { level: 0, x: -4.02, z: -0.3, yaw: 0.6 } : { level: 2, x: 2.35, z: -1.05, yaw: 1.75 };
      lead.wear(still(now, late ? "m_gestic_listen_neutral_01" : "m_gestic_talk_neutral_01", clock + 2, s), true); light(lead, s.level);
    }
    if (show(design, upstairs)) { design.wear(still(now, "f_documentfile_idle", clock, { level: 2, x: 3.25, z: -1.2, yaw: -1.5 }), true); light(design, 2); }
    if (show(ops, t > 2.4 && t < 3.6)) { ops.wear(still(now, "m_idle_look_around_03", clock + 4, { level: 1, x: -0.42, z: -1.35, yaw: -1.9 }), true); light(ops, 1); }
    if (show(data, late || t > 3.4 && t < 6.3)) { data.wear(still(now, "f_idle_neutral_01", clock, { level: 0, x: 0.86, z: -1.42, yaw: -0.65 }), true); light(data, 0); }
  };

  return {
    root,
    /** Everyone's place at one moment of the scroll. Returns the floor Aman is on. */
    tick(t: number, clock: number, dt: number) {
      const speed = dt > 0 ? (t - last) / dt : 0;
      last = t;
      pace = T.MathUtils.damp(pace, Math.abs(speed), 5, dt);
      if (Math.abs(speed) > 0.01) way = T.MathUtils.damp(way, Math.sign(speed), 7, dt);
      others(t, clock);
      return act(t, clock);
    },
    head: (out: T.Vector3) => aman.bone("Head").getWorldPosition(out),
  };
}
