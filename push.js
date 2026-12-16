/* ============================================================
   push.js — Thông báo đẩy Tokutei Gino (web Web Push + iOS FCM)
   ------------------------------------------------------------
   - Web: Web Push tự chủ (VAPID), dùng chung service-worker.js
     hiện có (cache offline + handler push/notificationclick).
   - iOS (Capacitor): plugin @capacitor-firebase/messaging.
     App web là trang tĩnh, KHÔNG có bundler, nên KHÔNG import
     package npm ở đây; plugin native lộ qua cầu Capacitor:
     window.Capacitor.Plugins.FirebaseMessaging
   - Lưu thiết bị vào Firestore:
       tk_push/{uid}/devices/{deviceId}
       { kind:'webpush'|'fcm', token, platform:'web'|'ios',
         createdAt, updatedAt }
     webpush: token = JSON.stringify(subscription)
     fcm:     token = FCM registration token
   - KHÔNG tự xin quyền khi mở trang. Chỉ xin khi người dùng
     bấm nút "Bật thông báo" (enablePush()).
   - Chưa đăng nhập: subscription/token được giữ tạm ở
     localStorage, đăng nhập xong initPush() tự lưu lên.
   ============================================================ */
import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { doc, getDoc, setDoc, deleteDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

/* Public key VAPID (base64url, không padding) — luồng server sinh
   2026-12-15, cặp với private key phía server. Đây là PUBLIC key,
   an toàn để nằm trong code client. */
export const VAPID_PUBLIC_KEY = "BPB7Lqg6ieFmntb87mKLWFwTuO2CEt3e26CfXTDdzYOBSzFBgSZnMJU32pHgX79rRvcBMC3qYzdLr_GKJeNWffc";

const LS_DEVICE_ID = "tk_push_device_id";
const LS_PENDING = "tk_push_pending"; // {kind, token, platform} chờ đăng nhập
const DEFAULT_URL = "chat.html";

export function isNative() {
  try {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform
      && window.Capacitor.isNativePlatform());
  } catch (e) { return false; }
}
function nativeMessaging() {
  try { return window.Capacitor.Plugins.FirebaseMessaging || null; }
  catch (e) { return null; }
}
function isIOSWeb() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  try {
    return window.matchMedia("(display-mode: standalone)").matches
      || navigator.standalone === true;
  } catch (e) { return false; }
}
export function webPushSupported() {
  return "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

/* deviceId ổn định theo máy (mỗi trình duyệt / mỗi lần cài app) */
export function getPushDeviceId() {
  try {
    let id = localStorage.getItem(LS_DEVICE_ID);
    if (!id) {
      const rnd = (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "")
        : Math.random().toString(36).slice(2) + Date.now().toString(36));
      id = (isNative() ? "ios_" : "web_") + rnd.slice(0, 24);
      localStorage.setItem(LS_DEVICE_ID, id);
    }
    return id;
  } catch (e) { return (isNative() ? "ios_" : "web_") + "unknown"; }
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/* Chỉ nhận đường dẫn tương đối / cùng origin (chống open-redirect
   từ payload lạ). Trả về URL tuyệt đối để điều hướng. */
export function safeTargetUrl(url) {
  try {
    const u = new URL(url || DEFAULT_URL, location.href);
    if (u.origin !== location.origin) return new URL(DEFAULT_URL, location.href).href;
    return u.href;
  } catch (e) { return new URL(DEFAULT_URL, location.href).href; }
}

async function saveDevice(kind, token, platform) {
  const user = auth.currentUser;
  if (!user) {
    try { localStorage.setItem(LS_PENDING, JSON.stringify({ kind, token, platform })); } catch (e) {}
    return { saved: false, reason: "not-signed-in" };
  }
  const ref = doc(db, "tk_push", user.uid, "devices", getPushDeviceId());
  const snap = await getDoc(ref);
  const data = { kind, token, platform, updatedAt: serverTimestamp() };
  if (!snap.exists()) data.createdAt = serverTimestamp();
  await setDoc(ref, data, { merge: true });
  try { localStorage.removeItem(LS_PENDING); } catch (e) {}
  return { saved: true };
}

/* Trạng thái hiện tại, KHÔNG xin quyền:
   'enabled' | 'disabled' | 'denied' | 'unsupported' | 'ios-needs-install' */
export async function getPushState() {
  if (isNative()) {
    const fm = nativeMessaging();
    if (!fm) return "unsupported"; // bản app cũ chưa có plugin messaging
    try {
      const r = await fm.checkPermissions();
      if (r.receive === "granted") return "enabled";
      if (r.receive === "denied") return "denied";
      return "disabled";
    } catch (e) { return "unsupported"; }
  }
  if (!webPushSupported()) {
    // iOS Safari: Web Push chỉ có khi đã "Thêm vào Màn hình chính"
    // (PWA) và iOS >= 16.4. Chưa cài -> hướng dẫn cài, không báo lỗi.
    if (isIOSWeb() && !isStandalone()) return "ios-needs-install";
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted") {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      return sub ? "enabled" : "disabled";
    } catch (e) { return "disabled"; }
  }
  return "disabled";
}

