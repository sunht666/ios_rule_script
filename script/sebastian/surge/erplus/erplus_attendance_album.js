/**
 * file: erplus_attendance_album.js
 * desc: 大管加考勤拍照控件增加“相册”入口（复用原有 Actionsheet）
 * author: Sebastian
 */

function runtimePatch() {
    var ROOT_SELECTOR = ".img-preview-group";
    var PLACEHOLDER_SELECTOR = ".img-preview-placeholder";
    var CAMERA_LABEL = "\u62cd\u7167";
    var ALBUM_LABEL = "\u76f8\u518c";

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
        if (!root) return;
        var input = root.querySelector('input[type="file"][accept*="image"]');
        if (input) input.click();
    }

    function openWithSource(vm, sourceType) {
        if (!vm || typeof vm.takePhoto !== "function") {
            clickFileInput(vm && vm.$el);
            return;
        }
        if (sourceType !== "album") {
            vm.takePhoto();
            return;
        }
        if (!vm.$JSBridge || typeof vm.$JSBridge.invoke !== "function") {
            clickFileInput(vm.$el);
            return;
        }

        var bridge = vm.$JSBridge;
        var originalInvoke = bridge.invoke;
        var patchedInvoke = function (payload) {
            if (sourceType === "album" && payload && payload.params &&
                payload.params.sourceType === "camera") {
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
            clickFileInput(vm.$el);
        } finally {
            bridge.invoke = originalInvoke;
        }
    }

    function showPicker(vm) {
        if (!vm) return;

        if (!vm.__oaAlbumMenuPatched) {
            var originalHandler = vm.handleAttachmentsActionSheetMenusClick;
            vm.handleAttachmentsActionSheetMenusClick = function (menu) {
                if (menu === "camera" || menu === "album") {
                    vm.showAttachmentsActionSheetMenus = false;
                    openWithSource(vm, menu);
                } else if (typeof originalHandler === "function") {
                    return originalHandler.call(vm, menu);
                }
            };
            vm.__oaAlbumMenuPatched = true;
        }

        if (typeof vm.showAttachmentsActionSheet === "function") {
            vm.showAttachmentsActionSheet();
        }
        var menus = Array.isArray(vm.attachmentsActionSheetMenus) ? vm.attachmentsActionSheetMenus.slice() : [];
        var hasCamera = false;
        var hasAlbum = false;
        menus = menus.map(function (item) {
            if (!item || typeof item !== "object") return item;
            if (item.value === "album") {
                hasAlbum = true;
                return { label: ALBUM_LABEL, type: "primary", value: "album" };
            }
            if (item.value === "camera") {
                hasCamera = true;
                return { label: CAMERA_LABEL, type: "primary", value: "camera" };
            }
            return item;
        });
        if (!hasCamera) {
            menus.unshift({ label: CAMERA_LABEL, type: "primary", value: "camera" });
        }
        if (!hasAlbum) {
            menus.push({ label: ALBUM_LABEL, type: "primary", value: "album" });
        }
        vm.attachmentsActionSheetMenus = menus;
        vm.showAttachmentsActionSheetMenus = true;
        if (typeof vm.$forceUpdate === "function") vm.$forceUpdate();
    }

    function patchRoot(root) {
        if (!root || root.__oaAlbumPatched) return;
        root.__oaAlbumPatched = true;

        root.addEventListener("click", function (event) {
            var target = event.target;
            while (target && target !== root) {
                if (target.nodeType === 1 && target.matches &&
                    target.matches(PLACEHOLDER_SELECTOR)) {
                    var vm = findVm(root);
                    if (vm && vm.isInsideApp) {
                        event.preventDefault();
                        event.stopPropagation();
                        showPicker(vm);
                    }
                    return;
                }
                target = target.parentElement;
            }
        }, true);
    }

    function scan() {
        var roots = document.querySelectorAll(ROOT_SELECTOR);
        for (var i = 0; i < roots.length; i++) patchRoot(roots[i]);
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

if (body && contentType.indexOf("text/html") !== -1 && body.indexOf("data-oa-album-patch") === -1) {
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
