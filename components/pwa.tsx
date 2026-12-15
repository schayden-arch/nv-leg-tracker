"use client";

import { useEffect, useState } from "react";
import { reminderButtonLabel } from "@/lib/task-model";

export function Installer({ registerOnly = false }: { registerOnly?: boolean }) {
  const [label, setLabel] = useState<"On" | "Blocked by browser" | "Push not configured" | "Enable reminders">("Enable reminders");
  useEffect(() => {
    const hasNotification = typeof Notification !== "undefined";
    const permission = !hasNotification ? "missing" : Notification.permission === "denied" ? "denied" : Notification.permission === "granted" ? "granted" : "default";
    fetch("/api/push/key").then((response) => response.json()).then((key) => {
      setLabel(reminderButtonLabel({ hasNotification, permission, hasKey: Boolean(key?.publicKey) }));
    }).catch(() => setLabel(reminderButtonLabel({ hasNotification, permission, hasKey: false })));
  }, []);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const timer = window.setInterval(async () => {
      if (!notificationsGranted()) return;
      const response = await fetch("/api/reminders", { cache: "no-store" });
      if (!response.ok) return;
      const due = await response.json();
      for (const task of due.tasks || []) {
        new Notification("Bill Desk", { body: task.title, icon: "/icons/icon-192.png" });
      }
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  async function enable() {
    if (typeof Notification === "undefined") return;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;
    const key = await fetch("/api/push/key").then((response) => response.json());
    if (!key.publicKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key.publicKey),
    });
    const json = subscription.toJSON();
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
    });
  }

  if (registerOnly) return null;
  return (
    <button type="button" className="btn btn-sm" onClick={enable} disabled={label !== "Enable reminders"}>
      {label}
    </button>
  );
}

export function notificationsGranted(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "granted";
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}
