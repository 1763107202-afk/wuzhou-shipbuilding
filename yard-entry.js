const root = document.querySelector("[data-yard-viewer]");
const stage = root.querySelector("[data-yard-stage]");
const canvasHost = root.querySelector("[data-yard-canvas]");
const button = root.querySelector("[data-yard-start]");
const message = root.querySelector(".viewer-status");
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

button.disabled = false;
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
    const metadata = fetch("./assets/yard-map.json").then(response => {
      if (!response.ok) throw new Error("厂区目录未读取");
      return response.json();
    });
    const geometry = fetch("./assets/wuzhou-yard.mesh.bin").then(response => {
      if (!response.ok || !response.body) throw new Error("模型文件未读取");
      return readGeometry(response);
    });
    const [{setupYard}, data, bytes] = await Promise.all([
      import("./yard-viewer.js?v=harbor5"), metadata, geometry,
    ]);
    meter.value = 96;
    message.textContent = "正在呈现沿河视角…";
    await paint();
    await setupYard(root, data, bytes);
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

