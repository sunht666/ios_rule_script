/**
 * file: erplus_timezone_dialog.js
 * desc: 按当前手机时区，进入考勤页自动重置 userTimeZone，滑轮选择时区并确认后 PATCH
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

    var TIME_ZONES = [
        { iana: "Asia/Shanghai", label: "北京", offset: 28800 },
        { iana: "Asia/Hong_Kong", label: "香港", offset: 28800 },
        { iana: "Asia/Taipei", label: "台北", offset: 28800 },
        { iana: "Asia/Singapore", label: "新加坡", offset: 28800 },
        { iana: "Asia/Tokyo", label: "东京", offset: 32400 },
        { iana: "Asia/Seoul", label: "首尔", offset: 32400 },
        { iana: "Asia/Bangkok", label: "曼谷", offset: 25200 },
        { iana: "Asia/Jakarta", label: "雅加达", offset: 25200 },
        { iana: "Asia/Kolkata", label: "印度", offset: 19800 },
        { iana: "Asia/Kathmandu", label: "尼泊尔", offset: 20700 },
        { iana: "Asia/Dubai", label: "迪拜", offset: 14400 },
        { iana: "Asia/Riyadh", label: "利雅得", offset: 10800 },
        { iana: "Asia/Tehran", label: "德黑兰", offset: 12600 },
        { iana: "Europe/Moscow", label: "莫斯科", offset: 10800 },
        { iana: "Europe/Istanbul", label: "伊斯坦布尔", offset: 10800 },
        { iana: "Europe/Berlin", label: "柏林", offset: 3600 },
        { iana: "Europe/Paris", label: "巴黎", offset: 3600 },
        { iana: "Europe/London", label: "伦敦", offset: 0 },
        { iana: "Africa/Cairo", label: "开罗", offset: 7200 },
        { iana: "Africa/Johannesburg", label: "约翰内斯堡", offset: 7200 },
        { iana: "America/New_York", label: "纽约", offset: -18000 },
        { iana: "America/Chicago", label: "芝加哥", offset: -21600 },
        { iana: "America/Denver", label: "丹佛", offset: -25200 },
        { iana: "America/Los_Angeles", label: "洛杉矶", offset: -28800 },
        { iana: "America/Vancouver", label: "温哥华", offset: -28800 },
        { iana: "America/Mexico_City", label: "墨西哥城", offset: -21600 },
        { iana: "America/Sao_Paulo", label: "圣保罗", offset: -10800 },
        { iana: "America/Argentina/Buenos_Aires", label: "布宜诺斯艾利斯", offset: -10800 },
        { iana: "America/St_Johns", label: "纽芬兰", offset: -12600 },
        { iana: "Pacific/Honolulu", label: "檀香山", offset: -36000 },
        { iana: "Pacific/Auckland", label: "奥克兰", offset: 43200 },
        { iana: "Australia/Sydney", label: "悉尼", offset: 36000 },
        { iana: "Australia/Adelaide", label: "阿德莱德", offset: 34200 },
        { iana: "Australia/Perth", label: "珀斯", offset: 28800 },
        { iana: "Pacific/Chatham", label: "查塔姆", offset: 45900 },
        { iana: "UTC", label: "UTC", offset: 0 }
    ];

    function getZoneOffsetSeconds(iana, date) {
        try {
            var parts = new Intl.DateTimeFormat("en-US", {
                timeZone: iana,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: false,
                hourCycle: "h23"
            }).formatToParts(date);
            var map = {};
            parts.forEach(function (part) {
                if (part.type !== "literal") map[part.type] = part.value;
            });
            var asUtc = Date.UTC(
                Number(map.year),
                Number(map.month) - 1,
                Number(map.day),
                Number(map.hour) % 24,
                Number(map.minute),
                Number(map.second)
            );
            return Math.round((asUtc - date.getTime()) / 60000) * 60;
        } catch (e) {
            return null;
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

    function buildValue(base, zone) {
        return base.utc + " " + zone.iana + " (" + formatGmt(zone.offset) + ") offset " + zone.offset;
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
            var value = buildValue(base, { iana: base.iana, offset: base.baseOffset });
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
        var zones = TIME_ZONES.slice();
        var currentIana = getIanaZone();
        var currentIndex = -1;
        for (var i = 0; i < zones.length; i++) {
            if (zones[i].iana === currentIana) {
                currentIndex = i;
                break;
            }
        }
        if (currentIndex === -1) {
            zones.unshift({ iana: currentIana, label: "当前时区", offset: base.baseOffset });
            currentIndex = 0;
        }
        var offsets = zones.map(function (zone) {
            var offset = getZoneOffsetSeconds(zone.iana, base.now);
            return offset === null ? zone.offset : offset;
        });
        offsets[currentIndex] = base.baseOffset;
        var selectedIndex = currentIndex;
        var initialScrollTimer = null;

        if (!document.getElementById("oa-tz-style")) {
            var style = document.createElement("style");
            style.id = "oa-tz-style";
            style.textContent = ".oa-tz-wheel::-webkit-scrollbar{display:none}.oa-tz-wheel{scrollbar-width:none;}";
            (document.head || document.documentElement).appendChild(style);
        }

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
        title.textContent = "选择时区";
        title.style.cssText = "font-size:17px;font-weight:600;margin-bottom:6px;";
        panel.appendChild(title);

        var hint = document.createElement("div");
        hint.textContent = "左右滑动选择时区";
        hint.style.cssText = "font-size:12px;color:#999;margin-bottom:10px;";
        panel.appendChild(hint);

        var info = document.createElement("div");
        info.style.cssText = "font-size:15px;line-height:1.8;background:#f7f7f7;border-radius:8px;" +
            "padding:14px;margin-bottom:12px;";
        panel.appendChild(info);

        var wheelWrap = document.createElement("div");
        wheelWrap.style.cssText = "position:relative;margin-bottom:12px;";
        var wheel = document.createElement("div");
        wheel.className = "oa-tz-wheel";
        wheel.style.cssText = "display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;" +
            "-webkit-overflow-scrolling:touch;padding:0 calc(50% - 55px);box-sizing:border-box;";
        var items = [];
        zones.forEach(function (zone, index) {
            var item = document.createElement("div");
            item.style.cssText = "flex:0 0 110px;scroll-snap-align:center;text-align:center;" +
                "padding:10px 4px;border-radius:8px;background:#f7f7f7;color:#666;box-sizing:border-box;";
            var label = document.createElement("div");
            label.textContent = zone.label;
            label.style.cssText = "font-size:14px;line-height:1.4;";
            var gmt = document.createElement("div");
            gmt.textContent = formatGmt(offsets[index]);
            gmt.style.cssText = "font-size:11px;color:#999;line-height:1.4;";
            item.appendChild(label);
            item.appendChild(gmt);
            item.addEventListener("click", function () {
                if (initialScrollTimer) clearTimeout(initialScrollTimer);
                selectedIndex = index;
                scrollToIndex(index, true);
                render();
            });
            wheel.appendChild(item);
            items.push(item);
        });
        var centerFrame = document.createElement("div");
        centerFrame.style.cssText = "position:absolute;left:50%;top:0;bottom:0;width:110px;" +
            "transform:translateX(-50%);border:1px solid rgba(74,144,226,.45);" +
            "border-radius:8px;pointer-events:none;";
        wheelWrap.appendChild(wheel);
        wheelWrap.appendChild(centerFrame);
        panel.appendChild(wheelWrap);

        var status = document.createElement("div");
        status.style.cssText = "font-size:12px;line-height:1.5;min-height:18px;margin-bottom:12px;" +
            "word-break:break-all;";
        panel.appendChild(status);

        var actionRow = document.createElement("div");
        actionRow.style.cssText = "display:flex;gap:8px;align-items:center;";
        var restore = document.createElement("button");
        restore.type = "button";
        restore.textContent = "恢复默认";
        restore.style.cssText = "padding:9px 12px;border:1px solid #ddd;border-radius:8px;" +
            "background:#fff;color:#666;font-size:13px;";
        var spacer = document.createElement("div");
        spacer.style.flex = "1";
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
        actionRow.appendChild(restore);
        actionRow.appendChild(spacer);
        actionRow.appendChild(cancel);
        actionRow.appendChild(confirm);
        panel.appendChild(actionRow);

        function scrollToIndex(index, smooth) {
            var item = items[index];
            if (!item) return;
            var left = item.offsetLeft - (wheel.clientWidth - item.offsetWidth) / 2;
            if (wheel.scrollTo) {
                wheel.scrollTo({ left: left, behavior: smooth ? "smooth" : "auto" });
            } else {
                wheel.scrollLeft = left;
            }
        }

        var scrollTimer = null;
        function updateFromScroll() {
            var center = wheel.scrollLeft + wheel.clientWidth / 2;
            var best = 0;
            var bestDistance = Infinity;
            items.forEach(function (item, index) {
                var itemCenter = item.offsetLeft + item.offsetWidth / 2;
                var distance = Math.abs(itemCenter - center);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = index;
                }
            });
            if (best !== selectedIndex) {
                selectedIndex = best;
                render();
            }
        }

        function render() {
            var before = formatLocal(base.now, base.baseOffset);
            var after = formatLocal(base.now, offsets[selectedIndex]);
            info.innerHTML = "";
            [
                ["修改前", before],
                ["修改后", after]
            ].forEach(function (item) {
                var row = document.createElement("div");
                row.style.cssText = "display:flex;justify-content:space-between;gap:12px;";
                var label = document.createElement("span");
                label.textContent = item[0];
                label.style.color = "#888";
                var value = document.createElement("span");
                value.textContent = item[1];
                value.style.color = "#333";
                value.style.fontWeight = "600";
                row.appendChild(label);
                row.appendChild(value);
                info.appendChild(row);
            });
            items.forEach(function (item, index) {
                var selected = index === selectedIndex;
                item.style.background = selected ? "#e8f1fd" : "#f7f7f7";
                item.style.color = selected ? "#2f6fb3" : "#666";
                item.style.fontWeight = selected ? "600" : "400";
            });
        }

        function close() {
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }

        function doSend() {
            var latest = getIdentity();
            var contactId = latest.contactId;
            var token = latest.token;
            if (!contactId) {
                setStatus(status, "未获取到 contactId，无法发送", false);
                confirm.disabled = false;
                return;
            }
            if (!token) {
                setStatus(status, "未获取到 token，无法发送", false);
                confirm.disabled = false;
                return;
            }

            var zone = zones[selectedIndex];
            var payloadValue = buildValue(base, {
                iana: zone.iana,
                offset: offsets[selectedIndex]
            });
            setStatus(status, "发送中...");
            patchRequest(contactId, token, payloadValue).then(function (result) {
                setStatus(status, "HTTP " + result.status + " " + result.text.slice(0, 500), result.ok);
            }).catch(function (error) {
                setStatus(status, "请求失败：" + (error && error.message || error), false);
            }).then(function () {
                confirm.disabled = false;
            });
        }

        restore.addEventListener("click", function () {
            if (initialScrollTimer) clearTimeout(initialScrollTimer);
            selectedIndex = currentIndex;
            status.textContent = "";
            scrollToIndex(currentIndex, true);
            render();
        });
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
        wheel.addEventListener("scroll", function () {
            clearTimeout(scrollTimer);
            scrollTimer = setTimeout(updateFromScroll, 80);
        });

        render();
        document.body.appendChild(overlay);
        initialScrollTimer = setTimeout(function () {
            scrollToIndex(currentIndex, false);
        }, 0);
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
