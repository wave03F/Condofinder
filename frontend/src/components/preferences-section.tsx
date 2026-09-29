"use client";

import { Moon, Sun, Globe } from "lucide-react";
import { useTheme } from "@/lib/theme-context";
import { useLocale, type Locale } from "@/lib/locale-context";
import { Eyebrow } from "@/components/ui/atoms";

/**
 * Account > Preferences: appearance (light/dark) and language (EN/TH).
 * Both persist to localStorage via their providers and apply immediately.
 */
export function PreferencesSection() {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useLocale();

  return (
    <section className="mb-10 border-t border-border pt-8">
      <Eyebrow>{t("prefs.title")}</Eyebrow>

      {/* Theme */}
      <div className="mt-4 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-foreground">{t("prefs.theme")}</p>
          <p className="text-xs text-muted-foreground">{t("prefs.themeHint")}</p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border p-1">
          <ToggleOption
            active={theme === "light"}
            onClick={() => setTheme("light")}
            icon={<Sun className="h-3.5 w-3.5" />}
            label={t("prefs.light")}
          />
          <ToggleOption
            active={theme === "dark"}
            onClick={() => setTheme("dark")}
            icon={<Moon className="h-3.5 w-3.5" />}
            label={t("prefs.dark")}
          />
        </div>
      </div>

      {/* Language */}
      <div className="mt-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-foreground">{t("prefs.language")}</p>
          <p className="text-xs text-muted-foreground">{t("prefs.languageHint")}</p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border p-1">
          <LangOption active={locale === "en"} onClick={() => setLocale("en")} label="EN" />
          <LangOption active={locale === "th"} onClick={() => setLocale("th")} label="ไทย" />
          <span className="px-1 text-muted-foreground">
            <Globe className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </section>
  );
}

function ToggleOption({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.15em] transition-colors ${
        active
          ? "bg-foreground text-background"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function LangOption({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1.5 text-[11px] uppercase tracking-[0.15em] transition-colors ${
        active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

export type { Locale };
