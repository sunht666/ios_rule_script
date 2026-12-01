/**
 * file: erplus_attendance_album.js
 * desc: 大管加考勤拍照控件增加“相册”入口
 * author: Sebastian
 */

function runtimePatch() {
    var ROOT_SELECTOR = ".img-preview-group";
    var PLACEHOLDER_SELECTOR = ".img-preview-placeholder:not(.oa-album-placeholder)";
    var ALBUM_CLASS = "oa-album-placeholder";

    function findVm(root) {
        var node = root;
        while (node) {
            if (node.__vue__ && typeof node.__vue__.initAttachmentCallbackEvent === "function") {
                return node.__vue__;
            }
            node = node.parentElement;
        }
        return root.__vue__ || null;
    }

    function clickFileInput(root) {
        var input = root.querySelector('input[type="file"][accept*="image"]');
        if (input) input.click();
    }

    function openAlbum(root) {
        var vm = findVm(root);
        if (vm && vm.isInsideApp && typeof vm.takePhoto === "function" &&
            vm.$JSBridge && typeof vm.$JSBridge.invoke === "function") {
            var bridge = vm.$JSBridge;
            var originalInvoke = bridge.invoke;
            var patchedInvoke = function (payload) {
                if (payload && payload.params && payload.params.sourceType === "camera") {
                    payload.params.sourceType = "album";
                }
                return originalInvoke.call(bridge, payload);
            };
            // 复用页面自己的 takePhoto 参数（水印、地址、数量等），只把本次的 camera 改成 album。
            try {
                bridge.invoke = patchedInvoke;
                if (bridge.invoke !== patchedInvoke) throw new Error("bridge is not writable");
                vm.takePhoto();
            } catch (e) {
                clickFileInput(root);
            } finally {
                bridge.invoke = originalInvoke;
            }
            return;
        }

        clickFileInput(root);
    }

    function addAlbumButton(root) {
        var vm = findVm(root);
        var existing = root.querySelector("." + ALBUM_CLASS);
        if (vm && vm.isInsideApp === false) {
            if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
            return;
        }

        var placeholder = root.querySelector(PLACEHOLDER_SELECTOR);

        if (!placeholder) {
            if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
            return;
        }
        if (existing) return;

        var button = placeholder.cloneNode(true);
        button.classList.add(ALBUM_CLASS);
        button.removeAttribute("id");
        button.removeAttribute("onclick");
        button.textContent = "\u76f8\u518c";
        button.style.color = "#4a90e2";
        button.setAttribute("role", "button");
        button.setAttribute("aria-label", "\u4ece\u76f8\u518c\u9009\u62e9");
        button.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            openAlbum(root);
        });
        placeholder.parentNode.insertBefore(button, placeholder.nextSibling);
    }

    function scan() {
        var roots = document.querySelectorAll(ROOT_SELECTOR);
        for (var i = 0; i < roots.length; i++) addAlbumButton(roots[i]);
    }

    var scheduled = false;
    function scheduleScan() {
        if (scheduled) return;
        scheduled = true;
        setTimeout(function () {
            scheduled = false;
            scan();
        }, 50);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", scan);
    } else {
        scan();
    }
    if (typeof MutationObserver === "function") {
        new MutationObserver(scheduleScan).observe(document.documentElement, {
            childList: true,
            subtree: true
        });
    }
    window.addEventListener("pageshow", scheduleScan);
}

let body = $response.body;
const headers = $response.headers || {};
const contentType = (headers["Content-Type"] || headers["content-type"] || "").toLowerCase();

if (body && contentType.indexOf("text/html") !== -1 && body.indexOf("oa-album-placeholder") === -1) {
    try {
        const injection = "<script data-oa-album-patch>(" + runtimePatch.toString() + ")();</script>";
        const index = body.toLowerCase().lastIndexOf("</body>");
        body = index === -1 ? body + injection : body.slice(0, index) + injection + body.slice(index);
        $done({ body });
    } catch (e) {
        $done({ body });
    }
} else {
    $done(body ? { body } : {});
}
