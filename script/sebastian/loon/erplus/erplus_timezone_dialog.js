/**
 * file: erplus_timezone_dialog.js
 * desc: 考勤页 userTimeZone offset ±5 分钟测试（Dialog 确认后 PATCH）
 * author: Sebastian
 */

function runtimePatch() {
    if (window.__oaTimezoneDialog) return;
    window.__oaTimezoneDialog = true;

    var FAB_ID = "oa-tz-fab";
    var MODAL_ID = "oa-tz-modal";

    function pad(value) {
        return (value < 10 ? "0" : "") + value;
    }

    function formatUtc(date) {
        return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" +
            pad(date.getUTCDate()) + " " + pad(date.getUTCHours()) + ":" +
            pad(date.getUTCMinutes()) + ":" + pad(date.getUTCSeconds()) + " +0000";
    }

    function formatGmt(offsetSeconds) {
        var sign = offsetSeconds >= 0 ? "+" : "-";
        var absolute = Math.abs(offsetSeconds);
        var hours = Math.floor(absolute / 3600);
        var minutes = Math.floor((absolute % 3600) / 60);
        return "GMT" + sign + hours + (minutes ? ":" + pad(minutes) : "");
    }

    function formatLocal(date, offsetSeconds) {
        var local = new Date(date.getTime() + offsetSeconds * 1000);
        return local.getUTCFullYear() + "-" + pad(local.getUTCMonth() + 1) + "-" +
            pad(local.getUTCDate()) + " " + pad(local.getUTCHours()) + ":" +
            pad(local.getUTCMinutes()) + ":" + pad(local.getUTCSeconds());
    }

    function getIanaZone() {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai";
        } catch (e) {
            return "Asia/Shanghai";
        }
    }

    function getIdentity() {
        var appData = window.$AppData || {};
        var root = document.querySelector("#app");
        var vm = root && root.__vue__;
        var state = vm && vm.$store && vm.$store.state || {};
        var userInfo = state.userInfo || appData.profile || appData.userInfo || {};
        var contactId = userInfo.id || userInfo.contactId || appData.contactId || "";
        var token = appData.accessToken || state.token || "";
        if (!token) {
            try {
                token = localStorage.getItem("token") || "";
            } catch (e) {
                token = "";
            }
        }
        return {
            contactId: String(contactId || ""),
            token: String(token || "")
        };
    }

    function makeBase() {
        var now = new Date();
        var offset = -now.getTimezoneOffset() * 60;
        var iana = getIanaZone();
        return {
            now: now,
            baseOffset: offset,
            utc: formatUtc(now),
            iana: iana,
            gmt: formatGmt(offset)
        };
    }

    function buildValue(base, offset) {
        // 只替换最后的 offset 秒数；时间、IANA、GMT 文本保持 dialog 打开时的值。
        return base.utc + " " + base.iana + " (" + base.gmt + ") offset " + offset;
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
        tip.textContent = "只修改 offset 后面的秒数，其他内容保持不变。";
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
        buttonRow.style.cssText = "display:flex;gap:10px;margin-bottom:12px;";
        var minus = document.createElement("button");
        var plus = document.createElement("button");
        [minus, plus].forEach(function (button, index) {
            button.type = "button";
            button.textContent = index === 0 ? "-5 分钟" : "+5 分钟";
            button.style.cssText = "flex:1;padding:9px 0;border:1px solid #4a90e2;border-radius:8px;" +
                "background:#fff;color:#4a90e2;font-size:14px;";
        });
        buttonRow.appendChild(minus);
        buttonRow.appendChild(plus);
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

        function send() {
            var contactId = contactInput.value.trim();
            var token = identity.token;
            if (!contactId) {
                setStatus(status, "请输入 contactId", false);
                return;
            }
            if (!token) {
                setStatus(status, "未获取到 token，无法发送", false);
                return;
            }

            var offset = base.baseOffset + delta;
            var payload = { userTimeZone: buildValue(base, offset) };
            var authorization = token.indexOf("Bearer ") === 0 ? token : "Bearer " + token;

            confirm.disabled = true;
            setStatus(status, "发送中...");
            fetch("/api/v1/contacts/" + encodeURIComponent(contactId) + "/setting", {
                method: "PATCH",
                credentials: "include",
                headers: {
                    "Authorization": authorization,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            }).then(function (response) {
                return response.text().then(function (text) {
                    setStatus(status, "HTTP " + response.status + " " + text.slice(0, 500), response.ok);
                });
            }).catch(function (error) {
                setStatus(status, "请求失败：" + (error && error.message || error), false);
            }).then(function () {
                confirm.disabled = false;
            });
        }

        minus.addEventListener("click", function () {
            delta -= 300;
            render();
        });
        plus.addEventListener("click", function () {
            delta += 300;
            render();
        });
        cancel.addEventListener("click", close);
        confirm.addEventListener("click", send);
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
