/**
 * Gwei service worker (one worker for scope "/"). Minimal PWA: app install, update and push notifications.
 * NO precaching and NO runtime caching (prevents retry loops).
 *
 * Jobs:
 *   install / update   A new version waits until the page asks for it. The page (the update card) posts { type: "SKIP_WAITING" }.
 *                      The very first install activates at once because no older worker holds the page.
 *   push               Show the notification, and tell every visible window about a fired price alert with
 *                      postMessage({ type: "fusion:alert-fired", alert, price }). The alerts service listens for it.
 *   notificationclick  Focus an open Gwei window and open the url of the notification there, or open a new window.
 *
 * `/notification-sw.js` imports this file, so older push subscriptions that registered it get the same code.
 * Never register both files for scope "/": one scope holds one registration.
 */

self.addEventListener("install", () => {
  // No skipWaiting here: an update waits so the page can show "Update available".
})

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      // Clear every cache from the old workbox worker.
      caches.keys().then((names) => Promise.all(names.map((name) => caches.delete(name)))),
    ])
  )
})

// Pass every request to the network. No caching.
self.addEventListener("fetch", () => {})

function readPayload(event) {
  if (!event.data) return null
  try {
    return event.data.json()
  } catch (e) {
    return { body: event.data.text() }
  }
}

/** The fired alert in a push payload: `{ alert, price }` at the top level or inside `data`. */
function firedAlert(payload) {
  const source = payload && typeof payload === "object" ? payload : {}
  const data = source.data && typeof source.data === "object" ? source.data : {}
  const alert = source.alert || data.alert
  const price = source.price != null ? source.price : data.price
  if (!alert || price == null) return null
  return { alert, price: String(price) }
}

self.addEventListener("push", (event) => {
  const payload = readPayload(event)
  if (!payload) return

  const data = payload.data && typeof payload.data === "object" ? payload.data : {}
  const url = payload.url || data.url
  const options = {
    body: payload.body || "New notification",
    icon: payload.icon || "/icons/android-chrome-192x192.png",
    image: payload.image,
    badge: payload.badge || "/icons/favicon-32x32.png",
    vibrate: payload.vibrate || [100, 50, 100],
    data: Object.assign({}, data, url ? { url } : {}),
    actions: payload.actions || [],
    tag: payload.tag || "default",
    renotify: payload.renotify || false,
  }

  const fired = firedAlert(payload)
  const work = [self.registration.showNotification(payload.title || "Gwei Exchange", options)]
  if (fired) {
    work.push(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
        windows.forEach((client) => {
          if (client.visibilityState === "visible") {
            client.postMessage({ type: "fusion:alert-fired", alert: fired.alert, price: fired.price })
          }
        })
      })
    )
  }
  event.waitUntil(Promise.all(work))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const urlToOpen = (event.notification.data && event.notification.data.url) || "/"

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          if ("navigate" in client) client.navigate(urlToOpen)
          return client.focus()
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(urlToOpen)
    })
  )
})