/* Bấm nút mới gọi hàm này. Trả {ok, state, reason?}; không ném lỗi
   ra ngoài — từ chối quyền thì app vẫn chạy bình thường. */
export async function enablePush() {
  try {
    if (isNative()) return await enablePushNative();
    return await enablePushWeb();
  } catch (e) {
    console.warn("[push] enablePush failed:", e);
    return { ok: false, state: await getPushState().catch(() => "disabled"), reason: String(e && e.message || e) };
  }
}

async function enablePushWeb() {
  if (!webPushSupported()) {
    const st = (isIOSWeb() && !isStandalone()) ? "ios-needs-install" : "unsupported";
    return { ok: false, state: st, reason: st };
  }
  if (!VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY.indexOf("PLACEHOLDER") >= 0) {
    return { ok: false, state: "disabled", reason: "vapid-not-configured" };
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, state: perm === "denied" ? "denied" : "disabled", reason: "permission-" + perm };
  // Đăng ký (hoặc lấy lại) chính SW cache hiện có của app
  const reg = await navigator.serviceWorker.register("service-worker.js");
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  const r = await saveDevice("webpush", JSON.stringify(sub.toJSON()), "web");
  return { ok: true, state: "enabled", saved: r.saved, reason: r.reason };
}

async function enablePushNative() {
  const fm = nativeMessaging();
  if (!fm) return { ok: false, state: "unsupported", reason: "plugin-missing" };
  const perm = await fm.requestPermissions();
  if (perm.receive !== "granted") {
    return { ok: false, state: perm.receive === "denied" ? "denied" : "disabled", reason: "permission-" + perm.receive };
  }
  const { token } = await fm.getToken();
  if (!token) return { ok: false, state: "disabled", reason: "no-token" };
  const r = await saveDevice("fcm", token, "ios");
  return { ok: true, state: "enabled", saved: r.saved, reason: r.reason };
}

/* Tắt thông báo trên máy này: hủy subscription/token + xóa doc. */
export async function disablePush() {
  try {
    if (isNative()) {
      const fm = nativeMessaging();
      if (fm && fm.deleteToken) await fm.deleteToken().catch(() => {});
    } else if (webPushSupported()) {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe().catch(() => {});
    }
    try { localStorage.removeItem(LS_PENDING); } catch (e) {}
    const user = auth.currentUser;
    if (user) {
      await deleteDoc(doc(db, "tk_push", user.uid, "devices", getPushDeviceId())).catch(() => {});
    }
    return { ok: true, state: "disabled" };
  } catch (e) {
    return { ok: false, state: await getPushState().catch(() => "disabled"), reason: String(e && e.message || e) };
  }
}

let inited = false;
/* Gọi 1 lần ở trang có nút thông báo (settings). Không xin quyền.
   Việc làm: (1) đăng nhập xong thì lưu pending / làm mới token đã
   cấp quyền từ trước; (2) native: nghe token refresh + bấm
   notification mở trang đích; (3) web: SW báo subscription đổi. */
export function initPush() {
  if (inited) return;
  inited = true;

  onAuthStateChanged(auth, async (user) => {
    if (!user) return;
    try {
      const pending = JSON.parse(localStorage.getItem(LS_PENDING) || "null");
      if (pending && pending.token) {
        await saveDevice(pending.kind, pending.token, pending.platform);
        return;
      }
    } catch (e) {}
    // Đã cấp quyền từ trước -> đồng bộ lại token/subscription hiện tại
    // (token FCM có thể đã đổi, subscription có thể đã được cấp lại).
    try {
      if (isNative()) {
        const fm = nativeMessaging();
        if (!fm) return;
        const p = await fm.checkPermissions();
        if (p.receive === "granted") {
          const { token } = await fm.getToken();
          if (token) await saveDevice("fcm", token, "ios");
        }
      } else if (webPushSupported() && Notification.permission === "granted") {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg && await reg.pushManager.getSubscription();
        if (sub) await saveDevice("webpush", JSON.stringify(sub.toJSON()), "web");
      }
    } catch (e) { console.warn("[push] resync failed:", e); }
  });

  if (isNative()) {
    const fm = nativeMessaging();
    if (fm && fm.addListener) {
      fm.addListener("tokenReceived", async (ev) => {
        if (ev && ev.token) await saveDevice("fcm", ev.token, "ios").catch(() => {});
      });
      fm.addListener("notificationActionPerformed", (ev) => {
        const data = (ev && ev.notification && ev.notification.data) || {};
        location.href = safeTargetUrl(data.url);
      });
      // Đang mở app mà có tin: không tự hiện banner (tránh làm phiền
      // lúc làm bài) — server gửi kèm data.url, người dùng thấy tin
      // trong chat. Muốn hiện banner foreground thì xử lý ở đây.
    }
  } else if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", async (ev) => {
      if (ev.data && ev.data.type === "tk-push-subscription-changed" && ev.data.subscription) {
        await saveDevice("webpush", JSON.stringify(ev.data.subscription), "web").catch(() => {});
      }
    });
  }
}
