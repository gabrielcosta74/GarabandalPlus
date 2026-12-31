"use client";
import { useEffect, useState } from "react";

const keys = {
  popups: "garabandal.dashboard.muted",
  sound: "garabandal.admin.soundMuted",
  emails: "garabandal.admin.emailsMuted",
};
/** Asks AdminAlerts to show an example notice. */
export const TEST_ALERT = "garabandal:alert-test";
const changed = "garabandal:alert-preference";
type Preferences = { sound: boolean; popups: boolean; emails: boolean };
const defaults = { sound: true, popups: true, emails: true };
function read(): Preferences {
  try {
    return {
      sound: localStorage.getItem(keys.sound) !== "1",
      popups: localStorage.getItem(keys.popups) !== "1",
      emails: localStorage.getItem(keys.emails) !== "1",
    };
  } catch {
    return defaults;
  }
}

export function useAlertPreferences() {
  const [preferences, setPreferences] = useState(defaults);
  useEffect(() => {
    const sync = () => setPreferences(read());
    const update = (e: Event) =>
      setPreferences((e as CustomEvent<Preferences>).detail);
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(changed, update);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(changed, update);
    };
  }, []);
  function toggle(key: keyof Preferences) {
    const next = { ...preferences, [key]: !preferences[key] };
    try {
      localStorage.setItem(keys[key], next[key] ? "0" : "1");
    } catch {}
    window.dispatchEvent(new CustomEvent(changed, { detail: next }));
  }
  return {
    ...preferences,
    toggleSound: () => toggle("sound"),
    togglePopups: () => toggle("popups"),
    toggleEmails: () => toggle("emails"),
  };
}
