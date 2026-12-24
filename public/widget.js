/* Clarivance website chat. Add to any website:
   <script src="https://YOUR-APP/widget.js" data-key="YOUR_WIDGET_KEY" async></script> */
(function () {
  var script = document.currentScript;
  if (!script || window.__clarivanceChat) return;
  var key = script.getAttribute("data-key");
  if (!key || !/^[0-9a-f]{8,64}$/.test(key)) return;
  window.__clarivanceChat = true;
  var origin = new URL(script.src).origin;
  var color = script.getAttribute("data-color") || "#5a45e0";
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) color = "#5a45e0";

  var button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Chat with us");
  button.innerHTML =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  button.style.cssText =
    "position:fixed;right:20px;bottom:20px;z-index:2147483646;width:60px;height:60px;border-radius:50%;border:0;cursor:pointer;" +
    "display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(0,0,0,.2);background:" + color;

  var frame = null;
  function open() {
    if (!frame) {
      frame = document.createElement("iframe");
      frame.src = origin + "/chat/" + key + "?embed=1";
      frame.title = "Chat";
      frame.style.cssText =
        "position:fixed;right:20px;bottom:92px;z-index:2147483647;width:380px;height:600px;max-width:calc(100vw - 24px);" +
        "max-height:calc(100vh - 112px);border:0;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.25);background:#fff";
      if (window.innerWidth < 480) {
        frame.style.cssText += ";right:0;bottom:0;width:100vw;height:100dvh;max-width:none;max-height:none;border-radius:0";
      }
      document.body.appendChild(frame);
    }
    frame.style.display = "block";
    if (window.innerWidth < 480) button.style.display = "none";
  }
  function close() {
    if (frame) frame.style.display = "none";
    button.style.display = "flex";
  }
  button.addEventListener("click", function () {
    if (frame && frame.style.display !== "none") close(); else open();
  });
  window.addEventListener("message", function (e) {
    if (e.origin === origin && e.data && e.data.type === "clarivance-chat-close") close();
  });
  (document.body ? Promise.resolve() : new Promise(function (r) { document.addEventListener("DOMContentLoaded", r); })).then(function () {
    document.body.appendChild(button);
  });
})();
