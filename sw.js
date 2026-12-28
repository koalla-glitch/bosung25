// 오프라인용 캐시. 내용을 고치면 CACHE 이름의 숫자를 올리세요.
const CACHE = "bosung25-v40";
const IMG = "bosung25-img"; // 앨범 사진: 이름이 내용의 지문이라 바뀌지 않으므로, 한 번 받으면 계속 쓴다
const FILES = ["./", "index.html", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith("bosung25-") && k !== CACHE && k !== IMG).map(k => caches.delete(k)))));
  self.clients.claim();
});

// 새 사진 알림: PC의 '올리기'가 Firebase로 보낸 알림을 휴대폰 알림으로 띄운다.
self.addEventListener("push", e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (err) {}
  const d = j.data || j.notification || {};
  e.waitUntil(self.registration.showNotification(d.title || "보성공파 25세", {
    body: d.body || "새 소식이 올라왔어요.",
    icon: "icon-192.png", badge: "icon-192.png",
    tag: "bosung25-photo", renotify: true,
    data: { link: d.link || "./#album" }
  }));
});
// 알림을 누르면 앱의 사진첩을 연다(이미 열려 있으면 그 창으로).
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const link = new URL((e.notification.data && e.notification.data.link) || "./#album", self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(link); return c.focus(); }
    return clients.openWindow(link);
  }));
});

// 앨범 사진: 저장해 둔 것이 있으면 바로, 없으면 받아서 저장한다.
async function photo(req){
  const c = await caches.open(IMG), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200) c.put(req, res.clone()).catch(() => {});
  return res;
}

// 인터넷이 되면 새 내용을, 안 되면 저장해 둔 내용을 보여 줍니다.
// 화면을 열 때 4초 안에 답이 없으면(약한 통신) 저장해 둔 화면을 먼저 보여 줍니다.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (e.request.url.startsWith(self.registration.scope + "img/")) { e.respondWith(photo(e.request)); return; }
  const net =
    // 우리 파일은 휴대폰 임시 저장본을 건너뛰고 서버에 바뀌었는지 물어본다(GitHub Pages는 10분간 옛 파일을 줄 수 있음).
    fetch(e.request, new URL(e.request.url).origin === location.origin ? { cache: "no-cache" } : {}).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    });
  const saved = () => caches.match(e.request);
  if (e.request.mode !== "navigate") { e.respondWith(net.catch(saved)); return; }
  e.respondWith(new Promise((ok, no) => {
    const t = setTimeout(() => saved().then(r => r && ok(r)), 4000);
    net.then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); saved().then(r => r ? ok(r) : no(err)); });
  }));
  e.waitUntil(net.catch(() => {}));
});
