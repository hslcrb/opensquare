import "./landscape.js";
import { agent, connectMcp, endpoint, files, request } from "./engine.js";
const $ = (id) => document.getElementById(id);
function icon(el, name) {
  el.style.setProperty("--icon", "url(icons/" + name + ".svg)");
}
document.querySelectorAll("[data-i]").forEach((el) => icon(el, el.dataset.i));
document
  .querySelectorAll(".close")
  .forEach((el) => (el.onclick = () => el.closest("dialog").close()));
let config,
  controller,
  root,
  remote = [],
  current = [],
  sessions = [],
  enabled = false,
  lookup;
const prompt = $("prompt"),
  status = $("settings").querySelector("output"),
  mstatus = $("connection").querySelector("output");
const error = (e) =>
  e.message === "Failed to fetch"
    ? "연결 실패 · 주소와 서버의 브라우저 접근 허용(CORS)을 확인하세요."
    : e.message;
function enter() {
  document.body.classList.add("active");
  $("room").hidden = false;
  prompt.focus();
}
$("start").onclick = enter;
$("select").onclick = $("config").onclick = () => $("settings").showModal();
$("provider").onchange = () => {
  $("base").value = $("provider").value;
  $("base").readOnly = !!$("base").value;
  $("key").value = "";
  reset();
};
function reset() {
  lookup?.abort();
  $("list").hidden = true;
  $("id").value = "";
  status.textContent = "";
}
$("base").oninput = () => {
  $("key").value = "";
  reset();
};
$("provider").onchange();
function credentials() {
  return { base: endpoint($("base").value.trim()), key: $("key").value.trim() };
}
$("fetch").onclick = async () => {
  reset();
  const ctl = (lookup = new AbortController());
  status.textContent = "목록 조회 중…";
  try {
    const { data } = await request(credentials(), "/models", null, ctl.signal);
    const ids = data
      .map((m) => m.id)
      .filter(Boolean)
      .sort();
    if (!ids.length) throw Error("조회된 모델이 없습니다.");
    $("list").replaceChildren(...ids.map((id) => new Option(id, id)));
    $("list").hidden = false;
    $("id").value = ids[0];
    status.textContent = ids.length + "개 모델";
  } catch (e) {
    if (!ctl.signal.aborted)
      status.textContent = error(e) + " ID를 직접 입력할 수도 있습니다.";
  }
};
$("key").oninput = reset;
$("key").onchange = () => {
  if ($("key").value && $("base").readOnly && !$("id").value)
    $("fetch").click();
};
$("list").onchange = () => ($("id").value = $("list").value);
$("apply").onclick = () => {
  try {
    const model = $("id").value.trim();
    if (!model) throw Error("모델 ID를 선택하세요.");
    const next = { ...credentials(), model };
    config = next;
    $("model").textContent = model;
    $("settings").close();
    prompt.focus();
  } catch (e) {
    status.textContent = error(e);
  }
};
$("mode").onclick = () => {
  enabled = !enabled;
  $("mode").setAttribute("aria-pressed", enabled);
  $("tools").hidden = !enabled;
  $("suggest").hidden = enabled;
  prompt.placeholder = enabled
    ? "브라우저 작업 폴더에서 할 일을 설명하세요"
    : "무엇이든 물어보세요";
};
$("folder").onclick = async () => {
  if (root) {
    root = null;
    $("folder").textContent = "폴더 연결";
    return;
  }
  if (!window.showDirectoryPicker)
    return alert(
      "실제 폴더 연결은 데스크톱 Chrome이나 Edge에서 지원됩니다. 기본 브라우저 작업 폴더를 계속 사용할 수 있습니다.",
    );
  try {
    root = await showDirectoryPicker({ mode: "readwrite" });
    $("folder").textContent = root.name + " ×";
  } catch (e) {
    if (e.name !== "AbortError") alert(error(e));
  }
};
$("mcp").onclick = () => $("connection").showModal();
$("connect").onclick = async () => {
  $("connect").disabled = true;
  try {
    remote = await connectMcp($("endpoint").value);
    mstatus.textContent = remote.map((t) => t.label).join(", ") || "도구 없음";
    $("mcp").textContent = "MCP · " + remote.length;
  } catch (e) {
    mstatus.textContent = error(e);
  } finally {
    $("connect").disabled = false;
  }
};
$("disconnect").onclick = () => {
  remote = [];
  mstatus.textContent = "";
  $("mcp").textContent = "MCP 연결";
  $("connection").close();
};
$("add").onclick = () => $("file").click();
$("file").onchange = async () => {
  const f = $("file").files[0];
  if (!f) return;
  $("file").value = "";
  if (f.size > 100000) return alert("100 KB 이하 텍스트 파일만 첨부하세요.");
  prompt.value += "\n" + f.name + "\n" + (await f.text());
  prompt.focus();
};
document.querySelectorAll("[data-q]").forEach(
  (b) =>
    (b.onclick = () => {
      prompt.value = b.dataset.q + " ";
      prompt.focus();
    }),
);
function approve(name, args) {
  const d = $("approval");
  d.returnValue = "no";
  d.querySelector("pre").textContent =
    name + "\n" + JSON.stringify(args, null, 2);
  d.showModal();
  return new Promise(
    (resolve) => (d.onclose = () => resolve(d.returnValue === "yes")),
  );
}
function show({ role, content }) {
  const el = document.createElement("div");
  el.className = "msg " + role;
  el.textContent = content;
  $("messages").append(el);
  el.scrollIntoView({ block: "nearest" });
  return el;
}
function openSession(session) {
  current = session;
  $("messages").replaceChildren();
  current.forEach(show);
  enter();
}
$("new").onclick = () => openSession([]);
$("history").onclick = () => {
  const box = $("past").querySelector("div");
  box.textContent = sessions.length ? "" : "아직 대화가 없습니다.";
  for (const session of sessions) {
    const b = document.createElement("button");
    b.textContent = session[0].content.slice(0, 40);
    b.onclick = () => {
      $("past").close();
      openSession(session);
    };
    box.append(b);
  }
  $("past").showModal();
};
prompt.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (!controller) $("chat").requestSubmit();
  }
};
function busy(value) {
  for (const b of document.querySelectorAll("main button:not(#send)"))
    b.disabled = value;
  icon($("send").firstElementChild, value ? "square" : "arrow-up");
  $("send").ariaLabel = value ? "중지" : "전송";
}
const destinations = new WeakMap();
$("chat").onsubmit = async (e) => {
  e.preventDefault();
  if (controller) {
    controller.abort();
    return;
  }
  if (!config) return $("settings").showModal();
  const content = prompt.value.trim();
  if (!content) return prompt.focus();
  if (
    current.length &&
    destinations.get(current) !== config.base &&
    !confirm("기존 대화를 " + config.base + "에 전송할까요?")
  )
    return;
  destinations.set(current, config.base);
  enter();
  if (!current.length) sessions.unshift(current);
  const user = { role: "user", content };
  current.push(user);
  show(user);
  prompt.value = "";
  const note = (text) => show({ role: "note", content: text });
  const waiting = note("답변을 기다리는 중…");
  controller = new AbortController();
  busy(true);
  try {
    const answer = await agent({
      config,
      messages: [...current],
      tools: enabled ? [...files(root), ...remote] : [],
      approve,
      report: note,
      signal: controller.signal,
    });
    const msg = { role: "assistant", content: answer };
    current.push(msg);
    show(msg);
  } catch (e) {
    note(controller.signal.aborted ? "중지했습니다." : error(e));
  } finally {
    waiting.remove();
    controller = null;
    busy(false);
    prompt.focus();
  }
};

