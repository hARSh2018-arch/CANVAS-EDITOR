const canvas = document.getElementById("canvas");
const addRectBtn = document.getElementById("add-rect");
const addTextBtn = document.getElementById("add-text");
const addImageBtn = document.getElementById("add-image");
const deleteBtn = document.getElementById("delete");
const duplicateBtn = document.getElementById("duplicate");
const undoBtn = document.getElementById("undo");
const redoBtn = document.getElementById("redo");
const exportBtn = document.getElementById("export");
const snapToggle = document.getElementById("snap-toggle");

const propId = document.getElementById("prop-id");
const propType = document.getElementById("prop-type");
const propX = document.getElementById("prop-x");
const propY = document.getElementById("prop-y");
const propW = document.getElementById("prop-w");
const propH = document.getElementById("prop-h");
const propFont = document.getElementById("prop-font");

const GRID = 10;
const MIN_SIZE = 40;

let elements = [];
let selectedId = null;
let currentZ = 1;

let history = [];
let historyIndex = -1;
let isPointerDown = false;
let activeAction = null;
let startPointer = { x: 0, y: 0 };
let startRect = { x: 0, y: 0, w: 0, h: 0 };
let activeEditor = null;

function snap(value) {
  if (!snapToggle.checked) return value;
  return Math.round(value / GRID) * GRID;
}

function updateButtons() {
  const hasSelection = Boolean(selectedId);
  deleteBtn.disabled = !hasSelection;
  duplicateBtn.disabled = !hasSelection;
  undoBtn.disabled = historyIndex <= 0;
  redoBtn.disabled = historyIndex >= history.length - 1;
}

function updatePropertiesPanel() {
  const el = elements.find((item) => item.id === selectedId);
  if (!el) {
    propId.textContent = "None";
    propType.textContent = "-";
    propX.textContent = "-";
    propY.textContent = "-";
    propW.textContent = "-";
    propH.textContent = "-";
    propFont.value = 16;
    propFont.disabled = true;
    return;
  }
  propId.textContent = el.id;
  propType.textContent = el.type;
  propX.textContent = Math.round(el.x);
  propY.textContent = Math.round(el.y);
  propW.textContent = Math.round(el.w);
  propH.textContent = Math.round(el.h);
  propFont.disabled = el.type !== "text";
  propFont.value = el.fontSize || 16;
}

