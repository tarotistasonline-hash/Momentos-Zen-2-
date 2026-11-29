import React, { useState } from "react";
import { Download } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  language?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ language = "es" }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label =
    language === "en"
      ? "Install App"
      : language === "pt"
      ? "Instalar App"
      : language === "de"
      ? "App installieren"
      : language === "fr"
      ? "Installer l'app"
      : language === "zh"
      ? "安装应用"
      : "Instalar App";

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 rounded-xl border border-emerald-500/40 text-emerald-300 transition-all duration-200 text-[10px] font-bold uppercase select-none cursor-pointer shadow-md"
        title={label}
      >
        <Download className="w-3.5 h-3.5 text-emerald-400" />
        <span className="hidden sm:inline tracking-wider">{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 bg-slate-900/60 hover:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 hover:border-emerald-500/30 text-slate-300 transition-all duration-200 text-[10px] font-bold uppercase select-none cursor-pointer"
          title={label}
        >
          <Download className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline tracking-wider">{label}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-slate-950 border border-slate-800 p-6 shadow-2xl text-slate-200">
              <h3 className="text-base font-serif font-bold text-amber-300">
                {language === "en"
                  ? "Install on iPhone / iPad"
                  : language === "pt"
                  ? "Instalar no iPhone / iPad"
                  : language === "de"
                  ? "Auf iPhone / iPad installieren"
                  : language === "fr"
                  ? "Installer sur iPhone / iPad"
                  : language === "zh"
                  ? "在 iPhone / iPad 上安装"
                  : "Instalar en iPhone / iPad"}
              </h3>
              <p className="mt-3 text-xs text-slate-300 leading-relaxed">
                {language === "en" ? (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                ) : language === "pt" ? (
                  <>
                    1. Toque no botão <strong>Compartilhar</strong> no Safari.<br />
                    2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </>
                ) : language === "de" ? (
                  <>
                    1. Tippe in Safari auf <strong>Teilen</strong>.<br />
                    2. Wähle <strong>Zum Home-Bildschirm</strong>.
                  </>
                ) : language === "fr" ? (
                  <>
                    1. Touchez le bouton <strong>Partager</strong> dans Safari.<br />
                    2. Faites défiler et choisissez <strong>Sur l&apos;écran d&apos;accueil</strong>.
                  </>
                ) : language === "zh" ? (
                  <>
                    1. 点击 Safari 底部的<strong>分享</strong>按钮。<br />
                    2. 向下滑动并选择<strong>添加到主屏幕</strong>。
                  </>
                ) : (
                  <>
                    1. Pulsa el botón <strong>Compartir</strong> en la barra de Safari.<br />
                    2. Desplázate y elige <strong>Añadir a pantalla de inicio</strong>.
                  </>
                )}
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-emerald-500/20 border border-emerald-500/40 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30 transition cursor-pointer"
              >
                {language === "en"
                  ? "Close"
                  : language === "pt"
                  ? "Fechar"
                  : language === "de"
                  ? "Schließen"
                  : language === "fr"
                  ? "Fermer"
                  : language === "zh"
                  ? "关闭"
                  : "Cerrar"}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