const editor = $("editor"),
  entries = $("entries"),
  fileStatus = editor.querySelector("output");
async function refresh() {
  const rows = await files(root)[0].run();
  entries.replaceChildren(
    new Option("새 파일", ""),
    ...rows
      .filter(([, kind]) => kind === "file")
      .map(([name]) => new Option(name, name)),
  );
}
$("workspace").onclick = async () => {
  $("location").textContent = root
    ? "연결된 폴더 · " + root.name
    : "이 브라우저 전용 저장소 · 사이트 데이터 삭제 시 사라집니다.";
  fileStatus.textContent = $("path").value = $("content").value = "";
  editor.showModal();
  entries.replaceChildren();
  try {
    await refresh();
  } catch (e) {
    fileStatus.textContent = error(e);
  }
};
entries.onchange = async () => {
  const path = ($("path").value = entries.value);
  fileStatus.textContent = $("content").value = "";
  if (!path) return;
  try {
    const content = await files(root)[1].run({ path });
    if (entries.value === path) $("content").value = content;
  } catch (e) {
    fileStatus.textContent = error(e);
  }
};
$("save").onclick = async () => {
  const path = $("path").value,
    content = $("content").value;
  if (!path || !confirm(path + "에 저장할까요? 기존 파일은 덮어씁니다."))
    return;
  try {
    await files(root)[2].run({ path, content });
    await refresh();
    entries.value = path;
    fileStatus.textContent = "저장했습니다.";
  } catch (e) {
    fileStatus.textContent = error(e);
  }
};
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([$("content").value], { type: "text/plain" }),
  );
  a.download = $("path").value.split("/").pop() || "notes.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