function createElement(type) {
  const id = `el_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  const defaults = {
    rect: { w: 140, h: 90, x: 80, y: 80 },
    text: { w: 180, h: 60, x: 120, y: 120, fontSize: 16 },
    image: { w: 180, h: 120, x: 160, y: 160 },
  };
  const base = defaults[type];
  const element = {
    id,
    type,
    x: base.x,
    y: base.y,
    w: base.w,
    h: base.h,
    z: currentZ++,
    text: type === "text" ? "Text" : "",
    fontSize: base.fontSize || 16,
  };
  elements.push(element);
  renderElement(element);
  selectElement(id);
  pushHistory();
  updateButtons();
}

function renderElement(element) {
  const el = document.createElement("div");
  el.classList.add("element", element.type);
  el.dataset.id = element.id;
  el.style.left = `${element.x}px`;
  el.style.top = `${element.y}px`;
  el.style.width = `${element.w}px`;
  el.style.height = `${element.h}px`;
  el.style.zIndex = element.z;

  if (element.type === "text") {
    el.textContent = element.text;
    el.style.fontSize = `${element.fontSize || 16}px`;
  }

  if (element.type === "image") {
    el.textContent = "Image";
  }

  el.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("dblclick", onDoubleClick);
  canvas.appendChild(el);
}

function renderAll() {
  canvas.innerHTML = "";
  elements
    .slice()
    .sort((a, b) => a.z - b.z)
    .forEach((element) => renderElement(element));
  if (selectedId) {
    applySelection(selectedId);
  }
  updateButtons();
  updatePropertiesPanel();
}

function applySelection(id) {
  canvas.querySelectorAll(".element.selected").forEach((item) => {
    item.classList.remove("selected");
    item.querySelectorAll(".handle").forEach((handle) => handle.remove());
  });
  const target = canvas.querySelector(`[data-id="${id}"]`);
  if (!target) return;
  target.classList.add("selected");
  ["nw", "ne", "sw", "se"].forEach((pos) => {
    const handle = document.createElement("span");
    handle.classList.add("handle", pos);
    handle.dataset.handle = pos;
    target.appendChild(handle);
  });
}

function selectElement(id) {
  selectedId = id;
  bringToFront(id);
  applySelection(id);
  updateButtons();
  updatePropertiesPanel();
}

function deselect() {
  selectedId = null;
  canvas.querySelectorAll(".element.selected").forEach((item) => {
    item.classList.remove("selected");
    item.querySelectorAll(".handle").forEach((handle) => handle.remove());
  });
  updateButtons();
  updatePropertiesPanel();
}

function closeEditor(commit) {
  if (!activeEditor) return;
  const { editor, id } = activeEditor;
  const element = elements.find((item) => item.id === id);
  if (commit && element) {
    const value = editor.value.trim() || "Text";
    element.text = value;
    const nextW = Math.max(MIN_SIZE, Math.ceil(editor.scrollWidth));
    const nextH = Math.max(MIN_SIZE, Math.ceil(editor.scrollHeight));
    element.w = Math.min(nextW, canvas.clientWidth - element.x);
    element.h = Math.min(nextH, canvas.clientHeight - element.y);
    const dom = canvas.querySelector(`[data-id="${id}"]`);
    if (dom) {
      dom.textContent = value;
      dom.style.width = `${element.w}px`;
      dom.style.height = `${element.h}px`;
    }
    pushHistory();
  }
  editor.remove();
  activeEditor = null;
}

function openEditor(element, dom) {
  closeEditor(true);
  const editor = document.createElement("textarea");
  editor.className = "text-editor";
  editor.value = element.text || "Text";
  editor.style.fontSize = `${element.fontSize || 16}px`;
  editor.style.left = `${element.x}px`;
  editor.style.top = `${element.y}px`;
  editor.style.width = `${element.w}px`;
  editor.style.height = `${element.h}px`;
  editor.style.zIndex = element.z + 1;
  canvas.appendChild(editor);
  editor.focus();
  editor.select();
  activeEditor = { editor, id: element.id };

  editor.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      closeEditor(true);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeEditor(false);
    }
  });

  editor.addEventListener("blur", () => closeEditor(true));
}

function onDoubleClick(event) {
  const target = event.target.closest(".element");
  if (!target) return;
  const id = target.dataset.id;
  const element = elements.find((item) => item.id === id);
  if (!element || element.type !== "text") return;
  selectElement(id);
  openEditor(element, target);
}

function bringToFront(id) {
  const el = elements.find((item) => item.id === id);
  if (!el) return;
  el.z = currentZ++;
  const dom = canvas.querySelector(`[data-id="${id}"]`);
  if (dom) dom.style.zIndex = el.z;
}

function onPointerDown(event) {
  const target = event.target.closest(".element");
  if (!target) return;
  closeEditor(true);
  const id = target.dataset.id;
  selectElement(id);

  const handle = event.target.dataset.handle;
  isPointerDown = true;
  activeAction = handle ? { type: "resize", handle } : { type: "drag" };

  const element = elements.find((item) => item.id === id);
  const rect = canvas.getBoundingClientRect();
  startPointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  startRect = { x: element.x, y: element.y, w: element.w, h: element.h };

  target.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
  if (!isPointerDown || !selectedId) return;
  const rect = canvas.getBoundingClientRect();
  const current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  const dx = current.x - startPointer.x;
  const dy = current.y - startPointer.y;
  const element = elements.find((item) => item.id === selectedId);
  if (!element) return;

  if (activeAction.type === "drag") {
    let nextX = snap(startRect.x + dx);
    let nextY = snap(startRect.y + dy);
    nextX = Math.max(0, Math.min(nextX, canvas.clientWidth - element.w));
    nextY = Math.max(0, Math.min(nextY, canvas.clientHeight - element.h));
    element.x = nextX;
    element.y = nextY;
  } else if (activeAction.type === "resize") {
    let nextX = startRect.x;
    let nextY = startRect.y;
    let nextW = startRect.w;
    let nextH = startRect.h;

    if (activeAction.handle.includes("e")) {
      nextW = snap(startRect.w + dx);
    }
    if (activeAction.handle.includes("s")) {
      nextH = snap(startRect.h + dy);
    }
    if (activeAction.handle.includes("w")) {
      nextW = snap(startRect.w - dx);
      nextX = snap(startRect.x + dx);
    }
    if (activeAction.handle.includes("n")) {
      nextH = snap(startRect.h - dy);
      nextY = snap(startRect.y + dy);
    }

    nextW = Math.max(MIN_SIZE, nextW);
    nextH = Math.max(MIN_SIZE, nextH);

    nextX = Math.max(0, Math.min(nextX, canvas.clientWidth - nextW));
    nextY = Math.max(0, Math.min(nextY, canvas.clientHeight - nextH));

    element.x = nextX;
    element.y = nextY;
    element.w = nextW;
    element.h = nextH;
  }

  const dom = canvas.querySelector(`[data-id="${selectedId}"]`);
  if (dom) {
    dom.style.left = `${element.x}px`;
    dom.style.top = `${element.y}px`;
    dom.style.width = `${element.w}px`;
    dom.style.height = `${element.h}px`;
  }
  updatePropertiesPanel();
}

function onPointerUp(event) {
  if (!isPointerDown) return;
  isPointerDown = false;
  activeAction = null;
  pushHistory();
  const selectedDom = canvas.querySelector(".element.selected");
  if (selectedDom) {
    selectedDom.releasePointerCapture(event.pointerId);
  }
}

function deleteSelected() {
  if (!selectedId) return;
  elements = elements.filter((item) => item.id !== selectedId);
  selectedId = null;
  renderAll();
  pushHistory();
}

function duplicateSelected() {
  const element = elements.find((item) => item.id === selectedId);
  if (!element) return;
  const id = `el_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
  const copy = {
    ...element,
    id,
    x: Math.min(element.x + 20, canvas.clientWidth - element.w),
    y: Math.min(element.y + 20, canvas.clientHeight - element.h),
    z: currentZ++,
  };
  elements.push(copy);
  renderAll();
  selectElement(id);
  pushHistory();
}

