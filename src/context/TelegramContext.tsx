"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { TelegramWebApp } from "@/lib/telegram";

interface TelegramContextValue {
  tg: TelegramWebApp | null;
  isReady: boolean;
  colorScheme: "light" | "dark";
  haptic: {
    impact: (style?: "light" | "medium" | "heavy") => void;
    notify: (type: "success" | "error" | "warning") => void;
    select: () => void;
  };
}

const TelegramContext = createContext<TelegramContextValue>({
  tg: null,
  isReady: false,
  colorScheme: "light",
  haptic: { impact: () => {}, notify: () => {}, select: () => {} },
});

export function TelegramProvider({ children }: { children: React.ReactNode }) {
  const [tg, setTg] = useState<TelegramWebApp | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [colorScheme, setColorScheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const init = () => {
      const webapp = window.Telegram?.WebApp;
      if (!webapp) return false;

      webapp.ready();
      webapp.expand();

      // Sync theme
      const tp = webapp.themeParams;
      const root = document.documentElement;
      if (tp.bg_color) root.style.setProperty("--theme-bg", tp.bg_color);
      if (tp.text_color) root.style.setProperty("--theme-fg", tp.text_color);
      if (tp.secondary_bg_color) root.style.setProperty("--theme-surface", tp.secondary_bg_color);
      if (tp.hint_color) root.style.setProperty("--theme-muted", tp.hint_color);

      // Keep brand primary
      root.style.setProperty("--color-primary", "#2ecc71");

      if (webapp.colorScheme === "dark") {
        root.classList.add("dark");
      }

      setTg(webapp);
      setColorScheme(webapp.colorScheme);
      setIsReady(true);
      return true;
    };

    // Try immediately (SDK might already be loaded)
    if (!init()) {
      // Poll briefly for SDK
      let attempts = 0;
      const interval = setInterval(() => {
        if (init() || ++attempts > 50) clearInterval(interval);
      }, 100);
      return () => clearInterval(interval);
    }
  }, []);

  const haptic = {
    impact: useCallback((style: "light" | "medium" | "heavy" = "medium") => {
      tg?.HapticFeedback?.impactOccurred(style);
    }, [tg]),
    notify: useCallback((type: "success" | "error" | "warning") => {
      tg?.HapticFeedback?.notificationOccurred(type);
    }, [tg]),
    select: useCallback(() => {
      tg?.HapticFeedback?.selectionChanged();
    }, [tg]),
  };

  return (
    <TelegramContext.Provider value={{ tg, isReady, colorScheme, haptic }}>
      {children}
    </TelegramContext.Provider>
  );
}

export const useTelegram = () => useContext(TelegramContext);
