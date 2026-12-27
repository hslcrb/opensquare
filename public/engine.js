export function endpoint(input) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
  )
    throw Error("HTTPS 주소를 입력하세요.");
  if (url.username || url.password || url.hash || url.search)
    throw Error("인증 정보나 쿼리가 없는 주소를 사용하세요.");
  return url.href.replace(/\/$/, "");
}
export async function request({ base, key }, path, body, signal) {
  const res = await fetch(endpoint(base) + path, {
    signal,
    redirect: "error",
    credentials: "omit",
    headers: {
      ...(key ? { Authorization: "Bearer " + key } : {}),
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
  });
  if (!res.ok)
    throw Error(
      "API 응답 " + res.status + " · 키, 모델 ID와 사용 한도를 확인하세요.",
    );
  return res.json();
}
export async function connectMcp(input) {
  const url = endpoint(input);
  let session,
    id = 0,
    version;
  async function rpc(method, params, signal = AbortSignal.timeout(20000)) {
    const notification = method.startsWith("notifications/");
    const n = ++id;
    const res = await fetch(url, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(session ? { "Mcp-Session-Id": session } : {}),
        ...(version ? { "MCP-Protocol-Version": version } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: notification ? undefined : n,
        method,
        params,
      }),
    });
    if (!res.ok) throw Error("MCP HTTP " + res.status);
    session = res.headers.get("Mcp-Session-Id") || session;
    if (notification) return;
    function result(data) {
      if (data.id !== n || data.error)
        throw Error(data.error?.message || "MCP 응답 오류");
      return data.result;
    }
    if (res.headers.get("Content-Type")?.includes("text/event-stream")) {
      let buffer = "";
      for await (const part of res.body.pipeThrough(new TextDecoderStream())) {
        buffer += part;
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop();
        for (const event of events) {
          const raw = event
            .split(/\r?\n/)
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5))
            .join("\n");
          if (raw) {
            const data = JSON.parse(raw);
            if (data.id === n) return result(data);
          }
        }
      }
      throw Error("MCP 연결이 종료됐습니다.");
    }
    return result(await res.json());
  }
  version = (
    await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "OpenSquare", version: "0.1" },
    })
  ).protocolVersion;
  await rpc("notifications/initialized", {});
  const { tools } = await rpc("tools/list", {});
  return tools.map(({ name, description, inputSchema }, i) => ({
    name: "mcp_" + i,
    description: name + " " + (description || ""),
    parameters: inputSchema,
    label: url + " · " + name,
    run: (args, signal) => rpc("tools/call", { name, arguments: args }, signal),
  }));
}
export function files(root) {
  const dir = async () => root || (await navigator.storage.getDirectory());
  async function file(path, create = false) {
    if (typeof path !== "string" || /[\\:\x00-\x1f]/.test(path))
      throw Error("Invalid path");
    const parts = path.split("/");
    if (parts.some((p) => !p || p === "." || p === ".."))
      throw Error("Invalid path");
    const leaf = parts.pop();
    let d = await dir();
    for (const p of parts) d = await d.getDirectoryHandle(p);
    return d.getFileHandle(leaf, { create });
  }
  function tool(name, description, keys, run) {
    return {
      name,
      description,
      label: (root?.name || "브라우저 작업 폴더") + " · " + name,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          keys.map((k) => [k, { type: "string" }]),
        ),
        required: keys,
      },
      run,
    };
  }
  return [
    tool("list_files", "List workspace root", [], async () => {
      let out = [];
      for await (const handle of (await dir()).values())
        out.push([handle.name, handle.kind]);
      return out;
    }),
    tool(
      "read_file",
      "Read UTF-8 text by relative path",
      ["path"],
      async ({ path }) => {
        const f = await (await file(path)).getFile();
        if (f.size > 100000) throw Error("100 KB limit");
        return f.text();
      },
    ),
    tool(
      "write_file",
      "Create or replace UTF-8 file by relative path",
      ["path", "content"],
      async ({ path, content }) => {
        if (typeof content !== "string" || new Blob([content]).size > 100000)
          throw Error("Invalid content or over 100 KB");
        const w = await (await file(path, true)).createWritable();
        await w.write(content);
        await w.close();
        return "Saved";
      },
    ),
  ];
}
export async function agent({
  config,
  messages,
  tools,
  approve,
  report,
  signal,
}) {
  for (let step = 0; step < 8; step++) {
    const body = { model: config.model, messages };
    if (tools.length)
      body.tools = tools.map(({ name, description, parameters }) => ({
        type: "function",
        function: { name, description, parameters },
      }));
    const response = await request(config, "/chat/completions", body, signal);
    const msg = response.choices?.[0]?.message;
    if (!msg) throw Error("응답 형식을 확인하세요.");
    if (!msg.tool_calls?.length) {
      if (typeof msg.content !== "string")
        throw Error("텍스트 응답이 없습니다.");
      return msg.content;
    }
    messages.push(msg);
    for (const call of msg.tool_calls) {
      signal.throwIfAborted();
      const tool = tools.find((t) => t.name === call.function.name);
      let result = "Denied";
      try {
        const args = JSON.parse(call.function.arguments);
        if (tool && (await approve(tool.label, args))) {
          signal.throwIfAborted();
          result = JSON.stringify(await tool.run(args, signal));
          report(tool.label + " · 실행 완료");
        } else report("실행 거절");
      } catch (e) {
        result = "Error: " + e.message;
        report(result);
      }
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: result.slice(0, 105000),
      });
    }
  }
  throw Error("도구 호출 8단계에 도달했습니다.");
}
