// The evidence tray: files, a sketch, and short recordings. Everything stays in this tab.
import {$, button, el} from "./dom.js";
import {t} from "./locales/en.js";

const maxItems = 8, maxBytes = 40 * 1024 * 1024, maxRecording = 60000;

// say(text) shows a message under the desk. Returns the attached items and a way to clear them.
export function openDesk(say) {
  let items = [];

  // ---------- Tray ----------

  function attach(file) {
    if (items.length >= maxItems || file.size > maxBytes) { say(t.full); return false; }
    items.push({name: file.name, type: file.type, note: "", url: URL.createObjectURL(file)});
    drawTray();
    return true;
  }

  function detach(item) {
    URL.revokeObjectURL(item.url);
    items = items.filter(other => other !== item);
    drawTray();
  }

  function preview({name, type, url}) {
    const tag = /^image\/(png|jpeg|gif|webp|avif)$/.test(type) ? "img" : type.match(/^(audio|video)\//)?.[1];
    if (!tag) return "";
    const media = el(tag);
    media.src = url;
    if (tag === "img") media.alt = name; else media.controls = true;
    return media;
  }

  function drawTray() {
    $("tray").replaceChildren(...items.map(item => {
      const box = el("div", "", "evidence"), label = el("label", t.note), note = el("textarea");
      Object.assign(note, {value: item.note, rows: 2, maxLength: 2000, oninput: () => { item.note = note.value; }});
      label.append(note);
      box.append(el("strong", item.name), preview(item), label, button(t.remove, () => detach(item)));
      return box;
    }));
  }

  $("upload").onclick = () => $("files").click();
  $("files").onchange = () => {
    for (const file of $("files").files) attach(file);
    $("files").value = "";
  };

  // ---------- Sketch ----------

  const pad = $("pad"), pen = pad.getContext("2d");
  let pointer = null, inkToAttach = false;
  pad.ariaLabel = t.sketchPad;

  function wipe() {
    pen.fillStyle = "white";
    pen.fillRect(0, 0, pad.width, pad.height);
    Object.assign(pen, {strokeStyle: "#19362e", lineJoin: "round", lineCap: "round", lineWidth: 4});
    inkToAttach = false;
  }

  function showPad(open) {
    $("drawing").hidden = !open;
    $("draw").setAttribute("aria-expanded", String(open));
  }

  const position = event => {
    const box = pad.getBoundingClientRect();
    return [(event.clientX - box.left) * pad.width / box.width, (event.clientY - box.top) * pad.height / box.height];
  };
  pad.onpointerdown = event => {
    pointer = event.pointerId;
    pad.setPointerCapture(pointer);
    const [x, y] = position(event);
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + 0.01, y + 0.01);
    pen.stroke();
    inkToAttach = true;
  };
  pad.onpointermove = event => {
    if (event.pointerId !== pointer) return;
    pen.lineTo(...position(event));
    pen.stroke();
  };
  pad.onpointerup = pad.onpointercancel = () => { pointer = null; };

  $("draw").onclick = () => showPad($("drawing").hidden);
  $("erase").onclick = wipe;
  $("saveDrawing").onclick = () => {
    if (!inkToAttach) return say(t.noInk);
    inkToAttach = false;   // a second press attaches nothing new until something is drawn
    pad.toBlob(blob => {
      if (blob && attach(new File([blob], `${t.sketch}.png`, {type: "image/png"}))) say(t.sketchAdded);
    });
  };
  wipe();

  // ---------- Recording ----------

  let recorder = null;   // set while something is being recorded
  let asking = false;    // set while the browser asks for permission
  let round = 0;         // goes up when the desk is cleared, so that a late recording is dropped

  function updateCapture(live = null) {
    $("mic").disabled = $("screen").disabled = asking || !!recorder;
    $("capture").hidden = !recorder;
    $("live").hidden = !live;
    $("live").srcObject = live;
  }

  function stopRecording() {
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  async function record(screen) {
    if (recorder || asking) return;
    const devices = navigator.mediaDevices;
    if (!window.MediaRecorder || !(screen ? devices?.getDisplayMedia : devices?.getUserMedia)) return say(t.unsupported);
    if (items.length >= maxItems) return say(t.full);

    const thisRound = round;
    let stream = null;
    asking = true;
    updateCapture();
    say(t.capturePending);
    try {
      stream = await (screen ? devices.getDisplayMedia({video: true, audio: false}) : devices.getUserMedia({audio: true}));
      if (thisRound === round) startRecorder(stream, screen, thisRound);
      else release(stream);
    } catch {
      if (stream) release(stream);
      recorder = null;
      say(t.denied);
    }
    asking = false;
    updateCapture(recorder && screen ? stream : null);
  }

  const release = stream => stream.getTracks().forEach(track => track.stop());

  function startRecorder(stream, screen, thisRound) {
    const current = new MediaRecorder(stream), chunks = [];
    let bytes = 0, ending = t.stopped, keep = true, timer = 0;
    const endWith = (message, keepClip) => { ending = message; keep = keepClip; stopRecording(); };

    current.ondataavailable = ({data}) => {
      bytes += data.size;
      if (bytes > maxBytes) endWith(t.full, false);
      else if (data.size) chunks.push(data);
    };
    current.onerror = () => endWith(t.captureFail, false);
    current.onstop = () => {
      clearTimeout(timer);
      release(stream);
      recorder = null;
      updateCapture();
      if (thisRound !== round) return;
      const type = current.mimeType || chunks[0]?.type;
      const attached = !keep || !chunks.length || !type || attach(clipFile(chunks, type));
      if (attached) say(ending);
    };
    stream.getTracks().forEach(track => track.addEventListener("ended", stopRecording, {once: true}));
    current.start(500);
    recorder = current;
    timer = setTimeout(() => endWith(t.limit, true), maxRecording);
    say(t.recording);
  }

  function clipFile(chunks, type) {
    const ending = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
    return new File(chunks, `${t.clip}-${Date.now()}.${ending}`, {type});
  }

  $("mic").onclick = () => record(false);
  $("screen").onclick = () => record(true);
  $("stop").onclick = stopRecording;

  function clear() {
    round++;
    stopRecording();
    [...items].forEach(detach);
    wipe();
    showPad(false);
  }

  updateCapture();
  return {items: () => items, clear};
}
