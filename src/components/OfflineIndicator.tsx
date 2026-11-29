import React from "react";
import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

interface OfflineIndicatorProps {
  language?: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ language = "es" }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  const text =
    language === "en"
      ? "Offline Mode — Readings & Zen Music remain active locally."
      : language === "pt"
      ? "Modo Offline — Leituras e Música Zen continuam ativos localmente."
      : language === "de"
      ? "Offline-Modus — Lesungen & Zen-Musik sind lokal aktiv."
      : language === "fr"
      ? "Mode Hors Ligne — Les lectures et la musique zen restent actives localement."
      : language === "zh"
      ? "离线模式 — 灵性解读与禅意音乐仍可在本地正常使用。"
      : "Modo Offline — Las lecturas y la música zen siguen activas sin conexión.";

  return (
    <div className="fixed bottom-4 left-4 z-[150] flex items-center gap-2 rounded-xl bg-slate-950/95 border border-amber-500/40 px-3.5 py-2 text-[11px] font-medium text-amber-200 shadow-xl backdrop-blur-md">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>{text}</span>
    </div>
  );
};
