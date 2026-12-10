import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";

const root = document.querySelector("[data-yard-viewer]");
const stage = root.querySelector("[data-yard-stage]");
const canvasHost = root.querySelector("[data-yard-canvas]");
const button = root.querySelector("[data-yard-start]");
const message = root.querySelector(".viewer-status");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const info = root.querySelector(".spot-info");
const chooser = root.querySelector("[data-yard-zone]");
const theater = root.querySelector(".viewer-window");
const cover = root.querySelector(".viewer-cover");
const meter = root.querySelector("[data-yard-progress]");
const alternative = root.querySelector(".viewer-alternative");
let running = false;
const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function readGeometry(mesh) {
  const total = Number(mesh.headers.get("Content-Length"));
  let received = 0;
  const progress = new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (total > 0) meter.value = Math.min(95, received / total * 95);
      controller.enqueue(chunk);
    },
  });
  return new Response(mesh.body.pipeThrough(progress).pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

button.addEventListener("click", async () => {
  if (running) return;
  running = true;
  button.disabled = true;
  meter.hidden = false;
  meter.removeAttribute("value");
  alternative.hidden = true;
  theater.dataset.phase = "loading";
  root.setAttribute("aria-busy", "true");
  button.textContent = "正在进入船厂";
  message.textContent = "正在载入厂区模型…";
  try {
    await paint();
    const [metadata, mesh] = await Promise.all([
      fetch("./assets/yard-map.json"),
      fetch("./assets/wuzhou-yard.mesh.bin"),
    ]);
    if (!metadata.ok || !mesh.ok || !mesh.body) throw new Error("模型文件未读取");
    const [data, bytes] = await Promise.all([metadata.json(), readGeometry(mesh)]);
    meter.value = 96;
    message.textContent = "正在呈现沿河视角…";
    await paint();
    await setup(data, bytes);
    await paint();
    root.removeAttribute("aria-busy");
    stage.inert = false;
    stage.removeAttribute("aria-hidden");
    cover.inert = true;
    theater.dataset.phase = "ready";
    root.querySelector("[data-yard-inspector]").hidden = false;
    root.querySelector("[data-view-help]").hidden = false;
    canvasHost.focus({ preventScroll: true });
  } catch (error) {
    root.removeAttribute("aria-busy");
    theater.dataset.phase = "error";
    meter.hidden = true;
    alternative.hidden = false;
    message.textContent = "暂时无法启动三维厂区。";
    button.textContent = "重新加载";
    button.disabled = false;
    running = false;
    console.warn("三维厂区未能启动", error);
  }
});

async function setup(catalog, buffer) {
  const header = new TextDecoder().decode(new Uint8Array(buffer, 0, 4));
  if (header !== "WZ01") throw new Error("厂区模型格式不正确");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#dbe7e9");
  scene.fog = new THREE.Fog("#dbe7e9", 3000, 6300);
  const camera = new THREE.PerspectiveCamera(37, 1, 1, 6900);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .90;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.domElement.setAttribute("aria-hidden", "true");
  canvasHost.replaceChildren(renderer.domElement);
  const controls = new OrbitControls(camera, renderer.domElement);
  let needsFrame = true;
  controls.addEventListener("change", () => { needsFrame = true; });
  controls.enableDamping = !reduceMotion.matches;
  controls.dampingFactor = .09;
  controls.minDistance = 85;
  controls.maxDistance = 4200;
  controls.maxPolarAngle = Math.PI * .495;
  controls.zoomSpeed = .86;
  controls.rotateSpeed = .64;
  scene.add(new THREE.HemisphereLight("#e9f4ff", "#8c8978", 1.65));
  const light = new THREE.DirectionalLight("#fff3e2", 2.15);
  light.position.set(-1300, 1750, 930);
  light.castShadow = true;
  light.shadow.mapSize.set(1536,1536);
  Object.assign(light.shadow.camera, {left:-1050,right:1050,top:950,bottom:-950,far:4800});
  light.shadow.normalBias = 1.5;
  light.shadow.bias = -.00023;
  scene.add(light);
  const site = new THREE.Group();
  site.name = "五洲船厂三维模型";
  site.scale.z = -1;
  scene.add(site);
  const finishes = catalog.materials.map((item) => {
    const color = new THREE.Color().setRGB(...item.color, THREE.SRGBColorSpace);
    if (/water|river/i.test(item.name)) return new THREE.MeshStandardMaterial({color:"#337c91", roughness:.55, metalness:.08, side:THREE.DoubleSide});
    return new THREE.MeshStandardMaterial({color, roughness: Math.max(.35, item.roughness), metalness: Math.min(.22, item.metallic), side: THREE.DoubleSide});
  });
  let offset = 4;
  for (const group of catalog.groups) {
    const verts = new Float32Array(buffer, offset, group.vertices * 6);
    offset += verts.byteLength;
    const interleaved = new THREE.InterleavedBuffer(verts, 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(interleaved, 3, 0));
    geometry.setAttribute("normal", new THREE.InterleavedBufferAttribute(interleaved, 3, 3));
    const count = group.parts.reduce((n, part) => n + part.indices, 0);
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, offset, count), 1));
    offset += count * 4;
    let base = 0;
    group.parts.forEach((part, i) => {
      geometry.addGroup(base, part.indices, i);
      base += part.indices;
    });
    const mesh = new THREE.Mesh(geometry, group.parts.map((part) => finishes[part.material]));
    mesh.name = group.name;
    mesh.castShadow = !/River|Site_|自然植被|围界|planting/i.test(group.name);
    mesh.receiveShadow = group.name !== "River";
    site.add(mesh);
  }
  if (offset !== buffer.byteLength) throw new Error("厂区模型与区域目录不同步");
  canvasHost.dataset.meshes = String(site.children.length);
  canvasHost.dataset.zones = String(catalog.zones.length);

  const routes = new THREE.Group();
  scene.add(routes);
  routes.visible = false;
  const lineMaterial = new THREE.LineBasicMaterial({color:"#fff2ba", opacity:0, transparent:true, depthTest:false});
  for (const route of catalog.routes) {
    const shape = new THREE.BufferGeometry().setFromPoints(route.points.map(([x,y,z]) => new THREE.Vector3(x, y+2.2, -z)));
    const line = new THREE.Line(shape, lineMaterial);
    line.renderOrder = 2;
    routes.add(line);
  }
  const indicator = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color:"#f8cb58", depthTest:false}));
  indicator.renderOrder = 3;
  indicator.visible = false;
  scene.add(indicator);

  let motion;
  let mode = "river";
  const cameras = catalog.cameras;
  const vector = ([x,y,z]) => new THREE.Vector3(x,y,-z);
  const tabs = [...root.querySelectorAll("[data-camera]")];
  const fovFor = (shot) => THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.horizontalFov) / 2) / camera.aspect)
  );
  const jump = (position, target, fov) => {
    needsFrame = true;
    if (reduceMotion.matches) {
      motion = undefined;
      controls.enabled = true;
      theater.removeAttribute("data-traveling");
      camera.position.copy(position);
      controls.target.copy(target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      controls.update();
      return;
    }
    motion = { from:camera.position.clone(), target:controls.target.clone(), fov:camera.fov,
       to:position, aim:target, finishFov:fov, start:performance.now() };
    controls.enabled = false;
    theater.toggleAttribute("data-traveling", true);
  };
  const useCamera = (name, animate=true) => {
    mode = name;
    const shot = cameras[name === "diagonal" ? 1 : 0];
    const position = vector(shot.position);
    const target = vector(shot.target);
    if (animate) jump(position,target,fovFor(shot));
    else {
      camera.position.copy(position);
      controls.target.copy(target);
      camera.fov=fovFor(shot);
      camera.updateProjectionMatrix();
      controls.update();
    }
    indicator.visible = false;
    chooser.value = "";
    updateStops("");
    const heading = name === "diagonal" ? "全厂斜俯视" : "沿河鸟瞰";
    info.querySelector("h2").textContent = heading;
    info.querySelector("p").textContent = "沿河船台、厂房与厂内道路。";
    tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.camera === name)));
  };
  const categories = new Map();
  catalog.zones.forEach((zone) => {
    let list = categories.get(zone.category);
    if (!list) { list = document.createElement("optgroup"); list.label = zone.category; chooser.append(list); categories.set(zone.category, list); }
    list.append(new Option(zone.label, zone.id));
  });

  const stops = [...root.querySelectorAll("[data-spot]")];
  function updateStops(id) {
    stops.forEach(stop => stop.setAttribute("aria-pressed", String(stop.dataset.spot === id)));
  }
  const focusZone = (id) => {
    if (!id) { useCamera("river"); return; }
    const zone = catalog.zones.find((item) => item.id === id);
    if (!zone) return;
    mode = "zone";
    const origin = vector(zone.position);
    const distance = Math.max(126, Math.min(348, zone.span * 1.32));
    const view = camera.position.clone().sub(controls.target).normalize();
    view.y = Math.max(view.y, .49);
    view.normalize();
    jump(origin.clone().addScaledVector(view, distance), origin, 45);
    indicator.geometry.dispose();
    indicator.geometry = new THREE.BufferGeometry().setFromPoints(zone.polygon.map(([x,y,z]) => new THREE.Vector3(x,y+2.8,-z)));
    indicator.visible = true;
    chooser.value = zone.id;
    updateStops(zone.id);
    info.querySelector("h2").textContent = zone.label;
    info.querySelector("p").textContent = zone.id==="D12" ?
      "沿河大型船台，带有内外两道延伸轨道梁。" :
      zone.detail.replace(/的模拟工单。|模拟工单。/g, "。").replace(/用于离线仿真。/g, "");
    tabs.forEach((tab) => tab.setAttribute("aria-pressed","false"));
  };
  const production = ["steel","hull","paint1","D12"];
  const tour = root.querySelector("[data-process-tour]");
  let step = -1;
  tour.addEventListener("click", () => {
    step = (step + 1) % production.length;
    focusZone(production[step]);
    tour.textContent = step === production.length - 1 ? "重新巡览" : "下一站 " + (step + 1) + "/" + production.length;
  });
  chooser.addEventListener("change", () => focusZone(chooser.value));
  root.querySelectorAll("[data-spot]").forEach((stop) => stop.addEventListener("click", () => focusZone(stop.dataset.spot)));
  tabs.forEach((tab) => tab.addEventListener("click", () => useCamera(tab.dataset.camera)));
  let roadMotion;
  const routeToggle = root.querySelector("[data-route]");
  routeToggle.addEventListener("click", () => {
    const show = routeToggle.getAttribute("aria-pressed") !== "true";
    needsFrame = true;
    routeToggle.setAttribute("aria-pressed", String(show));
    routeToggle.textContent = show ? "隐藏厂内道路" : "显示厂内道路";
    const to = show ? .95 : 0;
    if (reduceMotion.matches) {
      roadMotion = undefined;
      lineMaterial.opacity = to;
      routes.visible = show;
    } else {
      routes.visible = true;
      roadMotion = {from:lineMaterial.opacity, to, start:performance.now()};
    }
  });

  const size = () => {
    const w = canvasHost.clientWidth;
    const h = canvasHost.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    if (mode !== "zone") camera.fov = fovFor(cameras[mode === "diagonal" ? 1 : 0]);
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    needsFrame = true;
  };
  const full = root.querySelector("[data-view-full]");
  if (document.fullscreenEnabled && theater.requestFullscreen) {
    full.hidden = false;
    full.addEventListener("click", async () => {
      try {
        if (document.fullscreenElement === theater) await document.exitFullscreen();
        else await theater.requestFullscreen();
      } catch {
        full.textContent = "全屏暂不可用";
      }
    });
    document.addEventListener("fullscreenchange", () => {
      full.textContent = document.fullscreenElement === theater ? "退出全屏" : "全屏";
      size();
    });
  }
  canvasHost.addEventListener("keydown", (event) => {
    const rotation = {ArrowLeft:[-.13,0], ArrowRight:[.13,0], ArrowUp:[0,-.10], ArrowDown:[0,.10]};
    const delta = rotation[event.key];
    const zoom = ["+", "=", "-", "_"].includes(event.key);
    if (!delta && !zoom) return;
    event.preventDefault();
    const orbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (delta) {
      orbit.theta += delta[0];
      orbit.phi = THREE.MathUtils.clamp(orbit.phi + delta[1], .07, controls.maxPolarAngle);
    }
    if (zoom) orbit.radius = THREE.MathUtils.clamp(orbit.radius * (["-","_"].includes(event.key)?1.15:.87),85,4200);
    jump(controls.target.clone().add(new THREE.Vector3().setFromSpherical(orbit)), controls.target.clone(), camera.fov);
  });

  size();
  useCamera("river", false);
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  canvasHost.dataset.rendered = "true";
  new ResizeObserver(size).observe(canvasHost);
  let intersects = true;
  const observer = new IntersectionObserver(([entry]) => { intersects = entry.isIntersecting; });
  observer.observe(canvasHost);
  renderer.setAnimationLoop((time) => {
    if (!intersects || document.hidden) return;
    if (motion) {
      needsFrame = true;
      const raw = Math.max(0, Math.min(1, (time-motion.start) / 640));
      const progress = 1 - Math.pow(1-raw, 3);
      camera.position.lerpVectors(motion.from,motion.to,progress);
      controls.target.lerpVectors(motion.target,motion.aim,progress);
      camera.fov = THREE.MathUtils.lerp(motion.fov,motion.finishFov,progress);
      camera.updateProjectionMatrix();
      if (raw===1) {
        motion=undefined;
        controls.enabled=true;
        theater.removeAttribute("data-traveling");
      }
    }
    if (roadMotion) {
      const amount = Math.max(0, Math.min(1, (time - roadMotion.start) / 385));
      lineMaterial.opacity = THREE.MathUtils.lerp(roadMotion.from, roadMotion.to, amount);
      needsFrame = true;
      if (amount === 1) {
        routes.visible = roadMotion.to > 0;
        roadMotion = undefined;
      }
    }
    controls.update();
    if (needsFrame) {
      needsFrame = false;
      renderer.render(scene, camera);
    }
  });
}

