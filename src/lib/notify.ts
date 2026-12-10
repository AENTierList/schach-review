/** Benachrichtigungen über den Service Worker (funktionieren auch im Hintergrund). */

export const notificationsSupported = () =>
  typeof window !== "undefined" &&
  "Notification" in window &&
  "serviceWorker" in navigator;

export const requestNotificationPermission = async (): Promise<boolean> => {
  if (!notificationsSupported()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
};

export const showNotification = async (
  title: string,
  body: string,
  url: string,
  tag?: string
) => {
  if (!notificationsSupported() || Notification.permission !== "granted")
    return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body,
      tag,
      icon: "/android-chrome-192x192.png",
      badge: "/favicon-32x32.png",
      data: { url },
    });
    return true;
  } catch {
    return false;
  }
};
