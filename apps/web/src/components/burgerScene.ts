import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { gsap } from "gsap";

const order = [
  "bun_bottom", "patty_1", "cheese_1", "patty_2",
  "cheese_2", "onions", "pickles", "bun_top",
];

function release(model: T.Object3D) {
  const textures = new Set<T.Texture>();
  const materials = new Set<T.Material>();
  model.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    node.geometry.dispose();
    for (const m of [node.material].flat()) materials.add(m);
  });
  materials.forEach((material) => {
    for (const value of Object.values(material))
      if (value instanceof T.Texture) textures.add(value);
    material.dispose();
  });
  textures.forEach((texture) => {
    texture.dispose();
    (texture.image as Partial<ImageBitmap> | null)?.close?.();
  });
}

export function mount(
  canvas: HTMLCanvasElement,
  reduced: boolean,
  onLost: () => void,
  onReady: () => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26.5, 1.5, 0.1, 15);
  const state = { spread: 0, yaw: 0 };
  const abort = new AbortController();
  let environment: T.WebGLRenderTarget | undefined;
  let model: T.Group | undefined;
  let draw: () => void = () => undefined;
  let pointer: { id: number; x: number; yaw: number } | undefined;
  // Keep real time when frames are slow. By default GSAP stretches the animation instead.
  gsap.ticker.lagSmoothing(0);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const options = { signal: abort.signal };

  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6, 1600 / width));
    renderer.setSize(width, height, false);
    // Contain the reference camera gate, including on narrow tablets.
    const scale = Math.min(width / 1536, height / 1024);
    const w = width / scale, h = height / scale;
    camera.setViewOffset(1536, 1024, (1536 - w) / 2 - 10, (1024 - h) / 2 - 138, w, h);
    draw();
  }
  const observer = new ResizeObserver(resize);
  const timeout = window.setTimeout(() => abort.abort(), 60000);
  async function load() {
    const response = await fetch("/models/burger.glb", options);
    if (!response.ok) throw Error("Burger unavailable");
    const buffer = await response.arrayBuffer();
    clearTimeout(timeout);
    const gltf = await new GLTFLoader().parseAsync(buffer, "/models/");
    if (abort.signal.aborted) return release(gltf.scene);
    model = gltf.scene;
    const burger = model.getObjectByName("Burger");
    if (!burger) throw Error("Missing burger");
    const layers = order.map((name) => {
      const node = burger.children.find((child) => child.name === name);
      if (!node) throw Error("Missing layer " + name);
      return { node, rest: node.position.y };
    });
    const room = new RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    try {
      environment = pmrem.fromScene(room, 0.04);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.12;
    } finally {
      room.dispose();
      pmrem.dispose();
    }
    const key = new T.DirectionalLight(0xfff0dd, 1.3);
    key.position.set(-2, 3, 4);
    scene.add(model, key, new T.HemisphereLight(0xffffff, 0xeadfd2, 1.9));
    draw = () => {
      const { spread, yaw } = state;
      burger.rotation.y = yaw;
      layers.forEach(({ node, rest }, i) => {
        node.position.y = rest + (i - 3.5) * 0.28 * spread;
      });
      // Pull back as the stack opens. Compensate for the photo's off-axis framing.
      camera.position.set(0, 0.6 * spread, 4.3 + 5.2 * spread);
      camera.lookAt(0, -0.24 * spread, 0);
      renderer.render(scene, camera);
    };
    resize();
    observer.observe(canvas);
    onReady();
  }

  function move(target: Partial<typeof state>) {
    gsap.to(state, {
      ...target, overwrite: "auto", ease: "power2.inOut",
      duration: reduced || motion.matches ? 0 : 0.82, onUpdate: () => draw(),
    });
  }
  canvas.addEventListener("webglcontextlost", onLost, options);
  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    gsap.killTweensOf(state, "yaw");
    canvas.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, x: e.clientX, yaw: state.yaw };
  }, options);
  canvas.addEventListener("pointermove", (e) => {
    if (!pointer || pointer.id !== e.pointerId) return;
    const angle = pointer.yaw + (e.clientX - pointer.x) * 3 / canvas.clientWidth;
    state.yaw = T.MathUtils.clamp(angle, -0.95, 0.95);
    draw();
  }, options);
  canvas.addEventListener("lostpointercapture", () => { pointer = undefined; }, options);

  let disposed = false;
  load().catch(() => { if (!disposed) onLost(); });
  return {
    expand(open: boolean) { move({ spread: open ? 1 : 0 }); },
    rotate() { move({ yaw: state.yaw > 0.1 ? -0.8 : state.yaw < -0.1 ? 0 : 0.8 }); },
    dispose() {
      disposed = true;
      clearTimeout(timeout);
      abort.abort();
      observer.disconnect();
      gsap.killTweensOf(state);
      if (model) release(model);
      environment?.dispose();
      renderer.dispose();
    },
  };
}
