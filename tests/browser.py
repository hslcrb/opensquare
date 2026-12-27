"""Run against a local static server. No API credentials needed."""
import json
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(sys.argv[1] if len(sys.argv)>1 else "http://localhost:3000")
    assert page.evaluate("document.body.scrollWidth") == 390
    calls = []

    def model(route):
        req = route.request
        if req.method == "GET":
            return route.fulfill(json={"data":[{"id":"mock"}]})
        body = req.post_data_json
        last = body["messages"][-1]
        msg = {"role":"assistant","content":"완료"}
        if last["role"]=="user" and body.get("tools"):
            name = last["content"]
            assert name in [t["function"]["name"] for t in body["tools"]]
            args = {"path":"test.txt","content":"hello"} if name=="write_file" else {}
            msg.update(content=None,tool_calls=[{"type":"function","id":"a","function":{"name":name,"arguments":json.dumps(args)}}])
        elif last["role"]=="tool":
            msg["content"]=last["content"]
        route.fulfill(json={"choices":[{"message":msg}]})

    def mcp(route):
        req = route.request.post_data_json
        method = req["method"]
        calls.append(method)
        if method == "notifications/initialized":
            return route.fulfill(status=202)
        result = {"initialize":{"protocolVersion":"2025-06-18"},
            "tools/list":{"tools":[{"name":"ping","inputSchema":{"type":"object"}}]},
            "tools/call":{"content":[{"type":"text","text":"pong"}]}}[method]
        reply = {"id":req["id"],"jsonrpc":"2.0","result":result}
        if method=="tools/call":
            return route.fulfill(content_type="text/event-stream",body="data: "+json.dumps(reply)+"\n\n")
        route.fulfill(json=reply)

    page.route("https://api.openai.com/**",model)
    page.route("https://example.com/mcp",mcp)
    page.click("[data-q]:first-child")
    page.click("#send")
    page.fill("#key","mock")
    page.locator("#key").blur()
    page.wait_for_selector("#list")
    page.click("#apply")
    page.click("#send")
    page.wait_for_selector(".assistant")
    assert page.inner_text(".assistant")=="완료"
    page.click("#new")
    page.click("#history")
    page.click("#past div button")
    assert page.inner_text(".assistant")=="완료"
    page.click("#mode")

    def run(name,decision,expected):
        n=page.locator(".assistant").count()
        page.fill("#prompt",name)
        page.click("#send")
        page.click(f'#approval [value="{decision}"]')
        response=page.locator(".assistant").nth(n).inner_text()
        assert expected in response, response

    run("write_file","no","Denied")
    assert page.evaluate("async()=>Array.fromAsync((await navigator.storage.getDirectory()).keys())")==[]
    run("write_file","yes","Saved")
    assert page.evaluate("async()=> (await (await (await navigator.storage.getDirectory()).getFileHandle('test.txt')).getFile()).text()")=="hello"
    page.click("#workspace")
    page.select_option("#entries","test.txt")
    expect(page.locator("#content")).to_have_value("hello")
    page.click("#editor .close")
    page.click("#mcp")
    page.fill("#endpoint","https://example.com/mcp")
    page.click("#connect")
    page.wait_for_selector("#connection output:has-text('ping')")
    page.click("#connection .close")
    run("mcp_0","no","Denied")
    assert "tools/call" not in calls
    run("mcp_0","yes","pong")
    assert calls==["initialize","notifications/initialized","tools/list","tools/call"]
    assert not errors, errors
    print("PASS model discovery, chat, history, OPFS, approvals, MCP JSON and SSE")