function serializeState() {
  return JSON.parse(JSON.stringify({ elements, selectedId, currentZ }));
}

function applyState(state) {
  elements = state.elements;
  selectedId = state.selectedId;
  currentZ = state.currentZ;
  renderAll();
}

function pushHistory() {
  const snapshot = serializeState();
  history = history.slice(0, historyIndex + 1);
  history.push(snapshot);
  historyIndex = history.length - 1;
  updateButtons();
}

function undo() {
  if (historyIndex <= 0) return;
  historyIndex -= 1;
  applyState(history[historyIndex]);
  updateButtons();
}

function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex += 1;
  applyState(history[historyIndex]);
  updateButtons();
}

function exportPNG() {
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = canvas.clientWidth;
  exportCanvas.height = canvas.clientHeight;
  const ctx = exportCanvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

  const sorted = elements.slice().sort((a, b) => a.z - b.z);
  sorted.forEach((el) => {
    if (el.type === "rect") {
      ctx.fillStyle = "#ffd476";
      ctx.strokeStyle = "#f1b84d";
      ctx.lineWidth = 2;
      ctx.fillRect(el.x, el.y, el.w, el.h);
      ctx.strokeRect(el.x, el.y, el.w, el.h);
    }
    if (el.type === "text") {
      ctx.fillStyle = "#f6f6f6";
      ctx.strokeStyle = "#dcdcdc";
      ctx.fillRect(el.x, el.y, el.w, el.h);
      ctx.strokeRect(el.x, el.y, el.w, el.h);
      ctx.fillStyle = "#1f1f1f";
      const size = el.fontSize || 16;
      ctx.font = `600 ${size}px Space Grotesk, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(el.text, el.x + 12, el.y + el.h / 2);
    }
    if (el.type === "image") {
      ctx.fillStyle = "#ececec";
      ctx.strokeStyle = "#cfcfcf";
      ctx.fillRect(el.x, el.y, el.w, el.h);
      ctx.strokeRect(el.x, el.y, el.w, el.h);
      ctx.fillStyle = "#7a7a7a";
      ctx.font = "600 14px Space Grotesk, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText("Image", el.x + 12, el.y + el.h / 2);
    }
  });

  const link = document.createElement("a");
  link.download = "mini-canvas.png";
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
}

canvas.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".element")) {
    closeEditor(true);
    deselect();
  }
});

window.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);

addRectBtn.addEventListener("click", () => createElement("rect"));
addTextBtn.addEventListener("click", () => createElement("text"));
addImageBtn.addEventListener("click", () => createElement("image"));

deleteBtn.addEventListener("click", deleteSelected);
duplicateBtn.addEventListener("click", duplicateSelected);
undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
exportBtn.addEventListener("click", exportPNG);

window.addEventListener("keydown", (event) => {
  if (activeEditor) return;
  if (event.key === "Delete" || event.key === "Backspace") {
    deleteSelected();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) {
      redo();
    } else {
      undo();
    }
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  }
});

propFont.addEventListener("change", () => {
  const el = elements.find((item) => item.id === selectedId);
  if (!el || el.type !== "text") return;
  const value = Math.max(10, Math.min(72, Number(propFont.value) || 16));
  el.fontSize = value;
  const dom = canvas.querySelector(`[data-id="${el.id}"]`);
  if (dom) dom.style.fontSize = `${value}px`;
  if (activeEditor && activeEditor.id === el.id) {
    activeEditor.editor.style.fontSize = `${value}px`;
  }
  updatePropertiesPanel();
  pushHistory();
});

pushHistory();
renderAll();
  const autoResize = () => {
    editor.style.height = "auto";
    editor.style.width = "auto";
    const nextW = Math.max(MIN_SIZE, Math.ceil(editor.scrollWidth));
    const nextH = Math.max(MIN_SIZE, Math.ceil(editor.scrollHeight));
    editor.style.width = `${Math.min(nextW, canvas.clientWidth - element.x)}px`;
    editor.style.height = `${Math.min(nextH, canvas.clientHeight - element.y)}px`;
  };

  editor.addEventListener("input", autoResize);
  autoResize();
