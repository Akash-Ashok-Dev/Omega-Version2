import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

type Vec3 = [number, number, number];
type Pose = { p: Vec3; r?: Vec3; s?: Vec3 };
type ProgressRef = { current: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (a: number, b: number, value: number) => {
  const t = clamp01((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOut = (value: number) =>
  value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;

type Mats = ReturnType<typeof buildMaterials>;

function buildMaterials() {
  return {
    yellow: new THREE.MeshStandardMaterial({
      color: "#ffc400",
      metalness: 0.62,
      roughness: 0.3,
      envMapIntensity: 1.35,
    }),
    yellowDark: new THREE.MeshStandardMaterial({
      color: "#d89700",
      metalness: 0.7,
      roughness: 0.36,
      envMapIntensity: 1.1,
    }),
    black: new THREE.MeshStandardMaterial({
      color: "#101216",
      metalness: 0.68,
      roughness: 0.42,
      envMapIntensity: 0.9,
    }),
    carbon: new THREE.MeshStandardMaterial({
      color: "#1b1e24",
      metalness: 0.5,
      roughness: 0.62,
      envMapIntensity: 0.7,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: "#171a1f",
      metalness: 0.58,
      roughness: 0.5,
      envMapIntensity: 0.75,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#8e97a3",
      metalness: 1,
      roughness: 0.3,
      envMapIntensity: 1.3,
    }),
    tire: new THREE.MeshStandardMaterial({
      color: "#0a0b0d",
      metalness: 0.12,
      roughness: 0.92,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: "#05080d",
      metalness: 0.94,
      roughness: 0.08,
      envMapIntensity: 2.4,
    }),
    eye: new THREE.MeshStandardMaterial({
      color: "#06131f",
      emissive: new THREE.Color("#57b6ff"),
      emissiveIntensity: 5,
      toneMapped: false,
    }),
    headlight: new THREE.MeshStandardMaterial({
      color: "#3a2a08",
      emissive: new THREE.Color("#fff2bf"),
      emissiveIntensity: 6,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
    taillight: new THREE.MeshStandardMaterial({
      color: "#2c0503",
      emissive: new THREE.Color("#ff2c14"),
      emissiveIntensity: 4,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
    grille: new THREE.MeshStandardMaterial({
      color: "#08090b",
      metalness: 0.8,
      roughness: 0.34,
      transparent: true,
      opacity: 0,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: "#d9dde3",
      metalness: 1,
      roughness: 0.18,
      envMapIntensity: 1.6,
    }),
    glow: new THREE.MeshBasicMaterial({
      color: "#ffb300",
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
    spark: new THREE.PointsMaterial({
      color: "#ffd273",
      size: 0.055,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  };
}

type SceneContextValue = {
  progress: ProgressRef;
  mats: Mats;
  still: boolean;
};

const SceneContext = createContext<SceneContextValue | null>(null);

function useSceneContext() {
  const value = useContext(SceneContext);
  if (!value) throw new Error("Transformer scene used outside its provider");
  return value;
}

/* ------------------------------------------------------------------ */
/* building blocks                                                     */
/* ------------------------------------------------------------------ */

type BoxProps = {
  size: Vec3;
  mat: THREE.Material;
  radius?: number;
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
};

function RBox({ size, mat, radius = 0.03, position, rotation, scale }: BoxProps) {
  const [width, height, depth] = size;
  const geometry = useMemo(() => {
    const smallest = Math.min(width, height, depth);
    const safeRadius = Math.max(
      0.004,
      Math.min(radius, smallest * 0.48),
    );
    return new RoundedBoxGeometry(width, height, depth, 2, safeRadius);
  }, [width, height, depth, radius]);

  return (
    <mesh
      geometry={geometry}
      material={mat}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

type CylProps = {
  radiusTop: number;
  radiusBottom?: number;
  height: number;
  mat: THREE.Material;
  position?: Vec3;
  rotation?: Vec3;
  segments?: number;
};

function Cyl({
  radiusTop,
  radiusBottom = radiusTop,
  height,
  mat,
  position,
  rotation,
  segments = 20,
}: CylProps) {
  const geometry = useMemo(
    () =>
      new THREE.CylinderGeometry(
        radiusTop,
        radiusBottom,
        height,
        segments,
        1,
        false,
      ),
    [radiusTop, radiusBottom, height, segments],
  );

  return (
    <mesh
      geometry={geometry}
      material={mat}
      position={position}
      rotation={rotation}
    />
  );
}

function preparePose(pose: Pose) {
  return {
    position: new THREE.Vector3(...pose.p),
    quaternion: new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...(pose.r ?? [0, 0, 0])),
    ),
    scale: new THREE.Vector3(...(pose.s ?? [1, 1, 1])),
  };
}

type MorphProps = {
  robot: Pose;
  car: Pose;
  from?: number;
  to?: number;
  enabled?: boolean;
  children: ReactNode;
};

/**
 * A part with a pose in robot form and a pose in vehicle form. The pose is
 * interpolated from the shared scroll progress every frame. No React state is
 * touched here, which keeps the scroll completely jank-free.
 */
function Morph({
  robot,
  car,
  from = 0.16,
  to = 0.82,
  enabled = true,
  children,
}: MorphProps) {
  const group = useRef<THREE.Group>(null);
  const { progress } = useSceneContext();
  const fromPose = useMemo(() => preparePose(robot), [robot]);
  const toPose = useMemo(() => preparePose(car), [car]);

  useFrame(() => {
    const node = group.current;
    if (!node) return;
    const t = enabled
      ? easeInOut(clamp01((progress.current - from) / (to - from)))
      : 0;
    node.position.lerpVectors(fromPose.position, toPose.position, t);
    node.quaternion.slerpQuaternions(
      fromPose.quaternion,
      toPose.quaternion,
      t,
    );
    node.scale.lerpVectors(fromPose.scale, toPose.scale, t);
  });

  return <group ref={group}>{children}</group>;
}

/* ------------------------------------------------------------------ */
/* wheels                                                              */
/* ------------------------------------------------------------------ */

function WheelBody({ mats, spinFactor = 1 }: { mats: Mats; spinFactor?: number }) {
  const { still } = useSceneContext();
  const spin = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!spin.current || still) return;
    spin.current.rotation.x += delta * 1.4 * spinFactor;
  });

  const tireGeometry = useMemo(
    () => new THREE.CylinderGeometry(0.4, 0.4, 0.3, 28, 1),
    [],
  );
  const rimGeometry = useMemo(
    () => new THREE.CylinderGeometry(0.255, 0.255, 0.318, 24, 1),
    [],
  );
  const hubGeometry = useMemo(
    () => new THREE.CylinderGeometry(0.09, 0.09, 0.34, 16, 1),
    [],
  );

  return (
    <group ref={spin}>
      <mesh
        geometry={tireGeometry}
        material={mats.tire}
        rotation={[0, 0, Math.PI / 2]}
      />
      <mesh
        geometry={rimGeometry}
        material={mats.steel}
        rotation={[0, 0, Math.PI / 2]}
      />
      <mesh
        geometry={hubGeometry}
        material={mats.chrome}
        rotation={[0, 0, Math.PI / 2]}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          material={mats.carbon}
          position={[0, 0, 0]}
          rotation={[(i / 5) * Math.PI * 2, 0, 0]}
        >
          <boxGeometry args={[0.322, 0.36, 0.07]} />
        </mesh>
      ))}
      <mesh material={mats.chrome} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.265, 0.265, 0.02, 24, 1]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* robot limbs                                                         */
/* ------------------------------------------------------------------ */

function Arm({
  side,
  mats,
  wave,
}: {
  side: 1 | -1;
  mats: Mats;
  wave: boolean;
}) {
  const { progress, still } = useSceneContext();
  const shoulder = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const elbow = useRef<THREE.Group>(null);
  const wrist = useRef<THREE.Group>(null);

  const from = useMemo(
    () =>
      preparePose({
        p: [side * 0.82, 2.76, 0],
        r: [0, 0, 0],
      }),
    [side],
  );
  const to = useMemo(
    () =>
      preparePose({
        p: [side * 0.58, 0.9, -0.16],
        r: [-1.4, side * 0.14, side * 0.22],
        s: [0.8, 0.8, 0.8],
      }),
    [side],
  );

  useFrame((state) => {
    const t = easeInOut(clamp01((progress.current - 0.14) / 0.3));
    const idle = 1 - smoothstep(0.06, 0.16, progress.current);
    // Retract the arm into the chassis as the shell closes.
    const retract = 1 - smoothstep(0.52, 0.64, progress.current);

    if (shoulder.current) {
      shoulder.current.position.lerpVectors(from.position, to.position, t);
      shoulder.current.quaternion.slerpQuaternions(
        from.quaternion,
        to.quaternion,
        t,
      );
      shoulder.current.scale.setScalar((1 - t * 0.2) * retract);
      shoulder.current.visible = retract > 0.01;
    }

    if (upper.current) {
      const time = state.clock.elapsedTime;
      const osc = Math.sin(time * 3.1) * 0.14;
      const base = wave && !still ? 2.08 * idle : 0;
      upper.current.rotation.z =
        side * (base + (wave && !still ? osc * idle : 0)) * (1 - t);
      upper.current.rotation.x = -0.06 * (1 - t);
    }

    if (elbow.current) {
      const time = state.clock.elapsedTime;
      elbow.current.rotation.x = -0.18 * (1 - t) + t * 1.85;
      elbow.current.rotation.z =
        wave && !still
          ? side * (0.45 + Math.sin(time * 3.1 + 0.8) * 0.28) * idle
          : 0;
    }

    if (wrist.current) {
      const time = state.clock.elapsedTime;
      wrist.current.rotation.z =
        wave && !still ? side * Math.sin(time * 3.1 + 1.5) * 0.24 * idle : 0;
      wrist.current.rotation.x = -0.1 + t * 0.6;
    }
  });

  return (
    <group ref={shoulder}>
      <group ref={upper}>
        {/* shoulder joint */}
        <Cyl
          radiusTop={0.17}
          height={0.26}
          mat={mats.carbon}
          position={[side * 0.05, 0, 0]}
          rotation={[0, 0, Math.PI / 2]}
        />
        {/* upper arm */}
        <RBox
          size={[0.24, 0.58, 0.28]}
          mat={mats.black}
          radius={0.06}
          position={[0, -0.3, 0]}
        />
        <RBox
          size={[0.12, 0.44, 0.3]}
          mat={mats.yellow}
          radius={0.04}
          position={[side * 0.09, -0.29, 0]}
        />

        <group ref={elbow} position={[0, -0.6, 0]}>
          <Cyl
            radiusTop={0.14}
            height={0.28}
            mat={mats.steel}
            rotation={[0, 0, Math.PI / 2]}
          />
          {/* forearm */}
          <RBox
            size={[0.31, 0.6, 0.36]}
            mat={mats.yellow}
            radius={0.07}
            position={[0, -0.32, 0.015]}
          />
          <RBox
            size={[0.33, 0.2, 0.38]}
            mat={mats.black}
            radius={0.05}
            position={[0, -0.08, 0.01]}
          />
          <RBox
            size={[0.05, 0.32, 0.08]}
            mat={mats.black}
            radius={0.02}
            position={[0, -0.34, 0.2]}
          />
          {/* wrist + hand */}
          <group ref={wrist} position={[0, -0.6, 0.02]}>
            <Cyl
              radiusTop={0.1}
              height={0.16}
              mat={mats.carbon}
              rotation={[0, 0, Math.PI / 2]}
            />
            <RBox
              size={[0.2, 0.24, 0.16]}
              mat={mats.black}
              radius={0.03}
              position={[0, -0.13, 0]}
            />
            {[-0.06, 0, 0.06].map((offset) => (
              <RBox
                key={offset}
                size={[0.045, 0.16, 0.05]}
                mat={mats.steel}
                radius={0.014}
                position={[offset, -0.28, 0.01]}
              />
            ))}
            <RBox
              size={[0.05, 0.12, 0.06]}
              mat={mats.steel}
              radius={0.014}
              position={[side * 0.1, -0.23, 0.02]}
              rotation={[0, 0, side * 0.6]}
            />
          </group>
        </group>
      </group>
    </group>
  );
}

function Leg({ side, mats }: { side: 1 | -1; mats: Mats }) {
  const { progress } = useSceneContext();
  const hip = useRef<THREE.Group>(null);
  const knee = useRef<THREE.Group>(null);
  const ankle = useRef<THREE.Group>(null);

  const from = useMemo(
    () =>
      preparePose({
        p: [side * 0.34, 1.86, 0],
        r: [0, 0, side * -0.02],
      }),
    [side],
  );
  const to = useMemo(
    () =>
      preparePose({
        // Folded up into the chassis so no foot pokes through the bodywork.
        p: [side * 0.42, 1.32, -0.42],
        r: [-1.5, 0, 0],
        s: [0.72, 0.72, 0.72],
      }),
    [side],
  );

  useFrame(() => {
    const t = easeInOut(clamp01((progress.current - 0.13) / 0.34));
    // Retract the leg into the chassis as the shell closes; this also stops
    // stray pistons poking out under the sills.
    const retract = 1 - smoothstep(0.54, 0.68, progress.current);
    if (hip.current) {
      hip.current.visible = retract > 0.01;
      hip.current.position.lerpVectors(from.position, to.position, t);
      hip.current.quaternion.slerpQuaternions(
        from.quaternion,
        to.quaternion,
        t,
      );
      hip.current.scale.lerpVectors(from.scale, to.scale, t);
      hip.current.scale.multiplyScalar(retract);
    }
    if (knee.current) knee.current.rotation.x = t * 2.15;
    if (ankle.current) ankle.current.rotation.x = t * -1.4;
  });

  return (
    <group ref={hip}>
      {/* hip ball */}
      <mesh material={mats.steel} position={[0, 0, 0]}>
        <sphereGeometry args={[0.16, 18, 14]} />
      </mesh>
      {/* thigh */}
      <RBox
        size={[0.34, 0.66, 0.4]}
        mat={mats.black}
        radius={0.07}
        position={[0, -0.4, 0.01]}
      />
      <RBox
        size={[0.15, 0.44, 0.32]}
        mat={mats.yellowDark}
        radius={0.03}
        position={[side * 0.16, -0.38, 0.04]}
      />
      <group ref={knee} position={[0, -0.75, 0.03]}>
        <Cyl
          radiusTop={0.15}
          height={0.3}
          mat={mats.steel}
          rotation={[0, 0, Math.PI / 2]}
        />
        <RBox
          size={[0.24, 0.2, 0.12]}
          mat={mats.yellow}
          radius={0.035}
          position={[0, -0.015, 0.19]}
        />
        {/* shin */}
        <RBox
          size={[0.3, 0.64, 0.36]}
          mat={mats.black}
          radius={0.07}
          position={[0, -0.4, 0]}
        />
        <RBox
          size={[0.2, 0.4, 0.16]}
          mat={mats.carbon}
          radius={0.04}
          position={[0, -0.43, 0.2]}
        />
        <Cyl
          radiusTop={0.025}
          height={0.4}
          mat={mats.chrome}
          position={[side * 0.12, -0.42, 0.14]}
        />
        <group ref={ankle} position={[0, -0.78, 0.03]}>
          <Cyl
            radiusTop={0.1}
            height={0.24}
            mat={mats.carbon}
            rotation={[0, 0, Math.PI / 2]}
          />
          <RBox
            size={[0.38, 0.2, 0.62]}
            mat={mats.black}
            radius={0.06}
            position={[0, -0.11, 0.12]}
          />
          <RBox
            size={[0.36, 0.1, 0.34]}
            mat={mats.yellow}
            radius={0.04}
            position={[0, -0.06, 0.29]}
          />
        </group>
      </group>
    </group>
  );
}

function Head({ mats }: { mats: Mats }) {
  const { progress, still } = useSceneContext();
  const morph = useRef<THREE.Group>(null);
  const idle = useRef<THREE.Group>(null);

  const from = useMemo(
    () => preparePose({ p: [0, 3.3, 0.02] }),
    [],
  );
  const to = useMemo(
    () =>
      preparePose({
        p: [0, 0.84, 0.24],
        r: [1.3, 0, 0],
        s: [0.42, 0.42, 0.42],
      }),
    [],
  );

  useFrame((state) => {
    const t = easeInOut(clamp01((progress.current - 0.18) / 0.26));
    const alive = 1 - smoothstep(0.05, 0.16, progress.current);

    if (morph.current) {
      morph.current.position.lerpVectors(from.position, to.position, t);
      morph.current.quaternion.slerpQuaternions(
        from.quaternion,
        to.quaternion,
        t,
      );
      morph.current.scale.lerpVectors(from.scale, to.scale, t);
    }

    if (idle.current) {
      const time = state.clock.elapsedTime;
      const sway = still ? 0 : 1;
      idle.current.rotation.y =
        (Math.sin(time * 0.9) * 0.08 + state.pointer.x * 0.16) * alive * sway;
      idle.current.rotation.x =
        (Math.sin(time * 1.3) * 0.02 - state.pointer.y * 0.05) * alive * sway;
      idle.current.position.y = still
        ? t * -0.05
        : Math.sin(time * 1.1) * 0.01 * alive + t * -0.05;
    }
  });

  return (
    <group ref={morph}>
      <group ref={idle} scale={1.06}>
        {/* neck */}
        <Cyl
          radiusTop={0.12}
          height={0.26}
          mat={mats.carbon}
          position={[0, -0.17, 0]}
        />
        <Cyl
          radiusTop={0.16}
          height={0.12}
          mat={mats.steel}
          position={[0, -0.03, 0]}
        />
        {/* skull / black face mass */}
        <RBox
          size={[0.44, 0.44, 0.42]}
          mat={mats.black}
          radius={0.14}
          position={[0, 0.21, 0.02]}
        />
        {/* helmet dome */}
        <RBox
          size={[0.5, 0.28, 0.46]}
          mat={mats.yellow}
          radius={0.13}
          position={[0, 0.38, -0.01]}
        />
        <RBox
          size={[0.4, 0.16, 0.38]}
          mat={mats.yellow}
          radius={0.1}
          position={[0, 0.52, -0.03]}
        />
        <RBox
          size={[0.3, 0.14, 0.34]}
          mat={mats.yellowDark}
          radius={0.07}
          position={[0, 0.26, -0.18]}
        />
        {/* forehead crest */}
        <RBox
          size={[0.1, 0.16, 0.24]}
          mat={mats.yellow}
          radius={0.03}
          position={[0, 0.51, 0.1]}
        />
        {/* brow */}
        <RBox
          size={[0.34, 0.07, 0.1]}
          mat={mats.yellow}
          radius={0.025}
          position={[0, 0.315, 0.19]}
        />
        <RBox
          size={[0.08, 0.09, 0.12]}
          mat={mats.yellow}
          radius={0.025}
          position={[0, 0.3, 0.235]}
        />
        {/* glowing eye sockets */}
        <RBox
          size={[0.135, 0.088, 0.05]}
          mat={mats.black}
          radius={0.02}
          position={[0.093, 0.238, 0.215]}
          rotation={[0, 0, -0.13]}
        />
        <RBox
          size={[0.135, 0.088, 0.05]}
          mat={mats.black}
          radius={0.02}
          position={[-0.093, 0.238, 0.215]}
          rotation={[0, 0, 0.13]}
        />
        <RBox
          size={[0.108, 0.046, 0.04]}
          mat={mats.eye}
          radius={0.013}
          position={[0.093, 0.24, 0.242]}
          rotation={[0.06, 0, -0.2]}
        />
        <RBox
          size={[0.108, 0.046, 0.04]}
          mat={mats.eye}
          radius={0.013}
          position={[-0.093, 0.24, 0.242]}
          rotation={[0.06, 0, 0.2]}
        />
        {/* nose ridge */}
        <RBox
          size={[0.06, 0.16, 0.09]}
          mat={mats.yellow}
          radius={0.02}
          position={[0, 0.185, 0.225]}
        />
        {/* cheek guards */}
        <RBox
          size={[0.11, 0.24, 0.16]}
          mat={mats.yellow}
          radius={0.035}
          position={[0.205, 0.15, 0.13]}
          rotation={[0, 0.3, 0]}
        />
        <RBox
          size={[0.11, 0.24, 0.16]}
          mat={mats.yellow}
          radius={0.035}
          position={[-0.205, 0.15, 0.13]}
          rotation={[0, -0.3, 0]}
        />
        {/* mouth grille */}
        <RBox
          size={[0.19, 0.07, 0.05]}
          mat={mats.carbon}
          radius={0.018}
          position={[0, 0.085, 0.228]}
        />
        {[-0.04, 0, 0.04].map((offset) => (
          <RBox
            key={offset}
            size={[0.14, 0.012, 0.02]}
            mat={mats.steel}
            radius={0.004}
            position={[0, 0.085 + offset, 0.248]}
          />
        ))}
        {/* chin guard */}
        <RBox
          size={[0.25, 0.1, 0.11]}
          mat={mats.yellow}
          radius={0.03}
          position={[0, 0.005, 0.195]}
        />
        {/* ear discs */}
        {[1, -1].map((side) => (
          <group key={side}>
            <Cyl
              radiusTop={0.125}
              height={0.06}
              mat={mats.yellow}
              position={[side * 0.245, 0.24, 0]}
              rotation={[0, 0, Math.PI / 2]}
            />
            <Cyl
              radiusTop={0.085}
              height={0.068}
              mat={mats.black}
              position={[side * 0.252, 0.24, 0]}
              rotation={[0, 0, Math.PI / 2]}
            />
            <Cyl
              radiusTop={0.04}
              height={0.076}
              mat={mats.chrome}
              position={[side * 0.258, 0.24, 0]}
              rotation={[0, 0, Math.PI / 2]}
            />
          </group>
        ))}
        {/* antennae */}
        {[1, -1].map((side) => (
          <group
            key={side}
            position={[side * 0.14, 0.56, -0.05]}
            rotation={[0, 0, side * -0.22]}
          >
            <Cyl
              radiusTop={0.016}
              height={0.2}
              mat={mats.steel}
              position={[0, 0.09, 0]}
            />
            <mesh material={mats.yellow} position={[0, 0.2, 0]}>
              <sphereGeometry args={[0.032, 12, 10]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* body chassis and robot-only innards                                 */
/* ------------------------------------------------------------------ */

function BodyCore({ mats }: { mats: Mats }) {
  return (
    <Morph
      from={0.18}
      to={0.54}
      robot={{ p: [0, 2.32, 0], s: [0.53, 1.62, 0.148] }}
      car={{ p: [0, 0.74, -0.02] }}
    >
      <RBox
        size={[1.62, 0.48, 3.62]}
        mat={mats.dark}
        radius={0.06}
      />
      {/* subtle side blades so the underbody is not a plain slab */}
      <RBox
        size={[0.08, 0.14, 3.2]}
        mat={mats.yellowDark}
        radius={0.02}
        position={[0.8, 0.12, 0]}
      />
      <RBox
        size={[0.08, 0.14, 3.2]}
        mat={mats.yellowDark}
        radius={0.02}
        position={[-0.8, 0.12, 0]}
      />
    </Morph>
  );
}

function TorsoInnards({ mats }: { mats: Mats }) {
  const robot: Pose = { p: [0, 2.48, 0] };
  const car: Pose = { p: [0, 0.83, 0.2], s: [0.62, 0.4, 0.55] };

  return (
    <>
      <Morph robot={robot} car={car} from={0.16} to={0.5}>
        {/* inner chest frame */}
        <RBox
          size={[0.82, 0.72, 0.44]}
          mat={mats.carbon}
          radius={0.05}
          position={[0, 0, 0]}
        />
        <RBox
          size={[0.5, 0.5, 0.1]}
          mat={mats.black}
          radius={0.03}
          position={[0, 0.02, 0.23]}
        />
        {[-0.22, 0, 0.22].map((y) => (
          <RBox
            key={y}
            size={[0.62, 0.045, 0.06]}
            mat={mats.steel}
            radius={0.01}
            position={[0, y, 0.28]}
          />
        ))}
      </Morph>

      {/* abdomen segments */}
      <Morph
        robot={{ p: [0, 2.02, 0.02] }}
        car={{ p: [0, 0.86, 0.4], s: [0.5, 0.35, 0.4] }}
        from={0.17}
        to={0.52}
      >
        {[0, 0.13, 0.26].map((offset, index) => (
          <RBox
            key={offset}
            size={[0.56 - index * 0.04, 0.09, 0.38]}
            mat={index === 1 ? mats.steel : mats.carbon}
            radius={0.025}
            position={[0, offset, 0]}
          />
        ))}
      </Morph>

      {/* pelvis block */}
      <Morph
        robot={{ p: [0, 1.8, 0] }}
        car={{ p: [0, 0.9, -1.05], s: [0.6, 0.5, 0.65] }}
        from={0.17}
        to={0.52}
      >
        <RBox
          size={[0.78, 0.34, 0.5]}
          mat={mats.black}
          radius={0.06}
        />
        <RBox
          size={[0.16, 0.22, 0.54]}
          mat={mats.yellowDark}
          radius={0.03}
          position={[0.38, 0, 0]}
        />
        <RBox
          size={[0.16, 0.22, 0.54]}
          mat={mats.yellowDark}
          radius={0.03}
          position={[-0.38, 0, 0]}
        />
      </Morph>

      {/* shoulder connector bar */}
      <Morph
        robot={{ p: [0, 2.78, -0.02] }}
        car={{ p: [0, 0.9, 0.6], s: [0.7, 0.4, 0.4] }}
        from={0.17}
        to={0.52}
      >
        <RBox
          size={[1.5, 0.14, 0.2]}
          mat={mats.steel}
          radius={0.035}
        />
      </Morph>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* vehicle shell panels                                                */
/* ------------------------------------------------------------------ */

function createCarBodyGeometry() {
  const shape = new THREE.Shape();

  // Side silhouette, drawn in (length, height) space. Front of the car is +Z.
  shape.moveTo(2.2, 0.46);
  shape.lineTo(2.27, 0.7);
  shape.lineTo(2.23, 0.94);
  shape.quadraticCurveTo(2.02, 1.02, 1.4, 1.045);
  shape.lineTo(0.98, 1.05);
  shape.quadraticCurveTo(0.64, 1.2, 0.38, 1.42);
  shape.lineTo(-0.5, 1.43);
  shape.quadraticCurveTo(-0.84, 1.35, -1.14, 1.1);
  shape.lineTo(-1.95, 1.05);
  shape.quadraticCurveTo(-2.17, 1.02, -2.22, 0.82);
  shape.lineTo(-2.22, 0.46);
  shape.lineTo(-1.86, 0.46);
  // rear wheel arch
  shape.absarc(-1.36, 0.46, 0.5, Math.PI, 0, true);
  shape.lineTo(0.86, 0.46);
  // front wheel arch
  shape.absarc(1.36, 0.46, 0.5, Math.PI, 0, true);
  shape.lineTo(2.2, 0.46);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1.7,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 4,
    steps: 1,
    curveSegments: 20,
  });

  geometry.rotateY(-Math.PI / 2);
  geometry.translate(0.85, 0, 0);

  // Narrow the greenhouse and shave the nose so the body is not a slab.
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const greenhouse = smoothstep(0.96, 1.44, y);
    const nose = smoothstep(1.5, 2.24, z);
    const tail = smoothstep(-1.5, -2.2, z);
    position.setX(
      index,
      x * (1 - greenhouse * 0.17 - nose * 0.035 - tail * 0.02),
    );
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
}

function CarBody({ mats }: { mats: Mats }) {
  const geometry = useMemo(createCarBodyGeometry, []);

  return (
    <Morph
      from={0.18}
      to={0.54}
      robot={{ p: [0, 2.38, 0], s: [0.23, 0.23, 0.23] }}
      car={{ p: [0, 0, 0] }}
    >
      <mesh geometry={geometry} material={mats.yellow} />
      {/* wheel well blockers so you cannot see through the arches */}
      {[1.36, -1.36].map((z) => (
        <RBox
          key={z}
          size={[1.3, 0.42, 0.92]}
          mat={mats.black}
          radius={0.05}
          position={[0, 0.62, z]}
        />
      ))}
    </Morph>
  );
}

function ChestArmor({ mats }: { mats: Mats }) {
  return (
    <>
      {[1, -1].map((side) => (
        <Morph
          key={side}
          robot={{
            p: [side * 0.3, 2.62, 0.36],
            r: [Math.PI / 2 - 0.05, 0, 0],
            s: [0.78, 1, 0.6],
          }}
          car={{
            p: [side * 0.43, 1.12, 1.5],
            r: [0.04, 0, 0],
          }}
          from={0.22}
          to={0.52}
        >
          <RBox
            size={[0.84, 0.09, 1.18]}
            mat={mats.yellow}
            radius={0.035}
          />
          {/* black rally stripe */}
          <RBox
            size={[0.15, 0.012, 1.12]}
            mat={mats.black}
            radius={0.006}
            position={[side * -0.21, 0.052, 0]}
          />
          {/* panel seam */}
          <RBox
            size={[0.02, 0.02, 1.1]}
            mat={mats.carbon}
            radius={0.005}
            position={[side * 0.36, 0.05, 0]}
          />
        </Morph>
      ))}

      {/* the chest window becomes the windshield */}
      <Morph
        robot={{
          p: [0, 2.91, 0.35],
          r: [Math.PI / 2 - 0.22, 0, 0],
          s: [0.52, 1, 0.36],
        }}
        car={{
          p: [0, 1.26, 0.68],
          r: [0.553, 0, 0],
        }}
        from={0.24}
        to={0.54}
      >
        <RBox
          size={[1.36, 0.055, 0.72]}
          mat={mats.glass}
          radius={0.02}
        />
        <RBox
          size={[0.05, 0.02, 0.72]}
          mat={mats.chrome}
          radius={0.008}
          position={[0.67, 0.03, 0]}
        />
        <RBox
          size={[0.05, 0.02, 0.72]}
          mat={mats.chrome}
          radius={0.008}
          position={[-0.67, 0.03, 0]}
        />
      </Morph>
    </>
  );
}

function BackArmor({ mats }: { mats: Mats }) {
  return (
    <>
      {/* backpack becomes the roof */}
      <Morph
        robot={{
          p: [0, 2.62, -0.47],
          r: [-Math.PI / 2 + 0.05, 0, 0],
          s: [0.66, 1, 0.57],
        }}
        car={{ p: [0, 1.475, -0.07] }}
        from={0.3}
        to={0.54}
      >
        <RBox
          size={[1.5, 0.09, 0.94]}
          mat={mats.yellow}
          radius={0.035}
        />
        <RBox
          size={[0.15, 0.012, 0.88]}
          mat={mats.black}
          radius={0.006}
          position={[0.22, 0.052, 0]}
        />
        <RBox
          size={[0.15, 0.012, 0.88]}
          mat={mats.black}
          radius={0.006}
          position={[-0.22, 0.052, 0]}
        />
      </Morph>

      {/* lower back window */}
      <Morph
        robot={{
          p: [0, 2.12, -0.44],
          r: [-Math.PI / 2 + 0.22, 0, 0],
          s: [0.7, 1, 0.52],
        }}
        car={{ p: [0, 1.29, -0.82], r: [-0.47, 0, 0] }}
        from={0.32}
        to={0.56}
      >
        <RBox
          size={[1.3, 0.05, 0.66]}
          mat={mats.glass}
          radius={0.02}
        />
      </Morph>
    </>
  );
}

function WaistArmor({ mats }: { mats: Mats }) {
  return (
    <>
      {/* belt plate becomes the trunk */}
      <Morph
        robot={{
          p: [0, 1.9, 0.27],
          r: [Math.PI / 2 - 0.16, 0, 0],
          s: [0.58, 1, 0.68],
        }}
        car={{ p: [0, 1.0, -1.56], r: [-0.04, 0, 0] }}
        from={0.24}
        to={0.56}
      >
        <RBox
          size={[1.54, 0.1, 0.64]}
          mat={mats.yellow}
          radius={0.035}
        />
        <RBox
          size={[0.14, 0.012, 0.6]}
          mat={mats.black}
          radius={0.006}
          position={[0.22, 0.055, 0]}
        />
        <RBox
          size={[0.14, 0.012, 0.6]}
          mat={mats.black}
          radius={0.006}
          position={[-0.22, 0.055, 0]}
        />
        <RBox
          size={[1.2, 0.035, 0.1]}
          mat={mats.yellowDark}
          radius={0.012}
          position={[0, 0.07, -0.32]}
        />
      </Morph>

      {/* abs plate becomes the nose / front fascia */}
      <Morph
        robot={{
          p: [0, 2.25, 0.3],
          r: [Math.PI / 2, 0, 0],
          s: [0.42, 0.46, 0.7],
        }}
        car={{ p: [0, 0.83, 2.23] }}
        from={0.24}
        to={0.56}
      >
        <RBox
          size={[1.74, 0.42, 0.24]}
          mat={mats.yellow}
          radius={0.06}
        />
        <RBox
          size={[1.42, 0.14, 0.1]}
          mat={mats.black}
          radius={0.03}
          position={[0, -0.08, 0.14]}
        />
      </Morph>

      {/* lower back plate becomes the rear fascia */}
      <Morph
        robot={{
          p: [0, 1.74, -0.31],
          r: [-Math.PI / 2, 0, 0],
          s: [0.45, 0.5, 0.82],
        }}
        car={{ p: [0, 0.83, -2.21] }}
        from={0.24}
        to={0.56}
      >
        <RBox
          size={[1.7, 0.38, 0.22]}
          mat={mats.yellow}
          radius={0.05}
        />
        <RBox
          size={[1.4, 0.12, 0.08]}
          mat={mats.black}
          radius={0.02}
          position={[0, -0.08, -0.13]}
        />
      </Morph>
    </>
  );
}

function SideArmor({ mats }: { mats: Mats }) {
  return (
    <>
      {[1, -1].map((side) => (
        <Morph
          key={`door-${side}`}
          robot={{
            p: [side * 0.53, 1.42, 0.03],
            r: [-Math.PI / 2, 0, 0],
            s: [4, 0.26, 0.33],
          }}
          car={{ p: [side * 0.945, 0.84, -0.1] }}
          from={0.24}
          to={0.54}
        >
          <RBox
            size={[0.1, 0.46, 2.08]}
            mat={mats.yellow}
            radius={0.035}
          />
          <RBox
            size={[0.105, 0.13, 1.6]}
            mat={mats.black}
            radius={0.02}
            position={[0, -0.17, 0.02]}
          />
        </Morph>
      ))}

      {[1, -1].map((side) => (
        <Morph
          key={`rocker-${side}`}
          robot={{
            p: [side * 0.34, 0.66, 0.17],
            r: [-Math.PI / 2, 0, 0],
            s: [3.8, 0.4, 0.3],
          }}
          car={{ p: [side * 0.93, 0.53, 0.02] }}
          from={0.26}
          to={0.56}
        >
          <RBox
            size={[0.09, 0.22, 2.4]}
            mat={mats.carbon}
            radius={0.03}
          />
          <RBox
            size={[0.095, 0.05, 2.3]}
            mat={mats.black}
            radius={0.015}
            position={[0, 0.09, 0]}
          />
        </Morph>
      ))}
    </>
  );
}

function Fenders({ mats }: { mats: Mats }) {
  return (
    <>
      {[1, -1].map((side) => (
        <Morph
          key={`front-fender-${side}`}
          robot={{
            p: [side * 0.82, 2.82, 0.01],
            r: [0.04, 0, side * 0.07],
            s: [1.5, 1.06, 0.44],
          }}
          car={{
            p: [side * 0.72, 0.9, 1.38],
            r: [0, 0, 0],
            s: [0.78, 0.82, 0.78],
          }}
          from={0.26}
          to={0.52}
        >
          <RBox
            size={[0.3, 0.32, 1.16]}
            mat={mats.yellow}
            radius={0.065}
          />
          <RBox
            size={[0.31, 0.12, 0.54]}
            mat={mats.black}
            radius={0.04}
            position={[0, -0.07, 0.12]}
          />
          <RBox
            size={[0.31, 0.1, 0.24]}
            mat={mats.yellowDark}
            radius={0.03}
            position={[0, 0.12, 0.35]}
          />
          {/* black vent detail */}
          <RBox
            size={[0.2, 0.16, 0.04]}
            mat={mats.black}
            radius={0.02}
            position={[0, -0.02, 0.58]}
          />
        </Morph>
      ))}

      {[1, -1].map((side) => (
        <Morph
          key={`rear-fender-${side}`}
          robot={{
            p: [side * 0.57, 1.86, 0.02],
            r: [0, 0, side * 0.09],
            s: [1.0, 0.92, 0.46],
          }}
          car={{
            p: [side * 0.72, 0.9, -1.38],
            r: [0, 0, 0],
            s: [0.78, 0.82, 0.78],
          }}
          from={0.26}
          to={0.52}
        >
          <RBox
            size={[0.3, 0.32, 1.0]}
            mat={mats.yellow}
            radius={0.065}
          />
          <RBox
            size={[0.31, 0.1, 0.4]}
            mat={mats.black}
            radius={0.035}
            position={[0, -0.06, -0.05]}
          />
          <RBox
            size={[0.2, 0.06, 0.18]}
            mat={mats.taillight}
            radius={0.02}
            position={[0, 0.03, -0.5]}
          />
        </Morph>
      ))}
    </>
  );
}

function Wheels({ mats }: { mats: Mats }) {
  const wheels: {
    key: string;
    robot: Pose;
    car: Pose;
    from: number;
    to: number;
  }[] = [
    {
      key: "front-left",
      robot: { p: [0.82, 2.76, -0.3], s: [0.88, 0.88, 0.88] },
      car: { p: [0.9, 0.4, 1.38] },
      from: 0.22,
      to: 0.48,
    },
    {
      key: "front-right",
      robot: { p: [-0.82, 2.76, -0.3], s: [0.88, 0.88, 0.88] },
      car: { p: [-0.9, 0.4, 1.38] },
      from: 0.22,
      to: 0.48,
    },
    {
      key: "rear-left",
      robot: { p: [0.54, 0.64, -0.17], s: [0.88, 0.88, 0.88] },
      car: { p: [0.9, 0.4, -1.38] },
      from: 0.2,
      to: 0.46,
    },
    {
      key: "rear-right",
      robot: { p: [-0.54, 0.64, -0.17], s: [0.88, 0.88, 0.88] },
      car: { p: [-0.9, 0.4, -1.38] },
      from: 0.2,
      to: 0.46,
    },
  ];

  return (
    <>
      {wheels.map((wheel) => (
        <Morph
          key={wheel.key}
          robot={wheel.robot}
          car={wheel.car}
          from={wheel.from}
          to={wheel.to}
        >
          <WheelBody mats={mats} />
        </Morph>
      ))}
    </>
  );
}

function AutobotBadge() {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const badgeRef = useRef<THREE.Mesh>(null);
  const { progress } = useSceneContext();

  useEffect(() => {
    let alive = true;
    const image = new Image();
    image.src = "/Autobots%20Logo.jpg";
    image.onload = () => {
      if (!alive) return;
      const source = document.createElement("canvas");
      source.width = image.naturalWidth;
      source.height = image.naturalHeight;
      const context = source.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, source.width, source.height);
      const data = pixels.data;

      let minX = source.width;
      let minY = source.height;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < source.height; y += 1) {
        for (let x = 0; x < source.width; x += 1) {
          const index = (y * source.width + x) * 4;
          const luminance = Math.max(
            data[index],
            data[index + 1],
            data[index + 2],
          );
          if (luminance > 48) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      const width = Math.max(1, maxX - minX + 1);
      const height = Math.max(1, maxY - minY + 1);
      const output = document.createElement("canvas");
      output.width = width;
      output.height = height;
      const outputContext = output.getContext("2d");
      if (!outputContext) return;
      const imageData = outputContext.createImageData(width, height);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const sourceIndex =
            ((y + minY) * source.width + (x + minX)) * 4;
          const luminance = Math.max(
            data[sourceIndex],
            data[sourceIndex + 1],
            data[sourceIndex + 2],
          );
          const targetIndex = (y * width + x) * 4;
          imageData.data[targetIndex] = 17;
          imageData.data[targetIndex + 1] = 18;
          imageData.data[targetIndex + 2] = 21;
          imageData.data[targetIndex + 3] = Math.min(
            255,
            Math.max(0, (luminance - 38) * 2.2),
          );
        }
      }
      outputContext.putImageData(imageData, 0, 0);

      const nextTexture = new THREE.CanvasTexture(output);
      nextTexture.colorSpace = THREE.SRGBColorSpace;
      nextTexture.anisotropy = 4;
      setTexture(nextTexture);
    };
    return () => {
      alive = false;
    };
  }, []);

  useFrame(() => {
    if (!badgeRef.current) return;
    const material = badgeRef.current.material as THREE.MeshBasicMaterial;
    material.opacity = smoothstep(0.62, 0.8, progress.current) * 0.9;
  });

  if (!texture) return null;

  return (
    <mesh ref={badgeRef} position={[0, 1.172, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.33, 0.3]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0}
        depthWrite={false}
        toneMapped={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

function CarDetails({ mats }: { mats: Mats }) {
  const { progress } = useSceneContext();

  const detailGroup = useRef<THREE.Group>(null);
  const cabinRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const open = smoothstep(0.58, 0.78, progress.current);
    mats.headlight.opacity = open;
    mats.headlight.emissiveIntensity = 2 + open * 7;
    mats.taillight.opacity = smoothstep(0.6, 0.8, progress.current);
    mats.grille.opacity = smoothstep(0.5, 0.72, progress.current);
    if (detailGroup.current) {
      detailGroup.current.visible = progress.current > 0.54;
    }
    if (cabinRef.current) {
      cabinRef.current.visible = progress.current > 0.48;
    }
  });

  return (
    <>
      <group ref={detailGroup} visible={false}>
        {/* grille */}
        <RBox
          size={[1.34, 0.34, 0.04]}
          mat={mats.grille}
          radius={0.02}
          position={[0, 0.83, 2.372]}
        />
        {[-0.24, -0.08, 0.08, 0.24].map((y) => (
          <RBox
            key={y}
            size={[1.18, 0.035, 0.05]}
            mat={mats.steel}
            radius={0.008}
            position={[0, 0.76 + y, 2.39]}
          />
        ))}
        {/* lower intake */}
        <RBox
          size={[1.05, 0.12, 0.05]}
          mat={mats.grille}
          radius={0.02}
          position={[0, 0.64, 2.35]}
        />
        {/* headlights */}
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.56, 0.98, 2.36]}>
            <RBox
              size={[0.42, 0.14, 0.05]}
              mat={mats.grille}
              radius={0.02}
            />
            <RBox
              size={[0.33, 0.05, 0.03]}
              mat={mats.headlight}
              radius={0.012}
              position={[0, 0.018, 0.04]}
            />
            <RBox
              size={[0.26, 0.02, 0.02]}
              mat={mats.steel}
              radius={0.008}
              position={[0, -0.032, 0.04]}
            />
          </group>
        ))}
        {/* fog lights */}
        {[1, -1].map((side) => (
          <Cyl
            key={side}
            radiusTop={0.05}
            height={0.03}
            mat={mats.headlight}
            position={[side * 0.58, 0.61, 2.36]}
            rotation={[Math.PI / 2, 0, 0]}
            segments={20}
          />
        ))}
        {/* front splitter */}
        <RBox
          size={[1.9, 0.055, 0.28]}
          mat={mats.carbon}
          radius={0.02}
          position={[0, 0.48, 2.24]}
        />
        {/* rear diffuser */}
        <RBox
          size={[1.8, 0.1, 0.28]}
          mat={mats.carbon}
          radius={0.025}
          position={[0, 0.5, -2.31]}
        />
        {/* rear spoiler lip */}
        <RBox
          size={[1.5, 0.035, 0.17]}
          mat={mats.yellow}
          radius={0.018}
          position={[0, 1.06, -2.02]}
          rotation={[-0.07, 0, 0]}
        />
        {/* taillights */}
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.58, 0.99, -2.31]}>
            <RBox
              size={[0.44, 0.16, 0.04]}
              mat={mats.grille}
              radius={0.02}
            />
            <RBox
              size={[0.35, 0.07, 0.02]}
              mat={mats.taillight}
              radius={0.014}
              position={[0, 0, -0.032]}
            />
          </group>
        ))}
        {/* wing mirrors */}
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.92, 1.22, 0.42]}>
            <RBox
              size={[0.04, 0.035, 0.16]}
              mat={mats.black}
              radius={0.01}
              position={[side * -0.04, 0, 0]}
            />
            <RBox
              size={[0.16, 0.09, 0.11]}
              mat={mats.yellow}
              radius={0.032}
              position={[side * 0.055, 0.03, 0]}
            />
            <RBox
              size={[0.11, 0.05, 0.02]}
              mat={mats.glass}
              radius={0.008}
              position={[side * 0.045, 0.03, 0.06]}
            />
          </group>
        ))}
        {/* exhaust tips */}
        {[1, -1].map((side) => (
          <Cyl
            key={side}
            radiusTop={0.06}
            height={0.16}
            mat={mats.chrome}
            position={[side * 0.55, 0.46, -2.33]}
            rotation={[Math.PI / 2, 0, 0]}
          />
        ))}
        {/* hood vents */}
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.55, 1.245, 1.92]}>
            <RBox
              size={[0.26, 0.02, 0.05]}
              mat={mats.black}
              radius={0.008}
              position={[0, 0, 0]}
            />
            <RBox
              size={[0.26, 0.02, 0.05]}
              mat={mats.black}
              radius={0.008}
              position={[0, -0.005, -0.09]}
            />
          </group>
        ))}
        {/* door seams */}
        {[1, -1].map((side) => (
          <group key={side}>
            <RBox
              size={[0.012, 0.4, 0.02]}
              mat={mats.carbon}
              radius={0.004}
              position={[side * 0.995, 0.83, 0.86]}
            />
            <RBox
              size={[0.012, 0.4, 0.02]}
              mat={mats.carbon}
              radius={0.004}
              position={[side * 0.995, 0.83, -1.1]}
            />
            <RBox
              size={[0.02, 0.04, 0.16]}
              mat={mats.chrome}
              radius={0.01}
              position={[side * 0.998, 0.96, -0.55]}
            />
          </group>
        ))}
        {/* rear quarter vents */}
        {[1, -1].map((side) => (
          <group key={side} position={[side * 0.916, 1.0, -1.02]}>
            {[0, 1, 2].map((index) => (
              <RBox
                key={index}
                size={[0.02, 0.085, 0.022]}
                mat={mats.carbon}
                radius={0.005}
                position={[0, 0, (index - 1) * 0.055]}
              />
            ))}
          </group>
        ))}
        {/* subtle underglow */}
        <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.0, 3.8]} />
          <meshBasicMaterial
            color="#ffb300"
            transparent
            opacity={0.075 * smoothstep(0.62, 0.85, progress.current)}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      </group>

      <group ref={cabinRef} visible={false}>
        {/* side glass */}
        {[1, -1].map((side) => (
          <group
            key={side}
            position={[side * 0.832, 1.275, -0.08]}
            rotation={[0, 0, side * 0.28]}
          >
            <RBox
              size={[0.018, 0.32, 0.94]}
              mat={mats.glass}
              radius={0.008}
            />
            <RBox
              size={[0.03, 0.035, 0.98]}
              mat={mats.black}
              radius={0.008}
              position={[0, 0.168, 0]}
            />
            <RBox
              size={[0.026, 0.026, 0.96]}
              mat={mats.black}
              radius={0.008}
              position={[side * 0.02, -0.162, 0.04]}
            />
          </group>
        ))}
        {/* b-pillars */}
        {[1, -1].map((side) => (
          <RBox
            key={side}
            size={[0.04, 0.34, 0.06]}
            mat={mats.black}
            radius={0.01}
            position={[side * 0.798, 1.27, -0.64]}
            rotation={[0, 0, side * 0.28]}
          />
        ))}
        {/* a-pillars */}
        {[1, -1].map((side) => (
          <RBox
            key={side}
            size={[0.05, 0.05, 0.72]}
            mat={mats.black}
            radius={0.012}
            position={[side * 0.79, 1.27, 0.64]}
            rotation={[0.56, 0, side * 0.08]}
          />
        ))}
        {/* rear quarter glass */}
        {[1, -1].map((side) => (
          <RBox
            key={side}
            size={[0.02, 0.19, 0.34]}
            mat={mats.glass}
            radius={0.008}
            position={[side * 0.838, 1.225, -0.88]}
            rotation={[-0.48, 0, side * 0.34]}
          />
        ))}
        {/* beltline trim */}
        {[1, -1].map((side) => (
          <RBox
            key={side}
            size={[0.07, 0.025, 1.9]}
            mat={mats.black}
            radius={0.008}
            position={[side * 0.995, 1.115, -0.16]}
          />
        ))}
        {/* windshield header trim */}
        <RBox
          size={[1.3, 0.04, 0.06]}
          mat={mats.black}
          radius={0.012}
          position={[0, 1.455, 0.36]}
          rotation={[0.553, 0, 0]}
        />
        <AutobotBadge />
      </group>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* atmosphere + effects                                                */
