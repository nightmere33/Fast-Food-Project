import * as T from "three";
import { gsap } from "gsap";

const tau = Math.PI * 2;

// Geometry is authored in local model space, Y up. Each layer owns its rest height.
export function mount(
  canvas: HTMLCanvasElement,
  reduced: boolean,
  onLost: () => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, 1, 0.1, 40);
  camera.position.set(0, 2.55, 10);
  camera.lookAt(0, 0, 0);
  const burger = new T.Group();
  scene.add(burger);
  const key = new T.DirectionalLight(0xffe4c5, 3.2);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -3,
    right: 3,
    bottom: -3,
    top: 3,
    near: 0.1,
    far: 18,
  });
  key.shadow.normalBias = 0.012;
  const rim = new T.DirectionalLight(0xffa147, 4.5);
  rim.position.set(3, 2, -3);
  scene.add(key, rim, new T.HemisphereLight(0xffeddf, 0xe29757, 1.45));
  const groups: T.Group[] = [];
  function layer(y: number) {
    const group = new T.Group();
    group.position.y = y;
    group.userData.rest = y;
    groups.push(group);
    burger.add(group);
    return group;
  }
  function mesh(
    group: T.Group,
    geometry: T.BufferGeometry,
    color: string,
    roughness = 0.55,
    vertexColors = false,
  ) {
    const material = new T.MeshStandardMaterial({
      color,
      roughness,
      vertexColors,
      side: T.DoubleSide,
    });
    const m = new T.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }
  // Continuous noise keeps the lathe seam closed.
  function shape(
    parent: T.Group,
    points: number[][],
    kind: "bread" | "beef" | "pickle",
    seed = 0,
  ) {
    const geo = new T.LatheGeometry(
      points.map(([r, h]) => new T.Vector2(r, h)),
      kind === "pickle" ? 48 : 144,
    );
    const pos = geo.attributes.position,
      colors = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const a = Math.atan2(x, z),
        r = Math.hypot(x, z);
      const noise =
        Math.sin(x * 17 + seed) * Math.cos(13 * z + 9 * y) +
        0.5 * Math.sin(44 * z + 31 * x + seed) * Math.cos(49 * y - 21 * x) +
        0.25 * Math.sin(77 * x + 84 * z);
      const beef = kind === "beef";
      const scale =
        1 + (beef ? 0.024 : kind === "pickle" ? 0.015 : 0.006) * noise;
      const dy = beef
        ? 0.026 * noise
        : kind === "pickle"
          ? 0.009 * Math.sin(x * 70)
          : 0.006 * noise;
      pos.setXYZ(i, x * scale, y + dy, z * scale);
      const color =
        kind === "bread"
          ? new T.Color("#ffc166").lerp(
              new T.Color("#923309"),
              T.MathUtils.clamp(y * 1.15 + 0.25 + noise * 0.085, 0, 1),
            )
          : beef
            ? new T.Color("#321207").lerp(
                new T.Color("#98401a"),
                T.MathUtils.clamp(
                  0.34 + noise * 0.35 + 0.13 * Math.sin(a * 51),
                  0,
                  1,
                ),
              )
            : new T.Color(r > 0.35 ? "#466114" : "#b1b139");
      colors.push(color.r, color.g, color.b);
    }
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return mesh(parent, geo, "#ffffff", kind === "bread" ? 0.36 : 0.62, true);
  }
  shape(
    layer(-1.16),
    [
      [0, 0],
      [1.22, 0],
      [1.39, 0.04],
      [1.47, 0.14],
      [1.49, 0.3],
      [1.44, 0.38],
      [1.3, 0.41],
      [0, 0.41],
    ],
    "bread",
  );
  function cheese(y: number, angle: number) {
    const group = layer(y);
    const geo = new T.PlaneGeometry(2.56, 2.56, 44, 44);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        r = Math.hypot(x, z);
      const edge = Math.max(0, r - 1.47),
        droop = 2.05 * edge ** 1.55;
      p.setXYZ(
        i,
        x * (1 - droop * 0.22),
        0.012 * Math.sin(9 * x + z) * Math.cos(5 * z) -
          droop * (0.77 + 0.15 * Math.cos(6 * x)),
        z * (1 - droop * 0.22),
      );
    }
    geo.computeVertexNormals();
    mesh(group, geo, "#ff9300", 0.32).rotation.y = angle;
  }
  for (let j = 0; j < 2; j++) {
    const profile: number[][] = [
      [0, 0],
      [1.14, -0.01],
      [1.37, 0.01],
    ];
    for (let i = 0; i <= 14; i++)
      profile.push([
        1.45 + 0.035 * Math.sin((i * Math.PI) / 14),
        0.04 + i * 0.021,
      ]);
    profile.push([1.38, 0.37], [1.25, 0.4], [0, 0.4]);
    shape(layer(-0.76 + j * 0.46), profile, "beef", j * 5);
    cheese(-0.303 + j * 0.46, j ? 0.32 : -0.59);
  }
  const onions = layer(0.2);
  for (let i = 0; i < 9; i++) {
    const angle = (i * tau) / 9;
    const path = Array.from({ length: 20 }, (_, j) => {
      const t = j * 0.292;
      return new T.Vector3(
        0.86 * Math.cos(angle) + 0.55 * Math.cos(t),
        0.038 * Math.sin(t * 3 + angle),
        0.86 * Math.sin(angle) + 0.38 * Math.sin(t),
      );
    });
    mesh(
      onions,
      new T.TubeGeometry(new T.CatmullRomCurve3(path), 42, 0.052, 7, false),
      i % 2 ? "#a4400a" : "#642007",
      0.32,
    );
  }
  const pickle = layer(0.315);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const m = shape(
      pickle,
      [
        [0, -0.06],
        [0.34, -0.06],
        [0.408, -0.04],
        [0.41, 0.04],
        [0.355, 0.06],
        [0, 0.06],
      ],
      "pickle",
    );
    m.position.set(Math.cos(a) * 1.03, 0, Math.sin(a) * 1.03);
    m.rotation.y = a;
  }
  const crown = layer(0.38);
  const profile = [
    [0, 0],
    [1.34, 0],
    [1.45, 0.03],
    [1.49, 0.115],
  ];
  for (let i = 1; i <= 36; i++) {
    const a = (i * Math.PI) / 72;
    profile.push([1.49 * Math.cos(a), 0.115 + 0.79 * Math.sin(a)]);
  }
  shape(crown, profile, "bread");
  const seeds = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshStandardMaterial({ color: "#ffe1a0" }),
    95,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < seeds.count; i++) {
    const a = i * 2.39996,
      r = Math.sqrt((i + 0.5) / seeds.count) * 1.33;
    const x = r * Math.cos(a),
      z = r * Math.sin(a),
      h = Math.sqrt(1 - (r / 1.49) ** 2);
    dummy.position.set(x, 0.132 + 0.79 * h, z);
    dummy.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(x * 0.36, h, z * 0.36).normalize(),
    );
    dummy.rotateY(i * 13.923);
    dummy.scale.set(0.031, 0.018, 0.067);
    dummy.updateMatrix();
    seeds.setMatrixAt(i, dummy.matrix);
  }
  crown.add(seeds);
  let alive = true,
    visible = true;
  const state = { expand: 0, angle: -0.25 };
  function draw() {
    if (!alive || !visible || document.hidden) return;
    groups.forEach((g, i) => {
      g.position.y =
        g.userData.rest + (i - (groups.length - 1) / 2) * 0.4 * state.expand;
    });
    burger.scale.setScalar(1.43 - 0.61 * state.expand);
    burger.rotation.y = state.angle;
    renderer.render(scene, camera);
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    draw();
  });
  view.observe(canvas);
  document.addEventListener("visibilitychange", draw);
  canvas.addEventListener("webglcontextlost", onLost);
  let start = 0;
  function down(e: PointerEvent) {
    canvas.setPointerCapture(e.pointerId);
    gsap.killTweensOf(state, "angle");
    start = e.clientX;
  }
  function move(e: PointerEvent) {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    state.angle += (e.clientX - start) * 0.012;
    start = e.clientX;
    draw();
  }
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  resize();
  if (!reduced)
    gsap.from(state, {
      angle: -1.4,
      duration: 1,
      ease: "power3.out",
      onUpdate: draw,
    });
  function animate(values: Partial<typeof state>) {
    gsap.to(state, {
      ...values,
      duration: reduced ? 0 : 0.72,
      ease: "power3.inOut",
      overwrite: "auto",
      onUpdate: draw,
    });
  }
  return {
    expand: (v: boolean) => animate({ expand: v ? 1 : 0 }),
    rotate: () => animate({ angle: state.angle + Math.PI / 2 }),
    dispose() {
      alive = false;
      gsap.killTweensOf(state);
      observer.disconnect();
      view.disconnect();
      document.removeEventListener("visibilitychange", draw);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("webglcontextlost", onLost);
      burger.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.dispose();
          if (m instanceof T.InstancedMesh) m.dispose();
        }
      });
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}
