/**
 * file: erplus_timezone_dialog.js
 * desc: 按当前手机时区，进入考勤页自动重置 userTimeZone，Dialog ±5/±30 分钟确认后 PATCH
 * author: Sebastian
 */

function runtimePatch() {
    if (window.__oaTimezoneDialog) return;
    window.__oaTimezoneDialog = true;

    var FAB_ID = "oa-tz-fab";
    var MODAL_ID = "oa-tz-modal";
    var autoResetStarted = false;
    var autoResetPromise = null;

    function pad(value) {
        return (value < 10 ? "0" : "") + value;
    }

    function formatUtc(date) {
        return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" +
            pad(date.getUTCDate()) + " " + pad(date.getUTCHours()) + ":" +
            pad(date.getUTCMinutes()) + ":" + pad(date.getUTCSeconds()) + " +0000";
    }

    function formatLocal(date, offsetSeconds) {
        var local = new Date(date.getTime() + offsetSeconds * 1000);
        return local.getUTCFullYear() + "-" + pad(local.getUTCMonth() + 1) + "-" +
            pad(local.getUTCDate()) + " " + pad(local.getUTCHours()) + ":" +
            pad(local.getUTCMinutes()) + ":" + pad(local.getUTCSeconds());
    }

    function getIdentity() {
        var appData = window.$AppData || {};
        var root = document.querySelector("#app");
        var vm = root && root.__vue__;
        var state = vm && vm.$store && vm.$store.state || {};
        var profile = appData.profile || appData.userInfo || {};
        var userInfo = state.userInfo || {};
        var contactId = userInfo.id || userInfo.contactId ||
            profile.id || profile.contactId || appData.contactId || "";
        var token = appData.accessToken || state.token || "";
        if (!token) {
            try {
                token = localStorage.getItem("token") || localStorage.getItem("accessToken") || "";
            } catch (e) {
                token = "";
            }
        }
        return {
            contactId: String(contactId || ""),
            token: String(token || "")
        };
    }

    function formatGmt(offsetSeconds) {
        var sign = offsetSeconds >= 0 ? "+" : "-";
        var absolute = Math.abs(offsetSeconds);
        var hours = Math.floor(absolute / 3600);
        var minutes = Math.floor((absolute % 3600) / 60);
        return "GMT" + sign + hours + (minutes ? ":" + pad(minutes) : "");
    }

    function getIanaZone() {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai";
        } catch (e) {
            return "Asia/Shanghai";
        }
    }

    function makeBase() {
        var now = new Date();
        var offset = -now.getTimezoneOffset() * 60;
        return {
            now: now,
            baseOffset: offset,
            utc: formatUtc(now),
            iana: getIanaZone(),
            gmt: formatGmt(offset)
        };
    }

    function buildValue(base, offset) {
        // 固定 UTC 时间、IANA、GMT 文本，只替换最后的 offset 秒数。
        return base.utc + " " + base.iana + " (" + base.gmt + ") offset " + offset;
    }

    function patchRequest(contactId, token, value) {
        var authorization = token.indexOf("Bearer ") === 0 ? token : "Bearer " + token;
        return fetch("/api/v1/contacts/" + encodeURIComponent(contactId) + "/setting", {
            method: "PATCH",
            credentials: "include",
            headers: {
                "Authorization": authorization,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ userTimeZone: value })
        }).then(function (response) {
            return response.text().then(function (text) {
                return {
                    status: response.status,
                    ok: response.ok,
                    text: text
                };
            });
        });
    }

    function waitForIdentity(timeoutMs) {
        return new Promise(function (resolve) {
            var startedAt = Date.now();
            (function check() {
                var identity = getIdentity();
                if ((identity.token && identity.contactId) || Date.now() - startedAt >= timeoutMs) {
                    resolve(identity);
                    return;
                }
                setTimeout(check, 250);
            })();
        });
    }

    function isAppEnv() {
        return Boolean(
            window.$AppData ||
            (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.iOS) ||
            window.Android
        );
    }

    function startAutoReset() {
        if (autoResetStarted) return;
        autoResetStarted = true;

        // 浏览器里没有 AppData / JSBridge 时拿不到 token，跳过自动重置。
        if (!isAppEnv()) {
            autoResetPromise = Promise.resolve(null);
            return;
        }

        autoResetPromise = waitForIdentity(5000).then(function (identity) {
            if (!identity.token || !identity.contactId) return null;
            var base = makeBase();
            var value = buildValue(base, base.baseOffset);
            return patchRequest(identity.contactId, identity.token, value).then(function (result) {
                console.log("[OA timezone] auto reset:", result.status, result.text);
                return result;
            }).catch(function (error) {
                console.warn("[OA timezone] auto reset failed:", error);
                return null;
            });
        });
    }

    function setStatus(element, text, ok) {
        element.textContent = text;
        element.style.color = ok === false ? "#d93025" : (ok === true ? "#188038" : "#8a6d3b");
    }

    function openDialog() {
        if (document.getElementById(MODAL_ID)) return;

        var base = makeBase();
        var delta = 0;
        var identity = getIdentity();

        var overlay = document.createElement("div");
        overlay.id = MODAL_ID;
        overlay.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:1000000;" +
            "background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;";

        var panel = document.createElement("div");
        panel.style.cssText = "width:88%;max-width:370px;max-height:82vh;overflow:auto;background:#fff;" +
            "border-radius:12px;padding:18px;box-sizing:border-box;font-size:14px;color:#333;" +
            "box-shadow:0 8px 30px rgba(0,0,0,.25);";
        overlay.appendChild(panel);

        var title = document.createElement("div");
        title.textContent = "userTimeZone 偏移测试";
        title.style.cssText = "font-size:17px;font-weight:600;margin-bottom:8px;";
        panel.appendChild(title);

        var tip = document.createElement("div");
        tip.textContent = "按当前手机时区；进入页面会自动重置一次。只修改 offset 后面的秒数，其他内容保持不变。";
        tip.style.cssText = "font-size:12px;color:#888;line-height:1.5;margin-bottom:12px;";
        panel.appendChild(tip);

        var info = document.createElement("div");
        info.style.cssText = "font-size:12px;line-height:1.7;background:#f7f7f7;border-radius:8px;" +
            "padding:10px;word-break:break-all;margin-bottom:12px;";
        panel.appendChild(info);

        var contactRow = document.createElement("div");
        contactRow.style.cssText = "display:flex;align-items:center;gap:8px;margin-bottom:12px;";
        var contactLabel = document.createElement("span");
        contactLabel.textContent = "contactId";
        contactLabel.style.cssText = "font-size:12px;color:#666;white-space:nowrap;";
        var contactInput = document.createElement("input");
        contactInput.value = identity.contactId;
        contactInput.placeholder = "请输入 contactId";
        contactInput.style.cssText = "flex:1;min-width:0;border:1px solid #ddd;border-radius:6px;" +
            "padding:7px 8px;font-size:13px;box-sizing:border-box;";
        contactRow.appendChild(contactLabel);
        contactRow.appendChild(contactInput);
        panel.appendChild(contactRow);

        var tokenState = document.createElement("div");
        tokenState.textContent = identity.token ? "token 已获取" : "token 未获取";
        tokenState.style.cssText = "font-size:12px;margin-bottom:12px;color:" +
            (identity.token ? "#188038" : "#d93025") + ";";
        panel.appendChild(tokenState);

        var buttonRow = document.createElement("div");
        buttonRow.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;";
        var adjustments = [
            { label: "-30 分钟", delta: -1800 },
            { label: "-5 分钟", delta: -300 },
            { label: "+5 分钟", delta: 300 },
            { label: "+30 分钟", delta: 1800 }
        ];
        adjustments.forEach(function (adjustment) {
            var button = document.createElement("button");
            button.type = "button";
            button.textContent = adjustment.label;
            button.style.cssText = "padding:9px 0;border:1px solid #4a90e2;border-radius:8px;" +
                "background:#fff;color:#4a90e2;font-size:13px;";
            button.addEventListener("click", function () {
                delta += adjustment.delta;
                render();
            });
            buttonRow.appendChild(button);
        });
        panel.appendChild(buttonRow);

        var status = document.createElement("div");
        status.style.cssText = "font-size:12px;line-height:1.5;min-height:18px;margin-bottom:12px;" +
            "word-break:break-all;";
        panel.appendChild(status);

        var actionRow = document.createElement("div");
        actionRow.style.cssText = "display:flex;gap:10px;justify-content:flex-end;";
        var cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "取消";
        cancel.style.cssText = "padding:9px 18px;border:1px solid #ddd;border-radius:8px;" +
            "background:#fff;color:#666;font-size:14px;";
        var confirm = document.createElement("button");
        confirm.type = "button";
        confirm.textContent = "确认发送";
        confirm.style.cssText = "padding:9px 18px;border:none;border-radius:8px;" +
            "background:#4a90e2;color:#fff;font-size:14px;";
        actionRow.appendChild(cancel);
        actionRow.appendChild(confirm);
        panel.appendChild(actionRow);

        function render() {
            var offset = base.baseOffset + delta;
            info.innerHTML = "";
            [
                ["UTC 时间", base.utc],
                ["时区", base.iana + "（" + base.gmt + "）"],
                ["基准 offset", base.baseOffset + " 秒"],
                ["当前 offset", offset + " 秒（" + (delta >= 0 ? "+" : "") + delta / 60 + " 分钟）"],
                ["调整后本地时间", formatLocal(base.now, offset)]
            ].forEach(function (item) {
                var row = document.createElement("div");
                var label = document.createElement("span");
                label.textContent = item[0] + "：";
                label.style.color = "#888";
                var value = document.createElement("span");
                value.textContent = item[1];
                value.style.color = "#333";
                value.style.fontWeight = item[0] === "当前 offset" || item[0] === "调整后本地时间" ? "600" : "400";
                row.appendChild(label);
                row.appendChild(value);
                info.appendChild(row);
            });
            var valueRow = document.createElement("div");
            valueRow.style.cssText = "margin-top:6px;padding-top:6px;border-top:1px dashed #ddd;";
            valueRow.textContent = buildValue(base, offset);
            info.appendChild(valueRow);
        }

        function close() {
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }

        function doSend() {
            var latest = getIdentity();
            var contactId = contactInput.value.trim() || latest.contactId;
            var token = latest.token || identity.token;
            if (!contactId) {
                setStatus(status, "请输入 contactId", false);
                confirm.disabled = false;
                return;
            }
            if (!token) {
                setStatus(status, "未获取到 token，无法发送", false);
                confirm.disabled = false;
                return;
            }

            var offset = base.baseOffset + delta;
            var payloadValue = buildValue(base, offset);
            setStatus(status, "发送中...");
            patchRequest(contactId, token, payloadValue).then(function (result) {
                setStatus(status, "HTTP " + result.status + " " + result.text.slice(0, 500), result.ok);
            }).catch(function (error) {
                setStatus(status, "请求失败：" + (error && error.message || error), false);
            }).then(function () {
                confirm.disabled = false;
            });
        }

        cancel.addEventListener("click", close);
        confirm.addEventListener("click", function () {
            confirm.disabled = true;
            setStatus(status, "等待进入重置完成...");
            var wait = autoResetPromise || Promise.resolve(null);
            wait.then(doSend, doSend);
        });
        overlay.addEventListener("click", function (event) {
            if (event.target === overlay) close();
        });

        render();
        document.body.appendChild(overlay);
    }

    function addFab() {
        if (document.getElementById(FAB_ID) || !document.body) return;
        var fab = document.createElement("div");
        fab.id = FAB_ID;
        fab.textContent = "时区";
        fab.style.cssText = "position:fixed;right:12px;bottom:120px;z-index:999998;" +
            "padding:8px 11px;border-radius:18px;background:#4a90e2;color:#fff;" +
            "font-size:12px;line-height:1;box-shadow:0 2px 8px rgba(0,0,0,.25);";
        fab.addEventListener("click", openDialog);
        document.body.appendChild(fab);
    }

    startAutoReset();
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", addFab);
    } else {
        addFab();
    }
}

let body = $response.body;

if (body && body.indexOf("__oaTimezoneDialog") === -1) {
    try {
        body += "\n;(" + runtimePatch.toString() + ")();\n";
        $done({ body });
    } catch (e) {
        $done({ body });
    }
} else {
    $done(body ? { body } : {});
}