/* ------------------------------------------------------------------ */

function StudioEnvironment() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const environment = new RoomEnvironment();
    const target = generator.fromScene(environment, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.62;
    environment.dispose?.();

    return () => {
      scene.environment = null;
      target.texture.dispose();
      generator.dispose();
    };
  }, [gl, scene]);

  return null;
}

function useRadialTexture(
  inner: string,
  outer: string,
  stops: [number, string][],
) {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const gradient = context.createRadialGradient(
      128,
      128,
      0,
      128,
      128,
      128,
    );
    gradient.addColorStop(0, inner);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [inner, outer, stops]);
}

function Ground() {
  const { progress } = useSceneContext();
  const shadowRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const shadowTexture = useRadialTexture("rgba(0,0,0,0.78)", "rgba(0,0,0,0)", [
    [0.45, "rgba(0,0,0,0.55)"],
    [0.75, "rgba(0,0,0,0.16)"],
  ]);
  const glowTexture = useRadialTexture(
    "rgba(255,190,40,0.7)",
    "rgba(255,160,0,0)",
    [
      [0.35, "rgba(255,180,20,0.28)"],
      [0.7, "rgba(255,150,0,0.06)"],
    ],
  );

  useFrame(() => {
    const t = smoothstep(0.2, 0.86, progress.current);
    if (shadowRef.current) {
      shadowRef.current.scale.set(3.1 + t * 2.2, 2.0 + t * 0.3, 1);
    }
    if (glowRef.current) {
      const glowMaterial = glowRef.current.material as THREE.MeshBasicMaterial;
      glowMaterial.opacity = 0.34 - t * 0.12;
      glowRef.current.scale.setScalar(1.25 + t * 0.35);
    }
    if (ringRef.current) {
      const shock = smoothstep(0.56, 0.84, progress.current);
      const ringMaterial = ringRef.current.material as THREE.MeshBasicMaterial;
      ringMaterial.opacity = Math.sin(shock * Math.PI) * 0.42;
      ringRef.current.scale.setScalar(0.9 + shock * 3.2);
    }
  });

  return (
    <group position={[0, 0, -0.05]}>
      {/* contact shadow */}
      <mesh
        ref={shadowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.006, 0.05]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTexture ?? undefined}
          transparent
          depthWrite={false}
          opacity={0.95}
        />
      </mesh>
      {/* warm pool of light */}
      <mesh
        ref={glowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
      >
        <planeGeometry args={[8, 5.4]} />
        <meshBasicMaterial
          map={glowTexture ?? undefined}
          transparent
          depthWrite={false}
          opacity={0.3}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      {/* landing shockwave */}
      <mesh
        ref={ringRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
      >
        <ringGeometry args={[0.72, 0.78, 72]} />
        <meshBasicMaterial
          color="#ffcf5a"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function Sparks() {
  const points = useRef<THREE.Points>(null);
  const { progress } = useSceneContext();
  const count = 46;

  const { geometry, base } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const seeds: { angle: number; radius: number; speed: number; height: number }[] = [];
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.55 + Math.random() * 0.85;
      const speed = 0.5 + Math.random() * 1.1;
      const height = Math.random();
      seeds.push({ angle, radius, speed, height });
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0.3 + height * 2.6;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { geometry, base: seeds };
  }, []);

  useFrame((state) => {
    if (!points.current) return;
    const active =
      smoothstep(0.16, 0.28, progress.current) *
      (1 - smoothstep(0.68, 0.82, progress.current));
    const material = points.current.material as THREE.PointsMaterial;
    material.opacity = active * 0.85;
    if (active <= 0.001) return;

    const attribute = points.current.geometry.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    const time = state.clock.elapsedTime;
    for (let i = 0; i < count; i += 1) {
      const seed = base[i];
      const rise = (time * seed.speed + seed.height * 2) % 2.4;
      attribute.setXYZ(
        i,
        Math.cos(seed.angle + time * 0.6) * seed.radius,
        0.35 + rise,
        Math.sin(seed.angle + time * 0.6) * seed.radius,
      );
    }
    attribute.needsUpdate = true;
  });

  return (
    <points ref={points} geometry={geometry} position={[0, 0, 0]}>
      <pointsMaterial
        color="#ffd273"
        size={0.05}
        sizeAttenuation
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

function TransformationGlow({ mats }: { mats: Mats }) {
  const { progress } = useSceneContext();
  const group = useRef<THREE.Group>(null);
  const flashRef = useRef<THREE.Sprite>(null);

  const flashTexture = useRadialTexture(
    "rgba(255,255,255,1)",
    "rgba(255,160,0,0)",
    [
      [0.16, "rgba(255,246,214,0.95)"],
      [0.42, "rgba(255,196,64,0.42)"],
      [0.72, "rgba(255,150,0,0.08)"],
    ],
  );

  useFrame((state) => {
    if (!group.current) return;
    const intensity =
      smoothstep(0.2, 0.4, progress.current) *
      (1 - smoothstep(0.58, 0.74, progress.current));
    mats.glow.opacity = intensity * 0.55;
    group.current.visible = intensity > 0.01;
    group.current.rotation.y = state.clock.elapsedTime * 0.7;
    // Ride down from chest height in robot mode to the floor as the car forms.
    group.current.position.y =
      1.45 - 1.22 * smoothstep(0.24, 0.62, progress.current);
    group.current.scale.setScalar(0.8 + intensity * 0.5);

    const flash =
      smoothstep(0.22, 0.34, progress.current) *
      (1 - smoothstep(0.49, 0.62, progress.current));
    if (flashRef.current) {
      const material = flashRef.current.material as THREE.SpriteMaterial;
      material.opacity = flash * 0.78;
      flashRef.current.visible = flash > 0.01;
      flashRef.current.scale.setScalar(2.9 + flash * 2.8);
    }
  });

  return (
    <group ref={group} position={[0, 1.45, 0]} visible={false}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.45, 0.015, 8, 96]} />
        <primitive object={mats.glow} attach="material" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <torusGeometry args={[1.65, 0.006, 8, 96]} />
        <primitive object={mats.glow} attach="material" />
      </mesh>
      {flashTexture ? (
        <sprite ref={flashRef} position={[0, 0.1, 0.4]} scale={[4, 4, 1]}>
          <spriteMaterial
            map={flashTexture}
            transparent
            opacity={0}
            depthTest={false}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </sprite>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* camera + assembly                                                   */
/* ------------------------------------------------------------------ */

const CAM_START = new THREE.Vector3(4.9, 3.05, 7.9);
const CAM_END = new THREE.Vector3(5.35, 2.15, 7.3);
const LOOK_START = new THREE.Vector3(0, 1.78, 0);
const LOOK_END = new THREE.Vector3(0, 0.8, 0.12);

function CameraRig() {
  const { progress, still } = useSceneContext();
  const { camera } = useThree();
  const smoothPointer = useRef({ x: 0, y: 0 });
  const position = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const desired = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const p = easeInOut(clamp01((progress.current - 0.08) / 0.84));
    smoothPointer.current.x +=
      (state.pointer.x - smoothPointer.current.x) * Math.min(1, delta * 3);
    smoothPointer.current.y +=
      (state.pointer.y - smoothPointer.current.y) * Math.min(1, delta * 3);
    const px = still ? 0 : smoothPointer.current.x;
    const py = still ? 0 : smoothPointer.current.y;

    desired.lerpVectors(CAM_START, CAM_END, p);
    desired.x += px * 0.32;
    desired.y += py * 0.16;
    position.lerp(desired, Math.min(1, delta * 4));
    camera.position.copy(position);

    target.lerpVectors(LOOK_START, LOOK_END, p);
    target.x += px * 0.08;
    target.y += py * 0.04;
    camera.lookAt(target);
  });

  return null;
}

function Model({ mats }: { mats: Mats }) {
  const { progress } = useSceneContext();
  const root = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!root.current) return;
    const turn = easeInOut(clamp01((progress.current - 0.08) / 0.74));
    root.current.rotation.y = turn * (Math.PI / 2);
  });

  return (
    <group ref={root} position={[0, 0, 0]}>
      <CarBody mats={mats} />
      <BodyCore mats={mats} />
      <TorsoInnards mats={mats} />
      <BackArmor mats={mats} />
      <ChestArmor mats={mats} />
      <WaistArmor mats={mats} />
      <SideArmor mats={mats} />
      <Fenders mats={mats} />
      <Wheels mats={mats} />
      <Head mats={mats} />
      <Arm side={1} mats={mats} wave />
      <Arm side={-1} mats={mats} wave={false} />
      <Leg side={1} mats={mats} />
      <Leg side={-1} mats={mats} />
      <CarDetails mats={mats} />
    </group>
  );
}

