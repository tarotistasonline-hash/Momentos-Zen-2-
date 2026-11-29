import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Coffee, Copy, Check, Sparkles, Download, ExternalLink, Heart, RefreshCw } from "lucide-react";

export interface MonetizationConfig {
  mpAlias: string;
  mpLink: string;
  paypalLink: string;
  digitalKitTitle: string;
  digitalKitDescription: string;
  digitalKitPrice: string;
  digitalKitUrl: string;
}

export const DEFAULT_MONETIZATION_CONFIG: MonetizationConfig = {
  mpAlias: "",
  mpLink: "https://mpago.la/1LHyBwV",
  paypalLink: "https://paypal.me/margsaft?locale.x=es_XC&country.x=AR",
  digitalKitTitle: "",
  digitalKitDescription: "",
  digitalKitPrice: "",
  digitalKitUrl: "",
};

interface OracleBonusCard {
  symbol: string;
  title: Record<string, string>;
  message: Record<string, string>;
  affirmation: Record<string, string>;
}

const BONUS_ORACLE_CARDS: OracleBonusCard[] = [
  {
    symbol: "🌙",
    title: {
      es: "La Quietud que Revela",
      en: "The Stillness That Reveals",
      pt: "A Quietude que Revela",
      de: "Die Stille, die Enthüllt",
      fr: "Le Calme qui Révèle",
      zh: "静水照见真相",
    },
    message: {
      es: "No fuerces la respuesta hoy. Cuando el agua deja de agitarse, el fondo se vuelve cristalino por sí solo. Tu intuición ya sabe qué puerta conviene abrir despacio.",
      en: "Do not force the answer today. When water settles, the bottom becomes crystal clear on its own. Your intuition already knows which door to open gently.",
      pt: "Não force a resposta hoje. Quando a água se acalma, o fundo fica cristalino por si só. Sua intuição já sabe qual porta abrir devagar.",
      de: "Erzwinge heute keine Antwort. Wenn das Wasser zur Ruhe kommt, wird der Grund von selbst glasklar. Deine Intuition weiß bereits, welche Tür sich sanft öffnen lässt.",
      fr: "Ne forcez pas la réponse aujourd'hui. Lorsque l'eau s'apaise, le fond devient limpide de lui-même. Votre intuition sait déjà quelle porte ouvrir doucement.",
      zh: "今天不必强求答案。当水面停止波动，水底自然清澈可见。你的直觉早已知道该轻推哪一扇门。",
    },
    affirmation: {
      es: "Confío en el tiempo perfecto de mi camino y suelto la prisa.",
      en: "I trust the perfect timing of my path and release all haste.",
      pt: "Confio no tempo perfeito do meu caminho e solto a pressa.",
      de: "Ich vertraue dem perfekten Timing meines Weges und lasse alle Eile los.",
      fr: "J'ai confiance dans le rythme juste de mon chemin et je lâche toute hâte.",
      zh: "我信任生命道路的完美节奏，放下一切焦急。",
    },
  },
  {
    symbol: "🕯️",
    title: {
      es: "La Chispa Interior",
      en: "The Inner Spark",
      pt: "A Centelha Interior",
      de: "Der Innere Funke",
      fr: "L'Étincelle Intérieure",
      zh: "内在微光",
    },
    message: {
      es: "Un pequeño gesto amable hacia vos hoy cambia la vibración de toda la semana. Protegé tu energía de lo urgente para darle lugar a lo verdadero.",
      en: "One small act of kindness toward yourself today shifts the vibration of your whole week. Protect your energy from mere urgency to make space for truth.",
      pt: "Um pequeno gesto gentil consigo hoje muda a vibração de toda a semana. Proteja sua energia da pressa para dar lugar ao verdadeiro.",
      de: "Eine kleine Geste der Freundlichkeit dir selbst gegenüber verändert heute die Schwingung deiner ganzen Woche.",
      fr: "Un petit geste de bienveillance envers vous-même aujourd'hui transforme l'énergie de toute la semaine. Protégez votre calme de l'urgence.",
      zh: "今天对自己做一个温柔的小举动，就能改变整周的能量频率。守护你的心力，把空间留给真正重要的事。",
    },
    affirmation: {
      es: "Mi luz interior es serena, firme y suficiente para este día.",
      en: "My inner light is serene, steady, and enough for this day.",
      pt: "Minha luz interior é serena, firme e suficiente para este dia.",
      de: "Mein inneres Licht ist ruhig, beständig und genug für diesen Tag.",
      fr: "Ma lumière intérieure est sereine, stable et suffisante pour aujourd'hui.",
      zh: "我内在的光芒宁静而坚定，足以照亮今天。",
    },
  },
  {
    symbol: "🌿",
    title: {
      es: "Raíces en Tierra Firme",
      en: "Roots on Solid Ground",
      pt: "Raízes em Terra Firme",
      de: "Wurzeln auf Festem Grund",
      fr: "Racines en Terre Ferme",
      zh: "扎根大地",
    },
    message: {
      es: "Antes de tomar una decisión importante, volvé al cuerpo: tres respiraciones lentas, hombros sueltos y mente clara. Lo que es para vos no necesita ansiedad.",
      en: "Before making an important choice, return to your body: three slow breaths, relaxed shoulders, clear mind. What is meant for you never requires anxiety.",
      pt: "Antes de tomar uma decisão importante, volte ao corpo: três respirações lentas, ombros soltos e mente clara. O que é seu não exige ansiedade.",
      de: "Kehre vor einer wichtigen Entscheidung in deinen Körper zurück: drei langsame Atemzüge, entspannte Schultern, klarer Geist.",
      fr: "Avant une décision importante, revenez au corps : trois respirations lentes, épaules relâchées, esprit clair. Ce qui vous est destiné n'exige aucune anxiété.",
      zh: "在做出重要决定前，先回到身体：三次缓慢深呼吸，放松双肩，让头脑恢复清明。真正属于你的不需要焦虑。",
    },
    affirmation: {
      es: "Respiro calma, piso con firmeza y atraigo claridad.",
      en: "I breathe calm, walk with steadiness, and attract clarity.",
      pt: "Respiro calma, piso com firmeza e atraio clareza.",
      de: "Ich atme Ruhe, gehe festen Schrittes und ziehe Klarheit an.",
      fr: "Je respire le calme, j'avance avec assurance et j'attire la clarté.",
      zh: "我呼吸平静，踏实前行，吸引清晰与智慧。",
    },
  },
  {
    symbol: "✨",
    title: {
      es: "Sincronicidad Abierta",
      en: "Open Synchronicity",
      pt: "Sincronicidade Aberta",
      de: "Offene Synchronizität",
      fr: "Synchronicité Ouverte",
      zh: "共时性开启",
    },
    message: {
      es: "Prestá atención a las coincidencias sutiles de las próximas 24 horas: una palabra repetida, un recuerdo o una canción traen la confirmación que estabas esperando.",
      en: "Pay attention to subtle coincidences over the next 24 hours: a repeated word, a memory, or a song brings the confirmation you were waiting for.",
      pt: "Preste atenção às coincidências sutis nas próximas 24 horas: uma palavra repetida, uma lembrança ou uma música traz a confirmação que você esperava.",
      de: "Achte in den nächsten 24 Stunden auf feine Zufälle: Ein wiederkehrendes Wort oder eine Erinnerung bringt die Bestätigung, auf die du gewartet hast.",
      fr: "Prêtez attention aux coïncidences subtiles dans les prochaines 24 heures : un mot répété, un souvenir ou une chanson vous apporte une belle confirmation.",
      zh: "留意未来24小时内出现的微妙巧合：一句重复听见的话、一段记忆或一首歌，可能会带来你期待的印证。",
    },
    affirmation: {
      es: "Estoy receptivo/a a las señales luminosas del universo.",
      en: "I am open and receptive to luminous signs from the universe.",
      pt: "Estou receptivo(a) aos sinais luminosos do universo.",
      de: "Ich bin offen und empfänglich für die lichtvollen Zeichen des Universums.",
      fr: "Je suis ouvert(e) et réceptif(ve) aux signes lumineux de l'univers.",
      zh: "我敞开心扉，接纳宇宙送来的光明指引。",
    },
  },
  {
    symbol: "☀️",
    title: {
      es: "El Regalo de la Gratitud",
      en: "The Gift of Gratitude",
      pt: "O Presente da Gratidão",
      de: "Das Geschenk der Dankbarkeit",
      fr: "Le Don de la Gratitude",
      zh: "感恩之礼",
    },
    message: {
      es: "Dar y recibir forman el mismo círculo sagrado. Aquello que agradecés hoy con sinceridad se multiplica en calma, abundancia y vínculos más honestos.",
      en: "Giving and receiving form the same sacred circle. What you sincerely appreciate today multiplies into calm, abundance, and truer connections.",
      pt: "Dar e receber formam o mesmo círculo sagrado. Aquilo que você agradece hoje com sinceridade se multiplica em calma e abundância.",
      de: "Geben und Empfangen bilden denselben heiligen Kreis. Wofür du heute von Herzen dankbar bist, vervielfacht sich in Ruhe und Fülle.",
      fr: "Donner et recevoir forment le même cercle sacré. Ce que vous remerciez sincèrement aujourd'hui se multiplie en calme et en abondance.",
      zh: "给予与接收构成神圣的循环。今天你真诚感恩的一切，都会倍增为内心的宁静与生活的丰盛。",
    },
    affirmation: {
      es: "Agradezco lo que hoy florece y recibo con el corazón abierto.",
      en: "I give thanks for what blooms today and receive with an open heart.",
      pt: "Agradeço o que hoje florece e recebo com o coração aberto.",
      de: "Ich danke für das, was heute erblüht, und empfange mit offenem Herzen.",
      fr: "Je remercie pour ce qui fleurit aujourd'hui et j'accueille à cœur ouvert.",
      zh: "我感恩今日绽放的一切，并以敞开的心迎接美好。",
    },
  },
];

