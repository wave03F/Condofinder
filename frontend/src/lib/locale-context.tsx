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
    // search
    "search.eyebrow": "Search",
    "search.title": "Listings",
    "search.keyword": "Keyword",
    "search.keywordPlaceholder": "Project, area…",
    "search.priceMin": "Price min",
    "search.priceMax": "Price max",
    "search.propertyType": "Property type",
    "search.propertyTypePlaceholder": "condo, apartment…",
    "search.areaMin": "Area min (m²)",
    "search.areaMax": "Area max (m²)",
    "search.bedrooms": "Bedrooms (min)",
    "search.bathrooms": "Bathrooms (min)",
    "search.amenities": "Amenities",
    "search.amenityMatch": "Amenity match",
    "search.all": "All",
    "search.any": "Any",
    "search.sort": "Sort",
    "search.apply": "Apply",
    "search.reset": "Reset",
    "search.searching": "Searching…",
    "search.results": "results",
    "search.noResults": "No listings match these filters.",
    "search.loadError": "Could not load results. Is the backend running?",
    "sort.updated_desc": "Most recent",
    "sort.price_asc": "Price: low to high",
    "sort.price_desc": "Price: high to low",
    "sort.price_per_sqm_asc": "฿/m²: low to high",
    "sort.price_per_sqm_desc": "฿/m²: high to low",
    // favorites
    "fav.eyebrow": "Favorites",
    "fav.title": "Saved listings",
    "fav.saved": "saved",
    "fav.empty": "You haven't saved any listings yet.",
    "fav.error": "Could not load your favorites.",
    "fav.remove": "Remove",
    "fav.unavailable": "This listing is no longer available.",
    "fav.loadMore": "Load more",
    "fav.loading": "Loading…",
    // comparisons
    "cmp.eyebrow": "Compare",
    "cmp.title": "Comparison lists",
    "cmp.subtitle": "Group up to 4 listings per list and compare them side by side with a Value Score.",
    "cmp.newName": "New list name",
    "cmp.namePlaceholder": "e.g. Sukhumvit shortlist",
    "cmp.create": "Create",
    "cmp.creating": "Creating…",
    "cmp.empty": "No comparison lists yet. Create one above.",
    "cmp.error": "Could not load your comparison lists.",
    "cmp.maxLists": "You've reached the maximum of 10 comparison lists.",
    "cmp.createError": "Could not create the list.",
    "cmp.created": "Created",
    // auth
    "auth.signInTitle": "Sign in",
    "auth.welcomeBack": "Welcome back",
    "auth.email": "Email",
    "auth.password": "Password",
    "auth.signIn": "Sign in",
    "auth.signingIn": "Signing in…",
    "auth.registerTitle": "Create account",
    "auth.register": "Register",
    "auth.registering": "Creating…",
    "auth.noAccount": "No account?",
    "auth.haveAccount": "Already have an account?",
    "auth.googleFailed": "Google sign-in failed. Please try again.",
    // radius
    "radius.eyebrow": "Radius",
    "radius.title": "Search within a radius",
    "radius.hint": "Approved listings within the given radius of a point, ordered by distance. Radius accepts 0.1–50 km.",
    "radius.lat": "Latitude",
    "radius.lng": "Longitude",
    "radius.radiusKm": "Radius (km)",
    "radius.search": "Search",
    "radius.prompt": "Enter a point and radius, then search.",
    "radius.error": "Could not load results.",
    "radius.empty": "No listings within this radius.",
    "radius.within": "within radius",
    // transit
    "transit.eyebrow": "Transit",
    "transit.title": "Near BTS / MRT",
    "transit.hint": "Approved listings within walking distance of a transit station, ordered by distance to the nearest station. Distance accepts 100–10,000 m.",
    "transit.stationType": "Station type",
    "transit.bothTypes": "BTS & MRT",
    "transit.btsOnly": "BTS only",
    "transit.mrtOnly": "MRT only",
    "transit.maxDistance": "Max distance (m)",
    "transit.search": "Search",
    "transit.prompt": "Choose a station type and max distance, then search.",
    "transit.error": "Could not load results.",
    "transit.empty": "No listings near transit for these criteria.",
    "common.loadMore": "Load more",
    "common.loadingMore": "Loading…",
    // system
    "system.eyebrow": "System",
    "system.title": "Information & policy",
    "system.hint": "Version, data-retention policy, SLA disclaimer, out-of-scope capabilities, and the deterministic Value Score definition.",
    "system.apiVersion": "API version",
    "system.dataRetention": "Data retention",
    "system.searchLogs": "Search logs",
    "system.chatMessages": "Chat messages",
    "system.operationalLogs": "Operational logs",
    "system.ipAddresses": "IP addresses",
    "system.accountDeletion": "Account deletion grace",
    "system.days": "days",
    "system.serviceLevel": "Service level",
    "system.sla": "SLA",
    "system.noSla": "No SLA",
    "system.outOfScope": "Out of scope",
    "system.deterministicNote": "This version is deterministic — no AI/LLM parsing or recommendations.",
    "system.valueScore": "Value score",
    "system.formulaVersion": "Formula version",
    "system.error": "Could not load system information.",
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
    // search
    "search.eyebrow": "ค้นหา",
    "search.title": "ประกาศ",
    "search.keyword": "คำค้น",
    "search.keywordPlaceholder": "โครงการ พื้นที่…",
    "search.priceMin": "ราคาต่ำสุด",
    "search.priceMax": "ราคาสูงสุด",
    "search.propertyType": "ประเภททรัพย์",
    "search.propertyTypePlaceholder": "คอนโด อพาร์ตเมนต์…",
    "search.areaMin": "พื้นที่ต่ำสุด (ตร.ม.)",
    "search.areaMax": "พื้นที่สูงสุด (ตร.ม.)",
    "search.bedrooms": "ห้องนอน (ขั้นต่ำ)",
    "search.bathrooms": "ห้องน้ำ (ขั้นต่ำ)",
    "search.amenities": "สิ่งอำนวยความสะดวก",
    "search.amenityMatch": "การจับคู่สิ่งอำนวยความสะดวก",
    "search.all": "ทั้งหมด",
    "search.any": "อย่างใดอย่างหนึ่ง",
    "search.sort": "เรียงตาม",
    "search.apply": "ใช้ตัวกรอง",
    "search.reset": "ล้าง",
    "search.searching": "กำลังค้นหา…",
    "search.results": "ผลลัพธ์",
    "search.noResults": "ไม่มีประกาศที่ตรงกับตัวกรอง",
    "search.loadError": "โหลดผลลัพธ์ไม่สำเร็จ เซิร์ฟเวอร์ทำงานอยู่หรือไม่?",
    "sort.updated_desc": "ล่าสุด",
    "sort.price_asc": "ราคา: ต่ำไปสูง",
    "sort.price_desc": "ราคา: สูงไปต่ำ",
    "sort.price_per_sqm_asc": "฿/ตร.ม.: ต่ำไปสูง",
    "sort.price_per_sqm_desc": "฿/ตร.ม.: สูงไปต่ำ",
    // favorites
    "fav.eyebrow": "รายการโปรด",
    "fav.title": "ประกาศที่บันทึกไว้",
    "fav.saved": "รายการ",
    "fav.empty": "คุณยังไม่ได้บันทึกประกาศใด",
    "fav.error": "โหลดรายการโปรดไม่สำเร็จ",
    "fav.remove": "นำออก",
    "fav.unavailable": "ประกาศนี้ไม่พร้อมใช้งานแล้ว",
    "fav.loadMore": "โหลดเพิ่ม",
    "fav.loading": "กำลังโหลด…",
    // comparisons
    "cmp.eyebrow": "เปรียบเทียบ",
    "cmp.title": "รายการเปรียบเทียบ",
    "cmp.subtitle": "จัดกลุ่มได้สูงสุด 4 ประกาศต่อรายการ แล้วเปรียบเทียบเคียงข้างกันด้วยคะแนน Value Score",
    "cmp.newName": "ชื่อรายการใหม่",
    "cmp.namePlaceholder": "เช่น สุขุมวิทที่สนใจ",
    "cmp.create": "สร้าง",
    "cmp.creating": "กำลังสร้าง…",
    "cmp.empty": "ยังไม่มีรายการเปรียบเทียบ สร้างด้านบนได้เลย",
    "cmp.error": "โหลดรายการเปรียบเทียบไม่สำเร็จ",
    "cmp.maxLists": "คุณสร้างรายการเปรียบเทียบครบ 10 รายการแล้ว",
    "cmp.createError": "สร้างรายการไม่สำเร็จ",
    "cmp.created": "สร้างเมื่อ",
    // auth
    "auth.signInTitle": "เข้าสู่ระบบ",
    "auth.welcomeBack": "ยินดีต้อนรับกลับ",
    "auth.email": "อีเมล",
    "auth.password": "รหัสผ่าน",
    "auth.signIn": "เข้าสู่ระบบ",
    "auth.signingIn": "กำลังเข้าสู่ระบบ…",
    "auth.registerTitle": "สร้างบัญชี",
    "auth.register": "สมัครสมาชิก",
    "auth.registering": "กำลังสร้าง…",
    "auth.noAccount": "ยังไม่มีบัญชี?",
    "auth.haveAccount": "มีบัญชีอยู่แล้ว?",
    "auth.googleFailed": "เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่",
    // radius
    "radius.eyebrow": "รัศมี",
    "radius.title": "ค้นหาในรัศมี",
    "radius.hint": "ประกาศที่อนุมัติแล้วภายในรัศมีที่กำหนดจากจุดหนึ่ง เรียงตามระยะทาง รัศมีรับค่า 0.1–50 กม.",
    "radius.lat": "ละติจูด",
    "radius.lng": "ลองจิจูด",
    "radius.radiusKm": "รัศมี (กม.)",
    "radius.search": "ค้นหา",
    "radius.prompt": "กรอกจุดและรัศมี แล้วกดค้นหา",
    "radius.error": "โหลดผลลัพธ์ไม่สำเร็จ",
    "radius.empty": "ไม่มีประกาศในรัศมีนี้",
    "radius.within": "ในรัศมี",
    // transit
    "transit.eyebrow": "รถไฟฟ้า",
    "transit.title": "ใกล้ BTS / MRT",
    "transit.hint": "ประกาศที่อนุมัติแล้วในระยะเดินถึงสถานีรถไฟฟ้า เรียงตามระยะทางถึงสถานีที่ใกล้ที่สุด ระยะทางรับค่า 100–10,000 ม.",
    "transit.stationType": "ประเภทสถานี",
    "transit.bothTypes": "BTS และ MRT",
    "transit.btsOnly": "BTS เท่านั้น",
    "transit.mrtOnly": "MRT เท่านั้น",
    "transit.maxDistance": "ระยะทางสูงสุด (ม.)",
    "transit.search": "ค้นหา",
    "transit.prompt": "เลือกประเภทสถานีและระยะทางสูงสุด แล้วกดค้นหา",
    "transit.error": "โหลดผลลัพธ์ไม่สำเร็จ",
    "transit.empty": "ไม่มีประกาศใกล้รถไฟฟ้าตามเงื่อนไขนี้",
    "common.loadMore": "โหลดเพิ่ม",
    "common.loadingMore": "กำลังโหลด…",
    // system
    "system.eyebrow": "ระบบ",
    "system.title": "ข้อมูลและนโยบาย",
    "system.hint": "เวอร์ชัน นโยบายการเก็บข้อมูล ข้อจำกัด SLA ความสามารถที่อยู่นอกขอบเขต และนิยาม Value Score แบบกำหนดค่าตายตัว",
    "system.apiVersion": "เวอร์ชัน API",
    "system.dataRetention": "การเก็บข้อมูล",
    "system.searchLogs": "บันทึกการค้นหา",
    "system.chatMessages": "ข้อความแชท",
    "system.operationalLogs": "บันทึกการทำงาน",
    "system.ipAddresses": "ที่อยู่ IP",
    "system.accountDeletion": "ระยะผ่อนผันการลบบัญชี",
    "system.days": "วัน",
    "system.serviceLevel": "ระดับการให้บริการ",
    "system.sla": "มี SLA",
    "system.noSla": "ไม่มี SLA",
    "system.outOfScope": "อยู่นอกขอบเขต",
    "system.deterministicNote": "เวอร์ชันนี้ทำงานแบบกำหนดค่าตายตัว — ไม่มีการประมวลผลหรือแนะนำด้วย AI/LLM",
    "system.valueScore": "คะแนน Value Score",
    "system.formulaVersion": "เวอร์ชันสูตร",
    "system.error": "โหลดข้อมูลระบบไม่สำเร็จ",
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
