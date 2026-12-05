import type { InferenceSession } from "onnxruntime-web";

const maskSize = 320;
let model: Promise<InferenceSession> | undefined;

async function getModel() {
  model ??= import("onnxruntime-web/wasm").then(ort => {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = true;
    ort.env.wasm.initTimeout = 15_000;
    ort.env.wasm.wasmPaths = new URL("/models/", window.location.origin).href;
    return ort.InferenceSession.create("/models/u2netp.onnx", { executionProviders: ["wasm"] });
  }).catch(error => {
    model = undefined;
    throw error;
  });
  return model;
}

function canvasWithContext(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Não foi possível abrir a foto neste navegador.");
  return { canvas, context };
}

async function readImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
  const frame = canvasWithContext(Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
  frame.context.drawImage(image, 0, 0, frame.canvas.width, frame.canvas.height);
  return frame;
}

function encodeTransparent(canvas: HTMLCanvasElement) {
  const url = canvas.toDataURL("image/webp", .87);
  if (url.length >= 1_950_000 || !url.startsWith("data:image/")) {
    throw new Error("A foto ficou grande demais. Tente uma imagem menor.");
  }
  return url;
}

export async function prepareVehiclePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20_000_000) {
    throw new Error("Escolha uma imagem JPG, PNG ou WEBP de até 20 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const { canvas, context } = await readImage(url);
    if (file.type !== "image/jpeg") {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 245) return encodeTransparent(canvas);
      }
    }
    return canvas.toDataURL("image/jpeg", .83);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareCommunityPhoto(file: File, maxBytes: number) {
  if (!file.type.startsWith("image/") || file.size > 20_000_000) {
    throw new Error("Escolha uma foto de até 20 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const { canvas, context } = await readImage(url);
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL("image/jpeg", .78);
    if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > Math.floor(maxBytes / 3) * 4 + 23) {
      throw new Error("A foto ficou grande demais. Tente uma imagem menor.");
    }
    return photo;
  } catch (error) {
    if (error instanceof DOMException) throw new Error("Não foi possível abrir a foto. Tente JPG, PNG ou WEBP.");
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function isCutoutPhoto(photo: string) {
  return /^data:image\/(?:webp|png);/.test(photo);
}

export async function removeVehicleBackground(photo: string) {
  const [{ canvas, context }, ort, session] = await Promise.all([
    readImage(photo), import("onnxruntime-web/wasm"), getModel(),
  ]);
  const modelInput = canvasWithContext(maskSize, maskSize);
  modelInput.context.drawImage(canvas, 0, 0, maskSize, maskSize);
  const { data: pixels } = modelInput.context.getImageData(0, 0, maskSize, maskSize);
  const area = maskSize * maskSize;
  const channels = new Float32Array(3 * area);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  let maxPixel = 1;
  for (let i = 0; i < pixels.length; i += 4) maxPixel = Math.max(maxPixel, pixels[i], pixels[i + 1], pixels[i + 2]);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < area; i++) channels[c * area + i] = (pixels[i * 4 + c] / maxPixel - mean[c]) / std[c];
  }

  const output = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", channels, [1, 3, maskSize, maskSize]),
  });
  const scores = output[session.outputNames[0]]?.data as Float32Array | undefined;
  if (!scores || scores.length !== area) throw new Error("Não consegui separar o carro do fundo nesta foto.");
  let min = Infinity;
  let max = -Infinity;
  for (const score of scores) {
    min = Math.min(min, score);
    max = Math.max(max, score);
  }
  if (!Number.isFinite(max - min) || max - min < 0.2) throw new Error("Não consegui separar o carro do fundo nesta foto.");

  const mask = modelInput.context.createImageData(maskSize, maskSize);
  let foreground = 0;
  for (let i = 0; i < area; i++) {
    const score = (scores[i] - min) / (max - min);
    if (score >= 0.5) foreground++;
    mask.data[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (score - 0.18) / 0.72));
  }
  if (foreground < area * .04 || foreground > area * .96) throw new Error("Não consegui um bom recorte. Tente uma foto com o carro inteiro e bem iluminado.");
  modelInput.context.putImageData(mask, 0, 0);

  context.globalCompositeOperation = "destination-in";
  context.drawImage(modelInput.canvas, 0, 0, canvas.width, canvas.height);
  const alpha = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = canvas.width, right = 0, top = canvas.height, bottom = 0;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (alpha[(y * canvas.width + x) * 4 + 3] < 42) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const padding = Math.ceil(Math.max(right - left, bottom - top) * .035);
  left = Math.max(0, left - padding);
  right = Math.min(canvas.width - 1, right + padding);
  top = Math.max(0, top - padding);
  bottom = Math.min(canvas.height - 1, bottom + padding);
  const width = right - left + 1, height = bottom - top + 1;
  const cutout = canvasWithContext(width, height);
  cutout.context.drawImage(canvas, left, top, width, height, 0, 0, width, height);
  return encodeTransparent(cutout.canvas);
}