function Scene({
  progress,
  debugProgress,
  still,
}: {
  progress: ProgressRef;
  debugProgress: number | null;
  still: boolean;
}) {
  const mats = useMemo(buildMaterials, []);
  const backend = useThree((state) => state.gl);

  useEffect(() => {
    backend.toneMapping = THREE.ACESFilmicToneMapping;
    backend.toneMappingExposure = 1.12;
    backend.outputColorSpace = THREE.SRGBColorSpace;
  }, [backend]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((material) => material.dispose());
    };
  }, [mats]);

  const context = useMemo(
    () => ({ progress, mats, still }),
    [progress, mats, still],
  );

  if (debugProgress !== null) {
    progress.current = debugProgress;
  }

  return (
    <SceneContext.Provider value={context}>
      <StudioEnvironment />
      <CameraRig />
      <ambientLight intensity={0.32} color="#ffe6ad" />
      <hemisphereLight args={["#ffd27a", "#090a0c", 0.4]} />
      <directionalLight
        position={[4.5, 7.5, 5.5]}
        intensity={2.6}
        color="#fff0c8"
      />
      <directionalLight
        position={[-5, 3.5, -4]}
        intensity={2.2}
        color="#ff9d00"
      />
      <directionalLight
        position={[-2, 2, 6]}
        intensity={0.6}
        color="#8fd4ff"
      />
      <spotLight
        position={[0, 8, 1]}
        angle={0.65}
        penumbra={0.9}
        intensity={40}
        distance={22}
        color="#ffc247"
      />
      <Ground />
      <TransformationGlow mats={mats} />
      <Sparks />
      <Model mats={mats} />
    </SceneContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* exported canvas                                                     */
/* ------------------------------------------------------------------ */

export type TransformerStageProps = {
  progressRef: ProgressRef;
  onReady?: () => void;
  still?: boolean;
};

export function TransformerStage({
  progressRef,
  onReady,
  still = false,
}: TransformerStageProps) {
  const debugProgress = useMemo(() => {
    if (typeof window === "undefined") return null;
    const value = new URLSearchParams(window.location.search).get("p");
    if (value === null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? clamp01(parsed) : null;
  }, []);

  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      }}
      camera={{
        position: [CAM_START.x, CAM_START.y, CAM_START.z],
        fov: 37,
        near: 0.1,
        far: 60,
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        onReady?.();
      }}
    >
      <Scene progress={progressRef} debugProgress={debugProgress} still={still} />
    </Canvas>
  );
}

export default TransformerStage;
