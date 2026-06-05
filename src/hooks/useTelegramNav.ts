"use client";

import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTelegram } from "@/context/TelegramContext";

interface NavOptions {
  backPath?: string;
  showBack?: boolean;
  mainButton?: {
    text: string;
    onClick: () => void;
    visible?: boolean;
    loading?: boolean;
  };
}

export function useTelegramNav({ backPath, showBack = true, mainButton }: NavOptions) {
  const { tg } = useTelegram();
  const router = useRouter();
  const mainButtonCallbackRef = useRef(mainButton?.onClick);

  // Keep the ref in sync with the latest callback after every render.
  // (React 19 forbids mutating refs during the render phase.)
  useEffect(() => {
    mainButtonCallbackRef.current = mainButton?.onClick;
  });

  // Back button
  useEffect(() => {
    if (!tg) return;

    if (showBack && backPath) {
      tg.BackButton.show();
      const handler = () => router.push(backPath);
      tg.BackButton.onClick(handler);
      return () => {
        tg.BackButton.offClick(handler);
        tg.BackButton.hide();
      };
    } else {
      tg.BackButton.hide();
    }
  }, [tg, showBack, backPath, router]);

  // Main button — use a stable handler ref to avoid listener churn
  const stableMainHandler = useCallback(() => {
    mainButtonCallbackRef.current?.();
  }, []);

  useEffect(() => {
    if (!tg) return;

    if (mainButton?.visible !== false && mainButton) {
      tg.MainButton.setText(mainButton.text);
      tg.MainButton.show();
      tg.MainButton.onClick(stableMainHandler);

      if (mainButton.loading) {
        tg.MainButton.showProgress(true);
      } else {
        tg.MainButton.hideProgress();
      }

      return () => {
        tg.MainButton.offClick(stableMainHandler);
        tg.MainButton.hide();
      };
    } else {
      tg.MainButton.hide();
    }
  }, [tg, mainButton?.text, mainButton?.visible, mainButton?.loading, stableMainHandler]);
}
