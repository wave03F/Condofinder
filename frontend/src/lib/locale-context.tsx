"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "en" | "th";

const STORAGE_KEY = "cf.locale";

/**
 * Translation dictionary. Keys are dot-namespaced by area (nav.*, account.*,
 * prefs.*). Add keys here as more pages are localized. Missing keys fall back
 * to the key itself so untranslated UI still renders.
 */
const DICT: Record<Locale, Record<string, string>> = {
  en: {
    // nav
    "nav.search": "Search",
    "nav.map": "Map",
    "nav.radius": "Radius",
    "nav.transit": "Transit",
    "nav.system": "System",
    "nav.favorites": "Favorites",
    "nav.compare": "Compare",
    "nav.account": "Account",
    "nav.myListings": "My listings",
    "nav.admin": "Admin",
    "nav.signIn": "Sign in",
    "nav.register": "Register",
    "nav.logout": "Logout",
    "nav.searchPlaceholder": "Search by project, area, or keyword…",
    // account
    "account.eyebrow": "Account",
    "account.title": "Profile & settings",
    "account.signedInAs": "Signed in as",
    "account.memberSince": "Member since",
    "account.signInMethods": "Sign-in methods",
    "account.email": "Email",
    "account.emailAddress": "Email address",
    "account.save": "Save",
    "account.saving": "Saving…",
    "account.password": "Password",
    "account.currentPassword": "Current password",
    "account.newPassword": "New password",
    "account.changePassword": "Change password",
    "account.changing": "Changing…",
    "account.google": "Google",
    "account.googleLinked": "A Google account is linked.",
    "account.googleNotLinked": "No Google account linked.",
    "account.unlinkGoogle": "Unlink Google",
    "account.unlinking": "Unlinking…",
    // preferences
    "prefs.title": "Preferences",
    "prefs.theme": "Theme",
    "prefs.themeHint": "Switch between light and dark appearance.",
    "prefs.light": "Light",
    "prefs.dark": "Dark",
    "prefs.language": "Language",
    "prefs.languageHint": "Choose your preferred language.",
    // common
    "common.loading": "Loading…",
    // map
    "map.eyebrow": "Map",
    "map.title": "Explore by area",
    "map.hint": "Pins show when ≤ 500 listings match the view; otherwise density clusters are shown. Filters mirror search.",
    "map.priceMin": "Price min",
    "map.priceMax": "Price max",
    "map.propertyType": "Property type",
    "map.propertyTypePlaceholder": "condo…",
    "map.resetView": "Reset view",
    "map.result": "Result",
    "map.listingsInView": "listings in view",
    "map.clustered": "Clustered",
    "map.pins": "Pins",
    "map.bounds": "Bounds",
    "map.listView": "List view",
    "map.error": "Could not load map data.",
  },
  th: {
    // nav
    "nav.search": "ค้นหา",
    "nav.map": "แผนที่",
    "nav.radius": "รัศมี",
    "nav.transit": "รถไฟฟ้า",
    "nav.system": "ระบบ",
    "nav.favorites": "รายการโปรด",
    "nav.compare": "เปรียบเทียบ",
    "nav.account": "บัญชี",
    "nav.myListings": "ประกาศของฉัน",
    "nav.admin": "ผู้ดูแล",
    "nav.signIn": "เข้าสู่ระบบ",
    "nav.register": "สมัครสมาชิก",
    "nav.logout": "ออกจากระบบ",
    "nav.searchPlaceholder": "ค้นหาด้วยชื่อโครงการ พื้นที่ หรือคำค้น…",
    // account
    "account.eyebrow": "บัญชี",
    "account.title": "โปรไฟล์และการตั้งค่า",
    "account.signedInAs": "เข้าสู่ระบบในชื่อ",
    "account.memberSince": "เป็นสมาชิกตั้งแต่",
    "account.signInMethods": "วิธีเข้าสู่ระบบ",
    "account.email": "อีเมล",
    "account.emailAddress": "ที่อยู่อีเมล",
    "account.save": "บันทึก",
    "account.saving": "กำลังบันทึก…",
    "account.password": "รหัสผ่าน",
    "account.currentPassword": "รหัสผ่านปัจจุบัน",
    "account.newPassword": "รหัสผ่านใหม่",
    "account.changePassword": "เปลี่ยนรหัสผ่าน",
    "account.changing": "กำลังเปลี่ยน…",
    "account.google": "Google",
    "account.googleLinked": "เชื่อมบัญชี Google แล้ว",
    "account.googleNotLinked": "ยังไม่ได้เชื่อมบัญชี Google",
    "account.unlinkGoogle": "ยกเลิกการเชื่อม Google",
    "account.unlinking": "กำลังยกเลิก…",
    // preferences
    "prefs.title": "การตั้งค่า",
    "prefs.theme": "ธีม",
    "prefs.themeHint": "สลับระหว่างโหมดสว่างและโหมดมืด",
    "prefs.light": "สว่าง",
    "prefs.dark": "มืด",
    "prefs.language": "ภาษา",
    "prefs.languageHint": "เลือกภาษาที่ต้องการ",
    // common
    "common.loading": "กำลังโหลด…",
    // map
    "map.eyebrow": "แผนที่",
    "map.title": "สำรวจตามพื้นที่",
    "map.hint": "แสดงหมุดเมื่อมีประกาศ ≤ 500 รายการในมุมมอง หากมากกว่านั้นจะแสดงเป็นกลุ่มความหนาแน่น ตัวกรองเหมือนหน้าค้นหา",
    "map.priceMin": "ราคาต่ำสุด",
    "map.priceMax": "ราคาสูงสุด",
    "map.propertyType": "ประเภททรัพย์",
    "map.propertyTypePlaceholder": "คอนโด…",
    "map.resetView": "รีเซ็ตมุมมอง",
    "map.result": "ผลลัพธ์",
    "map.listingsInView": "ประกาศในมุมมอง",
    "map.clustered": "แบบกลุ่ม",
    "map.pins": "หมุด",
    "map.bounds": "ขอบเขต",
    "map.listView": "มุมมองรายการ",
    "map.error": "โหลดข้อมูลแผนที่ไม่สำเร็จ",
  },
};

interface LocaleContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  toggleLocale: () => void;
  /** Translate a key; falls back to the key if missing. */
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "th" || stored === "en") setLocaleState(stored);
    } catch {
      /* ignore */
    }
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
    if (typeof document !== "undefined") document.documentElement.lang = l;
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "th" : "en");
  }, [locale, setLocale]);

  const t = useCallback((key: string) => DICT[locale][key] ?? DICT.en[key] ?? key, [locale]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within a LocaleProvider");
  return ctx;
}