interface CafecitoInviteProps {
  language: string;
  config: MonetizationConfig;
  variant?: "post-reading" | "footer-modal";
  unlocked: boolean;
  onUnlock: () => void;
  onDownloadPdf?: () => void;
  contextLabel?: string;
  onClose?: () => void;
}

export const CafecitoInvite: React.FC<CafecitoInviteProps> = ({
  language,
  config,
  variant = "post-reading",
  unlocked,
  onUnlock,
  onDownloadPdf,
  contextLabel,
  onClose,
}) => {
  const [copiedAlias, setCopiedAlias] = useState(false);
  const [cardIndex, setCardIndex] = useState<number>(() =>
    Math.floor(Math.random() * BONUS_ORACLE_CARDS.length)
  );

  const lang =
    language === "en" || language === "pt" || language === "de" || language === "fr" || language === "zh"
      ? language
      : "es";
  const mpLink = config.mpLink?.trim() || DEFAULT_MONETIZATION_CONFIG.mpLink;
  const paypalLink = config.paypalLink?.trim() || DEFAULT_MONETIZATION_CONFIG.paypalLink;
  const mpAlias = config.mpAlias?.trim() || "";
  const hasKit = Boolean(config.digitalKitTitle?.trim() && config.digitalKitUrl?.trim());
  const activeCard = BONUS_ORACLE_CARDS[cardIndex % BONUS_ORACLE_CARDS.length];

  const handleCopyAlias = async () => {
    if (!mpAlias) return;
    try {
      await navigator.clipboard.writeText(mpAlias);
      setCopiedAlias(true);
      onUnlock();
      setTimeout(() => setCopiedAlias(false), 2600);
    } catch {
      // Fallback copy
      const input = document.createElement("input");
      input.value = mpAlias;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopiedAlias(true);
      onUnlock();
      setTimeout(() => setCopiedAlias(false), 2600);
    }
  };

  const handleDrawAnother = () => {
    setCardIndex((prev) => (prev + 1) % BONUS_ORACLE_CARDS.length);
  };

  const copy = {
    heading:
      variant === "post-reading"
        ? lang === "en"
          ? "Did this guidance bring you clarity?"
          : lang === "pt"
          ? "Esta mensagem trouxe clareza hoje?"
          : lang === "de"
          ? "Hat dir diese Botschaft Klarheit geschenkt?"
          : lang === "fr"
          ? "Cette lecture vous a-t-elle apporté de la clarté ?"
          : lang === "zh"
          ? "今天的指引为你带来启发与平静了吗？"
          : "¿Esta guía te trajo claridad hoy?"
        : lang === "en"
        ? "Buy me a steaming coffee"
        : lang === "pt"
        ? "Pagar um cafezinho fumegante"
        : lang === "de"
        ? "Spendiere einen dampfenden Kaffee"
        : lang === "fr"
        ? "Offrir un petit café fumant"
        : lang === "zh"
        ? "请作者喝一杯热咖啡"
        : "Invítame a un cafecito humeante",
    subtitle:
      lang === "en"
        ? "Your gesture keeps this sanctuary free, serene, and alive. Unlock your bonus Oracle Advice Card below."
        : lang === "pt"
        ? "Seu gesto mantém este refúgio gratuito, sereno e ativo. Desbloqueie sua Carta Conselho Extra abaixo."
        : lang === "de"
        ? "Deine Geste hält diesen ruhigen Ort kostenlos und lebendig. Schalte unten deine Bonus-Orakelkarte frei."
        : lang === "fr"
        ? "Votre geste garde ce sanctuaire gratuit, serein et vivant. Débloquez votre carte conseil bonus ci-dessous."
        : lang === "zh"
        ? "你的支持让这片心灵绿洲保持免费与宁静。支持后即可解锁下方的额外神谕指引卡。"
        : "Tu gesto mantiene este refugio gratuito, sereno y sin cortes. Al apoyar desbloqueás una Carta Consejo Extra de regalo.",
    tierCoffee:
      lang === "en"
        ? "Steaming Coffee"
        : lang === "pt"
        ? "Cafezinho"
        : lang === "de"
        ? "Dampfender Kaffee"
        : lang === "fr"
        ? "Un Petit Café"
        : lang === "zh"
        ? "一杯热咖啡"
        : "Un Cafecito",
    tierCandle:
      lang === "en"
        ? "Intention Candle"
        : lang === "pt"
        ? "Vela de Intenção"
        : lang === "de"
        ? "Intention-Kerze"
        : lang === "fr"
        ? "Bougie d'Intention"
        : lang === "zh"
        ? "心愿蜡烛"
        : "Vela de Intención",
    tierPaypal:
      lang === "en"
        ? "PayPal (Global)"
        : lang === "pt"
        ? "PayPal (Global)"
        : lang === "de"
        ? "PayPal (Weltweit)"
        : lang === "fr"
        ? "PayPal (International)"
        : lang === "zh"
        ? "PayPal（国际支持）"
        : "PayPal (Internacional)",
    copyAlias:
      lang === "en"
        ? "Copy Alias / CVU"
        : lang === "pt"
        ? "Copiar Alias / Chave"
        : lang === "de"
        ? "Alias kopieren"
        : lang === "fr"
        ? "Copier l'alias"
        : lang === "zh"
        ? "复制收款账号"
        : "Copiar Alias",
    copied:
      lang === "en"
        ? "Alias copied!"
        : lang === "pt"
        ? "Copiado!"
        : lang === "de"
        ? "Kopiert!"
        : lang === "fr"
        ? "Alias copié !"
        : lang === "zh"
        ? "已复制！"
        : "¡Alias copiado!",
    alreadySupported:
      lang === "en"
        ? "I already sent a coffee ✨"
        : lang === "pt"
        ? "Já paguei meu cafezinho ✨"
        : lang === "de"
        ? "Ich habe bereits unterstützt ✨"
        : lang === "fr"
        ? "J'ai déjà offert un café ✨"
        : lang === "zh"
        ? "我已请喝咖啡 ✨"
        : "Ya invité mi cafecito ✨",
    giftTitle:
      lang === "en"
        ? "Your Gratitude Gift · Bonus Advice Card"
        : lang === "pt"
        ? "Seu Presente de Gratidão · Carta Conselho Extra"
        : lang === "de"
        ? "Dein Dankbarkeitsgeschenk · Bonus-Orakelkarte"
        : lang === "fr"
        ? "Votre Cadeau de Gratitude · Carte Conseil Bonus"
        : lang === "zh"
        ? "感恩回礼 · 额外神谕指引卡"
        : "Tu Regalo de Gratitud · Carta Consejo Extra",
    anotherCard:
      lang === "en"
        ? "Draw another card"
        : lang === "pt"
        ? "Tirar outra carta"
        : lang === "de"
        ? "Neue Karte ziehen"
        : lang === "fr"
        ? "Tirer une autre carte"
        : lang === "zh"
        ? "再抽一张"
        : "Sacar otra carta",
    downloadPdf:
      lang === "en"
        ? "Save Reading PDF"
        : lang === "pt"
        ? "Baixar Leitura em PDF"
        : lang === "de"
        ? "Lesung als PDF speichern"
        : lang === "fr"
        ? "Enregistrer la lecture en PDF"
        : lang === "zh"
        ? "保存解读为 PDF"
        : "Guardar Lectura en PDF",
    kitBadge:
      lang === "en"
        ? "Downloadable Zen Kit"
        : lang === "pt"
        ? "Kit Digital para Baixar"
        : lang === "de"
        ? "Digitales Zen-Kit"
        : lang === "fr"
        ? "Kit Zen Téléchargeable"
        : lang === "zh"
        ? "可下载数字禅意包"
        : "Kit Digital Descargable",
    kitButton:
      lang === "en"
        ? "Get Instant Download"
        : lang === "pt"
        ? "Baixar Agora"
        : lang === "de"
        ? "Sofort herunterladen"
        : lang === "fr"
        ? "Téléchargement immédiat"
        : lang === "zh"
        ? "立即获取下载"
        : "Obtener Descarga Automática",
  };

  const containerClass =
    variant === "post-reading"
      ? "mt-2 p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-amber-950/20 via-slate-950/70 to-slate-900/60 border border-amber-500/25 shadow-xl shadow-black/30 flex flex-col gap-4"
      : "flex flex-col gap-3.5";

  return (
    <div className={containerClass}>
      {/* Header with animated steaming cup */}
      <div className="flex items-start gap-3">
        <div className="relative w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center shrink-0 mt-0.5">
          <Coffee className="w-5 h-5 text-amber-400 relative z-10" />
          <motion.span
            className="absolute w-[1.5px] h-2.5 bg-amber-300/80 rounded-full"
            style={{ left: "34%", top: "1px" }}
            animate={{ y: [0, -6], opacity: [0, 0.9, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            className="absolute w-[1.5px] h-3 bg-orange-300/70 rounded-full"
            style={{ left: "54%", top: "0px" }}
            animate={{ y: [0, -8], opacity: [0, 0.85, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
          />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-black text-amber-300 tracking-wide">
              {copy.heading}
            </h4>
            {contextLabel && variant === "post-reading" && (
              <span className="text-[9px] uppercase tracking-widest text-amber-400/70 font-bold hidden sm:inline">
                {contextLabel}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-300/90 leading-relaxed mt-1">
            {copy.subtitle}
          </p>
        </div>
      </div>

      {/* Symbolic support options */}
      <div className={`grid gap-2 ${variant === "post-reading" ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1"}`}>
        <a
          href={mpLink}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            onUnlock();
          }}
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/25 hover:border-amber-400/50 text-xs font-bold text-amber-200 hover:text-white transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="text-sm">☕</span>
            <span>{copy.tierCoffee}</span>
          </span>
          <span className="text-[10px] text-amber-400/90 font-semibold flex items-center gap-1">
            🇦🇷 MP <ExternalLink className="w-3 h-3" />
          </span>
        </a>

        <a
          href={mpLink}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            onUnlock();
          }}
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 hover:border-orange-400/45 text-xs font-bold text-orange-200 hover:text-white transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="text-sm">🕯️</span>
            <span>{copy.tierCandle}</span>
          </span>
          <span className="text-[10px] text-orange-300/90 font-semibold flex items-center gap-1">
            🇦🇷 MP <ExternalLink className="w-3 h-3" />
          </span>
        </a>

        <a
          href={paypalLink}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            onUnlock();
          }}
          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 hover:border-sky-400/45 text-xs font-bold text-sky-200 hover:text-white transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span className="text-sm">🌎</span>
            <span>{copy.tierPaypal}</span>
          </span>
          <ExternalLink className="w-3 h-3 text-sky-400" />
        </a>
      </div>

      {/* Alias quick-copy + Instant gratitude trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {mpAlias ? (
          <button
            type="button"
            onClick={handleCopyAlias}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-amber-500/25 text-[11px] font-bold text-amber-300 transition-all cursor-pointer active:scale-95"
          >
            {copiedAlias ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">{copy.copied}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {copy.copyAlias}: <strong className="font-mono text-white">{mpAlias}</strong>
                </span>
              </>
            )}
          </button>
        ) : (
          <span className="text-[10px] text-slate-400 flex items-center gap-1">
            <Heart className="w-3 h-3 text-rose-400" />
            {lang === "en"
              ? "100% free sanctuary, sustained by gratitude"
              : lang === "pt"
              ? "Santuário 100% gratuito, mantido com gratidão"
              : lang === "fr"
              ? "Sanctuaire 100% gratuit, soutenu par la gratitude"
              : lang === "zh"
              ? "100% 免费的心灵空间，由感恩支持维持"
              : "Refugio 100% gratuito, sostenido con gratitud"}
          </span>
        )}

        {!unlocked && (
          <button
            type="button"
            onClick={onUnlock}
            className="text-[11px] font-bold text-amber-400/90 hover:text-amber-300 underline underline-offset-2 transition-colors cursor-pointer"
          >
            {copy.alreadySupported}
          </button>
        )}
      </div>

      {/* Automatic Gratitude Gift (Bonus Advice Card + Direct PDF if available) */}
      <AnimatePresence>
        {unlocked && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/35 via-slate-950/80 to-amber-950/20 border border-emerald-500/30 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                {copy.giftTitle}
              </span>
              <button
                type="button"
                onClick={handleDrawAnother}
                className="text-[10px] font-bold text-slate-300 hover:text-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                {copy.anotherCard}
              </button>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-center text-xl shrink-0">
                {activeCard.symbol}
              </div>
              <div className="flex-1 min-w-0">
                <h5 className="text-xs font-serif font-bold text-amber-200">
                  {activeCard.title[lang] || activeCard.title.es}
                </h5>
                <p className="text-[11px] text-slate-300 leading-relaxed mt-1">
                  {activeCard.message[lang] || activeCard.message.es}
                </p>
                <p className="text-[11px] italic text-emerald-300/95 font-medium mt-1.5">
                  "{activeCard.affirmation[lang] || activeCard.affirmation.es}"
                </p>
              </div>
            </div>

            {onDownloadPdf && (
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={onDownloadPdf}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {copy.downloadPdf}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Optional Automated Digital Kit Spotlight (only rendered if configured by owner) */}
      {hasKit && (
        <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-purple-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[9px] font-extrabold uppercase tracking-widest text-purple-300 bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 rounded-md">
                {copy.kitBadge}
              </span>
              {config.digitalKitPrice?.trim() && (
                <span className="text-[11px] font-bold text-amber-300">
                  {config.digitalKitPrice}
                </span>
              )}
            </div>
            <h5 className="text-xs font-bold text-slate-100 mt-1">
              {config.digitalKitTitle}
            </h5>
            {config.digitalKitDescription?.trim() && (
              <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                {config.digitalKitDescription}
              </p>
            )}
          </div>
          <a
            href={config.digitalKitUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onClose?.()}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-amber-600 hover:from-purple-500 hover:to-amber-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shrink-0 transition-all shadow-md"
          >
            <span>{copy.kitButton}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
};
