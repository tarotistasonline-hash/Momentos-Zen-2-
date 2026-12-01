import React from "react";

interface TwinkleTextProps {
  text: string;
  className?: string;
  glowColor?: string; // e.g. "rgba(251, 191, 36, 0.4)"
}

export function TwinkleText({ text, className = "", glowColor = "rgba(251, 191, 36, 0.4)" }: TwinkleTextProps) {
  let globalIndex = 0;
  const words = text.split(" ").filter(Boolean);

  return (
    <span className={`inline-flex flex-wrap justify-center gap-x-[0.28em] leading-tight ${className}`}>
      {words.map((word, wordIdx) => (
        <span key={wordIdx} className="inline-flex whitespace-nowrap">
          {word.split("").map((char, charIdx) => {
            const idx = globalIndex++;
            return (
              <span
                key={charIdx}
                className="animate-twinkle inline-block"
                style={{
                  animationDelay: `${idx * 0.12}s`,
                  animationDuration: `${1.8 + (idx % 3) * 0.4}s`,
                  textShadow: `0 0 8px ${glowColor}`,
                }}
              >
                {char}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}
