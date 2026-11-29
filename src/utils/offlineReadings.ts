// Offline procedural reading & spiritual wisdom generators used by the Service Worker
// when the user loses network connectivity.

const TAROT_DECK = [
  "El Loco", "El Mago", "La Sacerdotisa", "La Emperatriz", "El Emperador", "El Hierofante", "Los Enamorados", "El Carro",
  "La Fuerza", "El Ermitaño", "La Rueda de la Fortuna", "La Justicia", "El Colgado", "La Muerte", "La Templanza",
  "El Diablo", "La Torre", "La Estrella", "La Luna", "El Sol", "El Juicio", "El Mundo",
  "As de Copas", "Dos de Copas", "Tres de Copas", "Cuatro de Copas", "Cinco de Copas", "Seis de Copas", "Siete de Copas", "Ocho de Copas", "Nueve de Copas", "Diez de Copas", "Sota de Copas", "Caballero de Copas", "Reina de Copas", "Rey de Copas",
  "As de Oros", "Dos de Oros", "Tres de Oros", "Cuatro de Oros", "Cinco de Oros", "Seis de Oros", "Siete de Oros", "Ocho de Oros", "Nueve de Oros", "Diez de Oros", "Sota de Oros", "Caballero de Oros", "Reina de Oros", "Rey de Oros",
  "As de Espadas", "Dos de Espadas", "Tres de Espadas", "Cuatro de Espadas", "Cinco de Espadas", "Seis de Espadas", "Siete de Espadas", "Ocho de Espadas", "Nueve de Espadas", "Diez de Espadas", "Sota de Espadas", "Caballero de Espadas", "Reina de Espadas", "Rey de Espadas",
  "As de Bastos", "Dos de Bastos", "Tres de Bastos", "Cuatro de Bastos", "Cinco de Bastos", "Seis de Bastos", "Siete de Bastos", "Ocho de Bastos", "Nueve de Bastos", "Diez de Bastos", "Sota de Bastos", "Caballero de Bastos", "Reina de Bastos", "Rey de Bastos"
];

const RUNES_DECK = [
  { name: "Fehu", symbol: "ᚠ", meaning: "Riqueza, Abundancia, Nuevos comienzos" },
  { name: "Uruz", symbol: "ᚢ", meaning: "Fuerza, Vitalidad, Salud, Coraje" },
  { name: "Thurisaz", symbol: "ᚦ", meaning: "Fuerza defensiva, Conflictos, Catalizador" },
  { name: "Ansuz", symbol: "ᚨ", meaning: "Sabiduría, Comunicación, Mensajes divinos" },
  { name: "Raidho", symbol: "ᚱ", meaning: "Viaje, Evolución, Ritmo de vida" },
  { name: "Kenaz", symbol: "ᚲ", meaning: "Fuego, Antorcha, Claridad, Inspiración" },
  { name: "Gebo", symbol: "ᚷ", meaning: "Regalo, Alianzas, Equilibrio, Unión" },
  { name: "Wunjo", symbol: "ᚹ", meaning: "Alegría, Armonía, Gloria, Confort" },
  { name: "Hagalaz", symbol: "ᚺ", meaning: "Granizo, Fuerzas destructivas o de cambio" },
  { name: "Nauthiz", symbol: "ᚾ", meaning: "Necesidad, Resistencia, Paciencia, Superación" },
  { name: "Isa", symbol: "ᛁ", meaning: "Hielo, Pausa, Concentración, Reflexión" },
  { name: "Jera", symbol: "ᛃ", meaning: "Cosecha, Ciclos, Recompensa al esfuerzo" },
  { name: "Eihwaz", symbol: "ᛇ", meaning: "Tejo, Fuerza, Resistencia, Árbol cósmico" },
  { name: "Perthro", symbol: "ᛈ", meaning: "Misterio, Destino, Azar, Revelación" },
  { name: "Algiz", symbol: "ᛉ", meaning: "Protección, Guía espiritual, Alerta" },
  { name: "Sowilo", symbol: "ᛊ", meaning: "Sol, Victoria, Claridad, Éxito rotundo" },
  { name: "Tiwaz", symbol: "ᛏ", meaning: "Victoria, Sacrificio, Justicia, Honor" },
  { name: "Berkano", symbol: "ᛒ", meaning: "Renacimiento, Crecimiento, Maternidad, Fertilidad" },
  { name: "Ehwaz", symbol: "ᛖ", meaning: "Caballo, Progreso, Viajes, Trabajo en equipo" },
  { name: "Mannaz", symbol: "ᛗ", meaning: "Humanidad, Autoconocimiento, Comunidad" },
  { name: "Laguz", symbol: "ᛚ", meaning: "Agua, Intuición, Fluidez, Emociones" },
  { name: "Ingwaz", symbol: "ᛜ", meaning: "Semilla, Energía creadora, Reposo protector" },
  { name: "Dagaz", symbol: "ᛞ", meaning: "Amanecer, Transformación, Despertar de conciencia" },
  { name: "Othala", symbol: "ᛟ", meaning: "Herencia, Patria, Familia, Hogar, Legado" }
];

const SEFIROT_LIST = [
  { name: "Keter", archetype: "La Corona", value: "Consciencia Suprema, Voluntad divina, el Origen" },
  { name: "Chokhmah", archetype: "La Sabiduría", value: "Inspiración pura, fuerza creativa, intuición" },
  { name: "Binah", archetype: "La Comprensión", value: "Estructura, entendimiento lógico, la gran madre" },
  { name: "Chesed", archetype: "La Misericordia", value: "Amor ilimitado, generosidad, expansión" },
  { name: "Gevurah", archetype: "La Severidad / Fuerza", value: "Disciplina, justicia, límites, rigor" },
  { name: "Tiferet", archetype: "La Belleza", value: "Equilibrio, corazón, armonía, autoconocimiento" },
  { name: "Netzah", archetype: "La Victoria", value: "Emociones, persistencia, pasión, fuerza artística" },
  { name: "Hod", archetype: "El Esplendor", value: "Intelecto, comunicación, verdad, magia práctica" },
  { name: "Yesod", archetype: "El Fundamento", value: "Inconsciente, sueños, energía psíquica, canalización" },
  { name: "Malkuth", archetype: "El Reino", value: "El mundo físico, manifestación real, conexión con la tierra" }
];

const ANGELS_LIST = [
  { name: "Arcángel Miguel", key: "michael", crystal: "Lapislázuli", virtue: "Protección y Fuerza", title: "Defensor de la Luz y de tu Poder Personal" },
  { name: "Arcángel Gabriel", key: "gabriel", crystal: "Cuarzo Hialino", virtue: "Comunicación y Creatividad", title: "Mensajero de Nuevos Comienzos y Revelaciones" },
  { name: "Arcángel Rafael", key: "raphael", crystal: "Aventurina Verde", virtue: "Sanación y Armonía", title: "Médico del Alma y Guía en el Camino" },
  { name: "Arcángel Uriel", key: "uriel", crystal: "Ojo de Tigre", virtue: "Sabiduría y Paz", title: "Luz de la Sabiduría Divina y Abundancia de Ideas" },
  { name: "Arcángel Chamuel", key: "chamuel", crystal: "Cuarzo Rosa", virtue: "Amor Incondicional", title: "Faro del Amor Divino y Sanador del Corazón" },
  { name: "Arcángel Jofiel", key: "jophiel", crystal: "Citrino", virtue: "Belleza e Inspiración", title: "Iluminador de Mentes y Despertador de la Belleza Interior" },
  { name: "Arcángel Zadquiel", key: "zadkiel", crystal: "Amatista", virtue: "Transmutación y Perdón", title: "Guardián de la Llama Violeta y de la Libertad Espiritual" },
  { name: "Ángel de la Armonía", key: "harmony", crystal: "Aguamarina", virtue: "Paz Mental", title: "Traedor de Calma en Tiempos de Tempestad" },
  { name: "Ángel de la Abundancia", key: "abundance", crystal: "Pirita", virtue: "Prosperidad", title: "Canal de Flujo Infinito de Bendiciones de la Tierra" },
  { name: "Ángel de la Gratitud", key: "gratitude", crystal: "Turmalina Rosa", virtue: "Alineación del Corazón", title: "Despertador del Gozo Sagrado y del Aprecio Diario" }
];

const N_VALUES: Record<string, number> = {
  a: 1, j: 1, s: 1,
  b: 2, k: 2, t: 2,
  c: 3, l: 3, u: 3,
  d: 4, m: 4, v: 4,
  e: 5, n: 5, w: 5,
  f: 6, o: 6, x: 6,
  g: 7, p: 7, y: 7,
  h: 8, q: 8, z: 8,
  i: 9, r: 9
};

function reduceToSingleDigit(num: number, master = true): number {
  while (num > 9) {
    if (master && (num === 11 || num === 22 || num === 33)) return num;
    num = String(num).split("").reduce((sum, ch) => sum + Number(ch), 0);
  }
  return num;
}

function calculateNumerology(fullName: string, birthDate: string) {
  const cleanDate = (birthDate || "").replace(/[^0-9]/g, "");
  const sumDateDigits = cleanDate.split("").reduce((sum, c) => sum + Number(c), 0);
  const lifePath = reduceToSingleDigit(sumDateDigits, true);

  const cleanName = (fullName || "").toLowerCase().replace(/[^a-zñ]/g, "");
  const nameSum = cleanName.split("").reduce((sum, char) => sum + (N_VALUES[char === "ñ" ? "n" : char] || 0), 0);
  const expression = reduceToSingleDigit(nameSum, true);

  const vowels: string[] = cleanName.match(/[aeiou]/g) || [];
  const vowelSum = vowels.reduce((sum: number, char: string) => sum + (N_VALUES[char] || 0), 0);
  const soulUrge = reduceToSingleDigit(vowelSum, true);

  const consonants: string[] = cleanName.match(/[^aeiou]/g) || [];
  const consonantSum = consonants.reduce((sum: number, char: string) => sum + (N_VALUES[char === "ñ" ? "n" : char] || 0), 0);
  const personality = reduceToSingleDigit(consonantSum, true);

  return { lifePath, expression, soulUrge, personality };
}

function drawTarot(count: number) {
  const shuffled = [...TAROT_DECK].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((card) => ({
    name: card,
    isReversed: Math.random() > 0.72
  }));
}

function drawRunes(count: number) {
  const shuffled = [...RUNES_DECK].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((rune) => ({
    ...rune,
    isReversed: Math.random() > 0.75
  }));
}

function getOfflineZenAdvice(mood: string, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";
  const m = (mood || "neutral").toLowerCase();

  let title = "";
  let reflection = "";
  let exerciseName = "";
  let exerciseDesc = "";
  let mantra = "";
  let actions: string[] = [];

  if (isEn) {
    if (m === "ansioso" || m === "anxious") {
      title = "Calming the Raging River";
      reflection = "When anxiety arises, it is like a river after a storm. Do not fight the waves; instead, step onto the shore. Your thoughts are simply clouds passing through an infinite sky. Breathe into the present moment.";
      exerciseName = "The Anchoring Breath (4-4-8)";
      exerciseDesc = "Inhale deeply for 4 seconds, hold gently for 4 seconds, and exhale slowly for 8 seconds. Repeat 10 times to ground your nervous system.";
      mantra = "I am safe, grounded, and present in this very breath.";
      actions = ["Drink warm herbal tea without screens.", "Take a slow 5-minute walk.", "Place one hand over your heart and breathe."];
    } else if (m === "tired" || m === "cansado") {
      title = "Restoring the Vital Light";
      reflection = "Fatigue is the body's sacred invitation to return to the source. Allow yourself to release the need to achieve or solve. True clarity begins with radical rest.";
      exerciseName = "Rejuvenating Body Scan";
      exerciseDesc = "Sit or lie comfortably and move warm attention from your toes up through your legs, chest, shoulders, and brow, letting go of all tension.";
      mantra = "My worth is not defined by my doing. I am free to rest.";
      actions = ["Rest with closed eyes for 10 minutes.", "Splash cool water on your face.", "Stretch gently toward the sky."];
    } else {
      title = "The Present Moment is the Path";
      reflection = "Every moment is an open door to peace. You do not need to seek enlightenment in a distant temple; it is right here in the gentle rise and fall of your breath.";
      exerciseName = "Somatic Center Meditation";
      exerciseDesc = "Sit upright with a relaxed spine, notice the cool air entering your nostrils and warm air leaving, and observe the quiet pause between breaths.";
      mantra = "Here and now, everything is exactly as it needs to be.";
      actions = ["Clear three objects from your workspace.", "Take three slow breaths before speaking.", "Name three simple things you appreciate today."];
    }
  } else if (isFr) {
    title = m === "ansioso" || m === "anxious" ? "Apaiser la Rivière Agitée" : "L'Instant Présent est le Chemin";
    reflection = "Même hors ligne, votre temple intérieur demeure ouvert. Chaque respiration consciente vous ancre dans l'ici et maintenant et dissipe le bruit passager.";
    exerciseName = "Respiration d'Ancrage (4-4-8)";
    exerciseDesc = "Inspirez profondément pendant 4 secondes, retenez doucement 4 secondes et expirez lentement pendant 8 secondes en relâchant vos épaules.";
    mantra = "Ici et maintenant, je suis en paix et présent dans mon centre.";
    actions = ["Buvez une tisane chaude en pleine conscience.", "Marchez lentement pendant 5 minutes.", "Prenez trois respirations lentes avant de continuer."];
  } else if (isZh) {
    title = m === "ansioso" || m === "anxious" ? "平息奔涌的心流" : "当下即是归途";
    reflection = "即使暂时离线，您内心的圣殿依然敞开。每一次觉知呼吸，都能将思绪安顿在此时此刻，化解浮躁与喧嚣。";
    exerciseName = "安住锚定呼吸法 (4-4-8)";
    exerciseDesc = "深吸气4秒，轻柔屏息4秒，再缓缓呼气8秒，同时放松双肩与眉心。";
    mantra = "此时此刻，我安稳、平静地临在于呼吸之中。";
    actions = ["远离屏幕，静心喝一杯温水或热茶。", "慢步走动5分钟，感受脚步落地。", "在下一项事务前做三次深长呼吸。"];
  } else if (isPt) {
    title = m === "ansioso" || m === "anxious" ? "Acalmando o Rio em Fúria" : "O Momento Presente é o Caminho";
    reflection = "Mesmo sem conexão, o templo interior permanece aberto. Cada respiração consciente ancora sua mente no agora e dissolve o ruído passageiro.";
    exerciseName = "Respiração de Ancoragem (4-4-8)";
    exerciseDesc = "Inspire profundamente por 4 segundos, segure por 4 segundos e expire lentamente por 8 segundos, relaxando os ombros.";
    mantra = "Aqui e agora, estou em paz e presente no meu centro.";
    actions = ["Beba um copo de água com atenção plena.", "Caminhe devagar por 5 minutos.", "Respire fundo antes de sua próxima atividade."];
  } else if (isDe) {
    title = "Der gegenwärtige Moment ist der Pfad";
    reflection = "Auch offline bleibt dein innerer Tempel geöffnet. Jeder bewusste Atemzug verankert deinen Geist im Hier und Jetzt und bringt Stille.";
    exerciseName = "Verankerungsatmung (4-4-8)";
    exerciseDesc = "Atme 4 Sekunden tief ein, halte sanft 4 Sekunden und atme 8 Sekunden ruhig aus.";
    mantra = "Hier und jetzt bin ich geerdet, ruhig und ganz bei mir.";
    actions = ["Trinke langsam eine Tasse Tee.", "Mache eine kurze Pause ohne Bildschirm.", "Nimm drei ruhige Atemzüge."];
  } else {
    if (m === "ansioso" || m === "anxious") {
      title = "Calmando el Río Revuelto";
      reflection = "Cuando la ansiedad aparece, es como un río tras la tormenta. No luches contra las olas; da un paso hacia la orilla y recuerda que tus pensamientos son solo nubes en un cielo infinito.";
      exerciseName = "Respiración de Anclaje (4-4-8)";
      exerciseDesc = "Inhala profundamente durante 4 segundos, retén suavemente 4 segundos y exhala lento en 8 segundos liberando mandíbula y hombros. Repite 10 ciclos.";
      mantra = "Estoy a salvo, enraizado y presente en esta respiración.";
      actions = ["Toma una infusión tibia sin mirar pantallas.", "Camina 5 minutos sintiendo cada paso.", "Coloca tu mano en el corazón y respira lento."];
    } else if (m === "tired" || m === "cansado") {
      title = "Restaurando la Luz Interna";
      reflection = "El cansancio es el llamado sagrado del cuerpo para volver a la fuente. Suelta la urgencia de producir; el descanso consciente es un acto profundo de sabiduría.";
      exerciseName = "Escaneo Corporal de Descanso";
      exerciseDesc = "Recorre mentalmente tu cuerpo desde los pies hasta la coronilla enviando calma y relajando cada músculo con cada exhalación.";
      mantra = "Mi valor no depende de mi prisa. Me doy permiso de descansar.";
      actions = ["Recuéstate 10 minutos con los ojos cerrados.", "Refresca tu rostro con agua pura.", "Estira suavemente tus brazos y espalda."];
    } else {
      title = "El Momento Presente es el Sendero";
      reflection = "El único momento real es el ahora. No necesitas viajar a ningún templo lejano para hallar paz; reside aquí mismo, en la quietud de cada respiración.";
      exerciseName = "Meditación del Centro Somático";
      exerciseDesc = "Adopta una postura erguida y cómoda, observa el aire entrar y salir por tu nariz y descansa en el silencio entre cada respiración.";
      mantra = "Aquí y ahora, todo está en perfecto equilibrio.";
      actions = ["Ordena tu espacio inmediato.", "Haz tres respiraciones pausadas antes de hablar.", "Agradece en silencio tres regalos simples de hoy."];
    }
  }

  return {
    title,
    reflection,
    mindfulnessExercise: { name: exerciseName, description: exerciseDesc, durationMinutes: 5 },
    mantra,
    practicalActions: actions,
    isFallback: true
  };
}

function getOfflineTarot(question: string, type: string, language: string) {
  const cardCount = type === "1-card" ? 1 : type === "3-card" ? 3 : 5;
  const drawnCards = drawTarot(cardCount);
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";

  const interpretations = drawnCards.map((card, idx) => {
    let posName = "";
    if (type === "1-card") {
      posName = isEn ? "Core Guidance" : isPt ? "Orientação Central" : isFr ? "Guidance Centrale" : isZh ? "核心指引" : "Guía Central";
    } else if (type === "3-card") {
      const positions = isEn ? ["Past", "Present", "Future"]
        : isPt ? ["Passado", "Presente", "Futuro"]
        : isFr ? ["Passé", "Présent", "Futur"]
        : isZh ? ["过去", "现在", "未来"]
        : ["Pasado", "Presente", "Futuro"];
      posName = positions[idx] || "Aspect";
    } else {
      const positions = isEn
        ? ["Context", "Current Challenge", "Subconscious Anchor", "Practical Tool", "Spiritual Outcome"]
        : isPt
        ? ["Contexto", "Desafio Atual", "Âncora Subconsciente", "Ferramenta Prática", "Resultado Espiritual"]
        : isFr
        ? ["Contexte", "Défi Actuel", "Ancrage Subconscient", "Outil Pratique", "Dénouement Spirituel"]
        : isZh
        ? ["当前背景", "核心挑战", "潜意识锚点", "实践工具", "灵性结果"]
        : ["Contexto Socio-emocional", "Desafío Actual", "Anclaje Subconsciente", "Herramienta Práctica", "Resultado Espiritual"];
      posName = positions[idx] || "Aspect";
    }

    const meaning = isEn
      ? `The card ${card.name} (${card.isReversed ? "reversed" : "upright"}) reflects your question "${question}". ${card.isReversed ? "Look inward to gently dissolve subtle resistance." : "The path ahead is receptive to clear, calm action."}`
      : isPt
      ? `A carta ${card.name} (${card.isReversed ? "invertida" : "direta"}) espelha sua consulta "${question}". ${card.isReversed ? "Olhe para dentro para dissolver bloqueios sutis." : "O caminho responde bem a ações claras e serenas."}`
      : isFr
      ? `La carte ${card.name} (${card.isReversed ? "inversée" : "à l'endroit"}) reflète votre question « ${question} ». ${card.isReversed ? "Regardez à l'intérieur pour dissoudre doucement les résistances subtiles." : "La voie est ouverte à une action calme et claire."}`
      : isZh
      ? `牌面「${card.name}」（${card.isReversed ? "逆位" : "正位"}）映射了您的问题「${question}」。${card.isReversed ? "请向内觉察，温柔化解细微的抗拒与犹豫。" : "前路敞开，适合以平静清明的行动迈步向前。"}`
      : `La carta ${card.name} en posición ${card.isReversed ? "invertida" : "derecha"} actúa como espejo para tu consulta "${question}". ${card.isReversed ? "El aprendizaje es interno: observa con calma dónde retienes tu energía." : "La energía fluye hacia afuera: avanza con serenidad y confianza."}`;

    return { cardName: card.name, positionName: posName, isReversed: card.isReversed, meaning };
  });

  return {
    summary: isEn
      ? "Your offline Tarot draw reveals an intimate mirror of your present process, inviting clarity, patience, and self-compassion."
      : isPt
      ? "Sua tiragem offline de Tarot revela um espelho íntimo do seu momento, convidando à clareza e serenidade."
      : isFr
      ? "Votre tirage de Tarot hors ligne reflète avec douceur votre cheminement actuel, vous invitant à la clarté et à la patience."
      : isZh
      ? "您的离线塔罗抽牌如实映照出当下的心境历程，邀请您保持清明、耐心与自我慈悲。"
      : "Tu tirada de Tarot (modo offline) refleja con claridad tu momento presente, invitándote a contemplar cada desafío como un paso consciente de evolución.",
    interpretations,
    advice: isEn
      ? "Trust your inner rhythm and align your next step with calm truth."
      : isPt
      ? "Confie no seu ritmo interior e alinhe o próximo passo com a verdade serena."
      : isFr
      ? "Faites confiance à votre rythme intérieur et alignez votre prochain pas sur une vérité sereine."
      : isZh
      ? "信任您内在的节奏，以平静的真实之心走出下一步。"
      : "Confía en tu ritmo interior y alinea tus decisiones con tu verdad más serena.",
    drawnCards,
    isFallback: true
  };
}

function getOfflineRunes(question: string, type: string, language: string) {
  const runeCount = type === "1-rune" ? 1 : 3;
  const drawn = drawRunes(runeCount);
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";

  const interpretations = drawn.map((rune, idx) => {
    const pos = type === "1-rune"
      ? (isEn ? "Active Guidance" : isPt ? "Guia Ativo" : isFr ? "Guidance Active" : isZh ? "当前指引" : "Guía Activa")
      : ((isEn ? ["Root", "Challenge", "Potential"] : isPt ? ["Raiz", "Desafio", "Potencial"] : isFr ? ["Racine", "Défi", "Potentiel"] : isZh ? ["根源", "挑战", "潜能"] : ["Origen / Raíz", "Desafío Actual", "Potencial Futuro"])[idx] || "Aspect");
    const meaning = isEn
      ? `The rune ${rune.name} (${rune.symbol}) ${rune.isReversed ? "reversed" : "upright"} highlights ${rune.meaning.toLowerCase()} for "${question}".`
      : isPt
      ? `A runa ${rune.name} (${rune.symbol}) ${rune.isReversed ? "invertida" : "direta"} destaca ${rune.meaning.toLowerCase()} para "${question}".`
      : isFr
      ? `La rune ${rune.name} (${rune.symbol}) ${rune.isReversed ? "inversée" : "à l'endroit"} met en lumière : ${rune.meaning.toLowerCase()} concernant « ${question} ».`
      : isZh
      ? `符文 ${rune.name} (${rune.symbol})（${rune.isReversed ? "逆位" : "正位"}）在「${question}」中揭示了：${rune.meaning}。`
      : `La runa ${rune.name} (${rune.symbol}) en posición ${rune.isReversed ? "invertida" : "derecha"} señala ${rune.meaning.toLowerCase()} en relación con "${question}".`;
    return { runeName: rune.name, symbol: rune.symbol, position: pos, isReversed: rune.isReversed, meaning };
  });

  return {
    summary: isEn
      ? "The ancestral wisdom of the runes invites patience, rooted strength, and harmony with natural cycles."
      : isPt
      ? "A sabedoria ancestral das runas convida à paciência e à força enraizada."
      : isFr
      ? "La sagesse ancestrale des runes invite à la patience, à la force enracinée et à l'harmonie avec les cycles naturels."
      : isZh
      ? "古老的北欧符文智慧邀请您保持耐心、扎根内在力量，并与自然周期同频。"
      : "La sabiduría ancestral de las runas nórdicas te invita a sostener tu centro con paciencia, fortaleza y sincronía con los ritmos naturales.",
    interpretations,
    advice: isEn
      ? "\"The roots of Yggdrasil run deeper than any storm.\" Stay centered."
      : isPt
      ? "\"As raízes de Yggdrasil são mais profundas que qualquer tempestade.\" Mantenha-se centrado."
      : isFr
      ? "« Les racines d'Yggdrasil plongent plus profondément que toute tempête. » Restez centré."
      : isZh
      ? "“世界之树尤克特拉希尔的根系比任何风暴都更深沉。”请安住中心。"
      : "\"No temas a la tormenta, pues las raíces de Yggdrasil se hunden más profundo que cualquier vendaval.\" Mantén tu calma interior.",
    drawn,
    isFallback: true
  };
}

function getOfflineNumerology(fullName: string, birthDate: string, language: string) {
  const scores = calculateNumerology(fullName || "Buscador", birthDate || "2000-01-01");
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";

  return {
    introduction: isEn
      ? `Welcome, ${fullName}. Your name and birth date (${birthDate}) weave a unique vibrational signature.`
      : isPt
      ? `Bem-vindo, ${fullName}. Seu nome e data de nascimento (${birthDate}) tecem uma vibração única.`
      : isFr
      ? `Bienvenue, ${fullName}. Votre nom et votre date de naissance (${birthDate}) tissent une signature vibratoire unique.`
      : isZh
      ? `欢迎，${fullName}。您的姓名与出生日期（${birthDate}）共同编织出独特的灵魂振动密码。`
      : `Te damos la bienvenida, ${fullName}. La vibración de tu nombre y tu fecha sagrada (${birthDate}) conforman una arquitectura energética única.`,
    lifePathInterpretation: isEn
      ? `Life Path ${scores.lifePath} is your core spiritual coordinate, guiding growth, authenticity, and mastery.`
      : isPt
      ? `Caminho de Vida ${scores.lifePath} é sua coordenada espiritual central de evolução.`
      : isFr
      ? `Le Chemin de Vie ${scores.lifePath} est votre coordonnée spirituelle centrale, guidant votre évolution et votre authenticité.`
      : isZh
      ? `生命灵数 ${scores.lifePath} 是您灵魂成长的核心坐标，指引您的觉醒、真实表达与自我超越。`
      : `Tu Sendero de Vida ${scores.lifePath} es tu coordenada espiritual principal, marcando tu misión de aprendizaje y autenticidad.`,
    expressionInterpretation: isEn
      ? `Expression Number ${scores.expression} reflects your innate talents and constructive presence in the world.`
      : isPt
      ? `Número de Expressão ${scores.expression} reflete seus talentos inatos e legado.`
      : isFr
      ? `Le Nombre d'Expression ${scores.expression} reflète vos talents innés et votre présence créative dans le monde.`
      : isZh
      ? `天赋表现数 ${scores.expression} 映射出您与生俱来的才华及在世间创造光亮的方式。`
      : `Tu Número de Expresión ${scores.expression} describe tus dones innatos y la forma en que proyectas tu luz al mundo.`,
    soulUrgeInterpretation: isEn
      ? `Soul Urge ${scores.soulUrge} reveals the quiet longing of your heart and what truly nourishes your spirit.`
      : isPt
      ? `Desejo da Alma ${scores.soulUrge} revela o anseio silencioso do seu coração.`
      : isFr
      ? `L'Élan Spirituel ${scores.soulUrge} révèle l'aspiration silencieuse de votre cœur et ce qui nourrit votre âme.`
      : isZh
      ? `灵魂渴望数 ${scores.soulUrge} 揭示您内心深处最真实的呼唤与滋养灵魂的源泉。`
      : `Tu Deseo del Alma ${scores.soulUrge} revela aquello que tu corazón anhela en silencio para sentirse en plenitud.`,
    personalityInterpretation: isEn
      ? `Personality Number ${scores.personality} mirrors how others first perceive your outer energy.`
      : isPt
      ? `Número de Personalidade ${scores.personality} mostra como os outros percebem sua energia.`
      : isFr
      ? `Le Nombre de Personnalité ${scores.personality} reflète la manière dont les autres perçoivent votre énergie extérieure.`
      : isZh
      ? `人格外在数 ${scores.personality} 反映出他人最初感受到的您的气场与能量特质。`
      : `Tu Número de Personalidad ${scores.personality} actúa como tu carta de presentación vibracional ante el mundo.`,
    cosmicAdvice: isEn
      ? `Align your daily rhythm with Life Path ${scores.lifePath} and trust your timing.`
      : isPt
      ? `Alinhe seu ritmo diário com o Caminho ${scores.lifePath} e confie no tempo divino.`
      : isFr
      ? `Accordez votre rythme quotidien à votre Chemin de Vie ${scores.lifePath} et faites confiance au timing cosmique.`
      : isZh
      ? `让日常步调与您的生命灵数（${scores.lifePath}）同频，并信任宇宙完美的时间表。`
      : `Sincroniza tus hábitos diarios con tu Sendero de Vida (${scores.lifePath}) y confía en el ritmo perfecto de tu camino.`,
    scores,
    isFallback: true
  };
}

function getOfflineTreeOfLife(birthDate: string, focusArea: string, language: string) {
  const area = focusArea || "Espiritualidad";
  const cleanDate = (birthDate || "2000-01-01").replace(/[^0-9]/g, "");
  const sumDigits = cleanDate.split("").reduce((s, c) => s + Number(c), 0);
  const activeSefirah = SEFIROT_LIST[sumDigits % SEFIROT_LIST.length];
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";

  return {
    alignmentExplanation: isEn
      ? `Your birth date aligns with ${activeSefirah.name} (${activeSefirah.archetype}), governing ${activeSefirah.value}. For "${area}", it opens a calm portal of clarity.`
      : isPt
      ? `Sua data alinha-se com ${activeSefirah.name} (${activeSefirah.archetype}), guiando "${area}" com serenidade.`
      : isFr
      ? `Votre date de naissance s'aligne sur ${activeSefirah.name} (${activeSefirah.archetype}). Pour « ${area} », cela ouvre un portail serein de clarté.`
      : isZh
      ? `您的出生日期与生命之树质点 ${activeSefirah.name} 共振，为「${area}」开启一扇平静而清明的能量之门。`
      : `Tu fecha de nacimiento se alinea con la Sefirá ${activeSefirah.name} (${activeSefirah.archetype}), que rige ${activeSefirah.value}. En tu enfoque "${area}", abre un portal de claridad y equilibrio.`,
    sefirotMap: [
      {
        sefirah: activeSefirah.name,
        strength: isEn ? `Anchors inner light and clarity within ${area}.` : isFr ? `Ancre votre lumière intérieure et votre clarté dans ${area}.` : isZh ? `在「${area}」领域锚定内在光明与觉察。` : `Ancla tu luz interior y lucidez en ${area}.`,
        shadow: isEn ? "Avoid rigidity or over-control; stay centered." : isFr ? "Évitez la rigidité mentale et restez centré." : isZh ? "避免思维僵化或过度控制，安住中柱平衡。" : "Evita la rigidez mental y busca el equilibrio del pilar central."
      },
      {
        sefirah: "Tiferet",
        strength: isEn ? "Harmonizes heart and mind." : isFr ? "Harmonise le cœur et l'esprit." : isZh ? "调和内心感受与理性思绪。" : "Armoniza corazón, mente y propósito.",
        shadow: isEn ? "Do not carry external tension as your own." : isFr ? "Ne portez pas les tensions extérieures comme les vôtres." : isZh ? "不要将外界的焦虑内化为自己的负担。" : "No absorbas tensiones ajenas perdiendo tu centro."
      },
      {
        sefirah: "Yesod",
        strength: isEn ? "Connects intuition with daily action." : isFr ? "Relie l'intuition à l'action quotidienne." : isZh ? "将深层直觉化为踏实的日常行动。" : "Conecta tu intuición profunda con acciones concretas.",
        shadow: isEn ? "Ground intentions into steady habits." : isFr ? "Ancrez vos intentions dans des habitudes simples." : isZh ? "将灵性愿景落实到稳定习惯中。" : "Aterriza tus visiones en pasos sencillos y reales."
      }
    ],
    kabbalisticMeditation: {
      title: isEn ? `Alignment of ${activeSefirah.name}` : isFr ? `Alignement de ${activeSefirah.name}` : isZh ? `${activeSefirah.name} 冥想校准` : `Alineación de ${activeSefirah.name}`,
      practice: isEn
        ? `1. Sit in silence and picture a pillar of soft white light above your crown.\n2. Feel it illuminate ${activeSefirah.name} in your heart center.\n3. Breathe slowly, anchoring peace into "${area}".`
        : isFr
        ? `1. Asseyez-vous en silence et visualisez une colonne de douce lumière blanche au-dessus de votre couronne.\n2. Ressentez-la illuminer ${activeSefirah.name} au centre de votre cœur.\n3. Respirez lentement en ancrant la paix dans « ${area} ».`
        : isZh
        ? `1. 静坐片刻，观想一束柔和白光自顶轮上方倾泻而下。\n2. 感受这股光点亮心轮深处的 ${activeSefirah.name}。\n3. 缓缓呼吸，将宁静与清明注入「${area}」。`
        : `1. Siéntate en silencio y visualiza una columna de luz serena sobre tu coronilla.\n2. Siente cómo ilumina la esfera de ${activeSefirah.name} en tu interior.\n3. Respira lento anclando armonía en "${area}".`
    },
    blessing: isEn
      ? "May the quiet light of Ein Sof guide every breath with peace."
      : isPt
      ? "Que a luz serena do Ein Sof ilumine o seu caminho."
      : isFr
      ? "Que la lumière sereine de l'Ein Sof guide chacune de vos respirations dans la paix."
      : isZh
      ? "愿无限之光（Ein Sof）照亮您的每一步，令您心境常驻宁静。"
      : "Que la luz serena del Ein Sof ilumine cada uno de tus pasos y colme de paz tu templo interior.",
    activeSefirah,
    isFallback: true
  };
}

function getOfflineArticleExpansion(title: string, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";
  if (isEn) {
    return {
      title,
      intro: `Exploring "${title}" invites us to pause the rush of daily life and rediscover clear, quiet awareness.`,
      sections: [
        { heading: "The Root of Presence", content: "Mindfulness is not about forcing an empty mind; it is about cultivating kind, steady awareness of each breath and sensation." },
        { heading: "Living Stillness Daily", content: "You can practice anywhere—while drinking tea, walking, or listening—by returning gently to the present moment." }
      ],
      practice: "Take 3 slow conscious breaths before every transition today.",
      quote: '"Quiet the mind and the soul will speak." — Zen Proverb',
      isFallback: true
    };
  }
  if (isFr) {
    return {
      title,
      intro: `Explorer « ${title} » nous invite à suspendre la hâte du quotidien pour retrouver une conscience claire et apaisée.`,
      sections: [
        { heading: "La Racine de la Présence", content: "La pleine conscience ne consiste pas à forcer le vide mental, mais à accueillir chaque souffle et chaque sensation avec bienveillance." },
        { heading: "La Quiétude au Quotidien", content: "Vous pouvez pratiquer partout — en buvant un thé, en marchant ou en écoutant — en revenant doucement à l'instant présent." }
      ],
      practice: "Prenez 3 respirations lentes et conscientes avant chaque transition de votre journée.",
      quote: '« Apaisez l’esprit, et l’âme parlera. » — Proverbe Zen',
      isFallback: true
    };
  }
  if (isZh) {
    return {
      title,
      intro: `探索「${title}」邀请我们暂停日常匆忙，重新找回清明而宁静的觉察。`,
      sections: [
        { heading: "临在的根源", content: "正念并非强迫大脑一片空白，而是以温柔稳定的觉知，陪伴每一次呼吸与当下的感受。" },
        { heading: "日常中的静谧", content: "无论饮茶、行走还是聆听，只要轻轻回到当下这一刻，处处皆是修行的道场。" }
      ],
      practice: "今天在每次切换工作或活动前，先做 3 次缓慢而有觉知的呼吸。",
      quote: "「心若止水，灵魂自会低语。」——禅宗格言",
      isFallback: true
    };
  }
  if (isPt) {
    return {
      title,
      intro: `Explorar "${title}" convida-nos a pausar a pressa diária e redescobrir a presença serena.`,
      sections: [
        { heading: "A Raiz da Prática", content: "A atenção plena não exige esvaziar a mente, mas acolher cada respiração com calma e clareza." },
        { heading: "Quietude no Dia a Dia", content: "Pratique nas pequenas pausas cotidianas, sentindo o ritmo suave do presente." }
      ],
      practice: "Faça 3 respirações conscientes antes de cada nova tarefa hoje.",
      quote: '"Acalme a mente e a alma falará." — Provérbio Zen',
      isFallback: true
    };
  }
  return {
    title,
    intro: `Explorar "${title}" nos invita a detener la inercia del día y recordar que la paz interior nace en la presencia consciente.`,
    sections: [
      { heading: "La Raíz de la Presencia", content: "Practicar atención plena no consiste en forzar el silencio mental, sino en observar cada pensamiento como una nube pasajera bajo un cielo amplio y sereno." },
      { heading: "Sincronía en lo Cotidiano", content: "No necesitas un retiro lejano: cada gesto ordinario —respirar, beber agua tibia o caminar— puede transformarse en meditación viva." }
    ],
    practice: "Realiza 3 respiraciones lentas y conscientes en cada transición de tu día.",
    quote: '"Cuando calmas las olas de tu mente, el lago de tu alma refleja la verdad." — Proverbio Zen',
    isFallback: true
  };
}

function getOfflineAstrology(language: string) {
  const today = new Date();
  const seed = (today.getDate() * 3 + (today.getMonth() + 1) * 7) % 2;
  const isEn = language === "en";
  const isPt = language === "pt";
  const isFr = language === "fr";
  const isZh = language === "zh";

  if (isEn) {
    return {
      date: today.toISOString().split("T")[0],
      transitTitle: seed === 0 ? "Moon Trine Neptune" : "Mercury Trine Saturn",
      generalClimate: seed === 0
        ? "Today carries a gentle intuitive current ideal for meditation, dream reflection, and quiet spiritual clarity."
        : "A steady day of calm mental clarity, structured reflection, and grounded mindfulness.",
      transits: [
        { aspect: "Moon Trine Neptune", influence: "Deepens calm intuition and peaceful dreams.", score: 5 },
        { aspect: "Sun Sextile Jupiter", influence: "Encourages gratitude and gentle inner expansion.", score: 4 }
      ],
      advice: "Move slowly today and listen to quiet intuition rather than rushing.",
      recommendedPractice: "Spend 5 minutes breathing deeply in stillness.",
      isFallback: true
    };
  }
  if (isFr) {
    return {
      date: today.toISOString().split("T")[0],
      transitTitle: seed === 0 ? "Lune Trigone Neptune" : "Mercure Trigone Saturne",
      generalClimate: "Le climat céleste d'aujourd'hui favorise l'intuition sereine, le repos émotionnel et la clarté intérieure.",
      transits: [
        { aspect: "Lune Trigone Neptune", influence: "Approfondit l'intuition et l'apaisement des rêves.", score: 5 },
        { aspect: "Soleil Sextile Jupiter", influence: "Favorise la gratitude et l'ouverture bienveillante.", score: 4 }
      ],
      advice: "Avancez sans hâte aujourd'hui et écoutez votre intuition calme.",
      recommendedPractice: "Accordez-vous 5 minutes de respiration profonde dans le silence.",
      isFallback: true
    };
  }
  if (isZh) {
    return {
      date: today.toISOString().split("T")[0],
      transitTitle: seed === 0 ? "月亮拱海王星" : "水星拱土星",
      generalClimate: "今日天象呈现温和的直觉能量，十分适合静心冥想、记录梦境与沉淀思绪。",
      transits: [
        { aspect: "月亮拱海王星", influence: "加深直觉共鸣，带来平静的灵感与安稳睡眠。", score: 5 },
        { aspect: "太阳六合木星", influence: "唤醒感恩之心与温和的内在扩展。", score: 4 }
      ],
      advice: "今日放慢脚步，倾听安静的直觉，不必急于求成。",
      recommendedPractice: "花 5 分钟在静谧中练习深长呼吸。",
      isFallback: true
    };
  }
  if (isPt) {
    return {
      date: today.toISOString().split("T")[0],
      transitTitle: "Lua em Trígono com Netuno",
      generalClimate: "Hoje o céu favorece a intuição serena, o descanso mental e a contemplação.",
      transits: [
        { aspect: "Lua Trígono Netuno", influence: "Aprofunda a intuição e a calma emocional.", score: 5 },
        { aspect: "Sol Sextil Júpiter", influence: "Desperta gratidão e serenidade.", score: 4 }
      ],
      advice: "Evite pressa hoje e confie na sua percepção tranquila.",
      recommendedPractice: "Dedique 5 minutos à respiração consciente.",
      isFallback: true
    };
  }
  return {
    date: today.toISOString().split("T")[0],
    transitTitle: seed === 0 ? "Luna en Trígono con Neptuno" : "Mercurio en Trígono con Saturno",
    generalClimate: seed === 0
      ? "Los tránsitos de hoy invitan a la intuición serena, el descanso emocional y la escucha interior profunda."
      : "Un clima celeste de claridad mental, orden interior y contemplación pausada ideal para el estudio espiritual.",
    transits: [
      { aspect: "Luna Trígono Neptuno", influence: "Profundiza la empatía, los sueños lúcidos y la paz intuitiva.", score: 5 },
      { aspect: "Sol Sextil Júpiter", influence: "Expande la gratitud y aporta calma luminosa.", score: 4 }
    ],
    advice: "Evita forzar respuestas; la claridad llega cuando aquietas la mente.",
    recommendedPractice: "Dedica 5 minutos a respirar profundo con música zen.",
    isFallback: true
  };
}

function getZodiacSign(dateStr: string): string {
  const parts = (dateStr || "").split("-");
  if (parts.length < 3) return "aries";
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(month) || isNaN(day)) return "aries";
  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return "aries";
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return "taurus";
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return "gemini";
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return "cancer";
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return "leo";
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return "virgo";
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return "libra";
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return "scorpio";
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return "sagittarius";
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return "capricorn";
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return "aquarius";
  return "pisces";
}

function getOfflineZodiac(birthDate: string, language: string) {
  const sign = getZodiacSign(birthDate);
  const isEn = language === "en";
  const isFr = language === "fr";
  const isZh = language === "zh";
  const labels: Record<string, { es: string; en: string; fr: string; zh: string; elEs: string; elEn: string; elFr: string; elZh: string; plEs: string; plEn: string; plFr: string; plZh: string }> = {
    aries: { es: "Aries ♈", en: "Aries ♈", fr: "Bélier ♈", zh: "白羊座 ♈", elEs: "Fuego", elEn: "Fire", elFr: "Feu", elZh: "火象", plEs: "Marte", plEn: "Mars", plFr: "Mars", plZh: "火星" },
    taurus: { es: "Tauro ♉", en: "Taurus ♉", fr: "Taureau ♉", zh: "金牛座 ♉", elEs: "Tierra", elEn: "Earth", elFr: "Terre", elZh: "土象", plEs: "Venus", plEn: "Venus", plFr: "Vénus", plZh: "金星" },
    gemini: { es: "Géminis ♊", en: "Gemini ♊", fr: "Gémeaux ♊", zh: "双子座 ♊", elEs: "Aire", elEn: "Air", elFr: "Air", elZh: "风象", plEs: "Mercurio", plEn: "Mercury", plFr: "Mercure", plZh: "水星" },
    cancer: { es: "Cáncer ♋", en: "Cancer ♋", fr: "Cancer ♋", zh: "巨蟹座 ♋", elEs: "Agua", elEn: "Water", elFr: "Eau", elZh: "水象", plEs: "Luna", plEn: "Moon", plFr: "Lune", plZh: "月亮" },
    leo: { es: "Leo ♌", en: "Leo ♌", fr: "Lion ♌", zh: "狮子座 ♌", elEs: "Fuego", elEn: "Fire", elFr: "Feu", elZh: "火象", plEs: "Sol", plEn: "Sun", plFr: "Soleil", plZh: "太阳" },
    virgo: { es: "Virgo ♍", en: "Virgo ♍", fr: "Vierge ♍", zh: "处女座 ♍", elEs: "Tierra", elEn: "Earth", elFr: "Terre", elZh: "土象", plEs: "Mercurio", plEn: "Mercury", plFr: "Mercure", plZh: "水星" },
    libra: { es: "Libra ♎", en: "Libra ♎", fr: "Balance ♎", zh: "天秤座 ♎", elEs: "Aire", elEn: "Air", elFr: "Air", elZh: "风象", plEs: "Venus", plEn: "Venus", plFr: "Vénus", plZh: "金星" },
    scorpio: { es: "Escorpio ♏", en: "Scorpio ♏", fr: "Scorpion ♏", zh: "天蝎座 ♏", elEs: "Agua", elEn: "Water", elFr: "Eau", elZh: "水象", plEs: "Plutón", plEn: "Pluto", plFr: "Pluton", plZh: "冥王星" },
    sagittarius: { es: "Sagitario ♐", en: "Sagittarius ♐", fr: "Sagittaire ♐", zh: "射手座 ♐", elEs: "Fuego", elEn: "Fire", elFr: "Feu", elZh: "火象", plEs: "Júpiter", plEn: "Jupiter", plFr: "Jupiter", plZh: "木星" },
    capricorn: { es: "Capricornio ♑", en: "Capricorn ♑", fr: "Capricorne ♑", zh: "摩羯座 ♑", elEs: "Tierra", elEn: "Earth", elFr: "Terre", elZh: "土象", plEs: "Saturno", plEn: "Saturn", plFr: "Saturne", plZh: "土星" },
    aquarius: { es: "Acuario ♒", en: "Aquarius ♒", fr: "Verseau ♒", zh: "水瓶座 ♒", elEs: "Aire", elEn: "Air", elFr: "Air", elZh: "风象", plEs: "Urano", plEn: "Uranus", plFr: "Uranus", plZh: "天王星" },
    pisces: { es: "Piscis ♓", en: "Pisces ♓", fr: "Poissons ♓", zh: "双鱼座 ♓", elEs: "Agua", elEn: "Water", elFr: "Eau", elZh: "水象", plEs: "Neptuno", plEn: "Neptune", plFr: "Neptune", plZh: "海王星" },
  };
  const info = labels[sign] || labels.aries;
  return {
    sign,
    signName: isEn ? info.en : isFr ? info.fr : isZh ? info.zh : info.es,
    element: isEn ? info.elEn : isFr ? info.elFr : isZh ? info.elZh : info.elEs,
    rulingPlanet: isEn ? info.plEn : isFr ? info.plFr : isZh ? info.plZh : info.plEs,
    personality: isEn
      ? `Your solar archetype ${info.en} carries the timeless rhythm of ${info.elEn}, inviting you to balance strength with mindful stillness.`
      : isFr
      ? `Votre archétype solaire ${info.fr} porte le rythme intemporel de l'élément ${info.elFr}, vous invitant à équilibrer force et sérénité.`
      : isZh
      ? `您的太阳原型${info.zh}蕴含${info.elZh}的永恒韵律，邀请您在生命活力与静谧正念之间取得平衡。`
      : `Tu arquetipo solar ${info.es} porta la vibración de ${info.elEs}, guiándote a equilibrar tu fuerza vital con la quietud consciente.`,
    strengths: isEn ? ["Inner intuition", "Resilient spirit", "Mindful clarity"]
      : isFr ? ["Intuition profonde", "Esprit résilient", "Clarté consciente"]
      : isZh ? ["内在直觉力", "坚韧的灵性", "清明觉知"]
      : ["Intuición serena", "Resiliencia espiritual", "Claridad interior"],
    challenges: isEn ? ["Mental haste", "Over-attachment to outcomes"]
      : isFr ? ["Précipitation mentale", "Attachement aux résultats"]
      : isZh ? ["思绪急躁", "过度执着于结果"]
      : ["Prisa mental", "Apego al resultado inmediato"],
    advice: isEn ? "Return to your breath whenever the mind wanders."
      : isFr ? "Revenez à votre respiration dès que l'esprit s'égare."
      : isZh ? "每当思绪飘散时，请温柔地回到呼吸之中。"
      : "Vuelve a tu respiración consciente cada vez que la mente se disperse.",
    isFallback: true
  };
}

function getOfflineAngels(question: string, language: string) {
  const angel = ANGELS_LIST[Math.floor(Math.random() * ANGELS_LIST.length)];
  const isEn = language === "en";
  const isFr = language === "fr";
  const isZh = language === "zh";
  return {
    angelName: angel.name,
    angelTitle: angel.title,
    coreMessage: isEn
      ? `${angel.name} surrounds you with peaceful ${angel.virtue} regarding "${question || "your path"}". Breathe gently and trust that you are guided.`
      : isFr
      ? `${angel.name} vous entoure de lumière et de paix pour éclairer « ${question || "votre chemin"} ». Respirez doucement et ayez confiance.`
      : isZh
      ? `${angel.name} 正以宁静之光环绕着您，照亮关于「${question || "您的人生之路"}」的困惑。请轻柔呼吸，信任内在的指引。`
      : `${angel.name} envuelve tu momento presente con la luz de ${angel.virtue} ante tu consulta "${question || "tu camino"}". Respira con calma y confía en tu guía interior.`,
    crystal: angel.crystal,
    affirmation: isEn
      ? `I rest in calm light and open my heart to ${angel.virtue}.`
      : isFr
      ? "Je repose dans une lumière sereine et j'ouvre mon cœur à la paix."
      : isZh
      ? "我安息在宁静的光明中，向爱的慈悲敞开心扉。"
      : `Descanso en la luz serena y abro mi corazón a la vibración de ${angel.virtue}.`,
    practicalAction: isEn
      ? "Close your eyes for two minutes and breathe smoothly into your heart center."
      : isFr
      ? "Fermez les yeux deux minutes et respirez doucement au centre de votre cœur."
      : isZh
      ? "闭上双眼两分钟，将柔和的呼吸带入心轮中心。"
      : "Cierra los ojos durante dos minutos y respira suavemente llevando paz a tu pecho.",
    isFallback: true
  };
}

function getOfflineAkashic(language: string) {
  const isEn = language === "en";
  const isFr = language === "fr";
  const isZh = language === "zh";
  return {
    vibration: isEn ? "528Hz - Soul Transformation Frequency" : isFr ? "528Hz - Fréquence de Transformation de l'Âme" : isZh ? "528Hz - 灵魂转化共振频率" : "528Hz - Frecuencia de la Transformación del Ser",
    akashicKey: isEn ? "Gateway of Divine Remembrance" : isFr ? "Portail du Souvenir Divin" : isZh ? "神圣记忆之门" : "Portal del Recuerdo Divino",
    soulOrigin: isEn ? "Andromedan Empath Soul Group" : isFr ? "Famille d'Âmes Empathiques d'Andromède" : isZh ? "仙女座共情灵魂家族" : "Grupo de Almas Empáticas de Andrómeda",
    pastLifeLesson: isEn ? "Balancing personal autonomy with compassionate connection." : isFr ? "Équilibrer l'autonomie intérieure et les liens bienveillants." : isZh ? "在个人独立与慈悲连接之间找到和谐平衡。" : "Equilibrar la autonomía interior con relaciones amorosas sin miedo.",
    presentBlockage: isEn ? "Hesitation to express your authentic spiritual calm." : isFr ? "Hésitation à exprimer votre véritable paix intérieure." : isZh ? "在表达真实的灵性平静时仍有少许顾虑。" : "Dudosa contención al expresar tu verdadera paz espiritual.",
    futurePotential: isEn ? "Expanding serene spaces of clarity and healing presence." : isFr ? "Élargir des espaces de clarté et de présence apaisante." : isZh ? "拓展充满清明与疗愈临在的宁静空间。" : "Expandir espacios de alta serenidad y presencia sanadora.",
    advice: isEn ? "Breathe into your heart center and speak your truth gently." : isFr ? "Respirez au centre de votre cœur et exprimez votre vérité avec douceur." : isZh ? "深入心轮呼吸，以温和而真实的方式表达自我。" : "Respira en tu centro cardíaco y camina con verdad y compasión.",
    mantra: isEn ? "I AM the light that illuminates all stillness within." : isFr ? "JE SUIS la lumière sereine qui éclaire mon temple intérieur." : isZh ? "我是照亮内心一切宁静的光明。" : "YO SOY la luz serena que ilumina mi templo interior.",
    isFallback: true
  };
}

function getOfflineDream(language: string) {
  const isEn = language === "en";
  const isFr = language === "fr";
  const isZh = language === "zh";
  return {
    symbols: isEn
      ? [{ name: "Deep Water", meaning: "Depth of your subconscious and emotional flow." }, { name: "Soft Light", meaning: "Inner clarity awakening during rest." }]
      : isFr
      ? [{ name: "Eau Profonde", meaning: "Profondeur de votre subconscient et flux émotionnel." }, { name: "Lumière Douce", meaning: "Clarté intérieure qui s'éveille durant le repos." }]
      : isZh
      ? [{ name: "深邃之水", meaning: "潜意识的深度与情感的流动。" }, { name: "柔和微光", meaning: "在休息与梦境中苏醒的内在清明。" }]
      : [{ name: "Agua Profunda", meaning: "Inmensidad de tu inconsciente y corrientes emocionales." }, { name: "Luz Serena", meaning: "Claridad interior despertando durante el descanso." }],
    psychologicalMeaning: isEn ? "Your psyche is gently integrating recent emotions into calm insight."
      : isFr ? "Votre psyché intègre avec douceur vos émotions récentes en une compréhension apaisée."
      : isZh ? "您的心灵正在将近期的情绪温柔地整合为平静的洞察。"
      : "Tu psique está integrando emociones recientes en calma y comprensión.",
    mysticalMeaning: isEn ? "You are crossing a peaceful threshold of inner renewal."
      : isFr ? "Vous franchissez un seuil paisible de renouveau intérieur."
      : isZh ? "您正跨越一扇充满和平与内在更新的灵性门槛。"
      : "Estás atravesando un umbral sutil de renovación espiritual.",
    message: isEn ? "Flow with change instead of resisting it."
      : isFr ? "Accompagnez le changement avec fluidité plutôt que de lui résister."
      : isZh ? "顺应变化而流淌，不必抗拒。"
      : "Fluye con los cambios en lugar de resistirlos.",
    advice: isEn ? "Sit quietly for three minutes after waking to anchor the calm insight."
      : isFr ? "Asseyez-vous en silence trois minutes au réveil pour ancrer ce message."
      : isZh ? "醒来后静坐三分钟，将这份平静的启示安顿在心中。"
      : "Dedica tres minutos en silencio al despertar para integrar el mensaje.",
    isFallback: true
  };
}

function getOfflineAstral(language: string) {
  const isEn = language === "en";
  const isFr = language === "fr";
  const isZh = language === "zh";
  return {
    frequency: isEn ? "963Hz - Divine Gateway Resonance" : isFr ? "963Hz - Résonance du Portail Divin" : isZh ? "963Hz - 神圣门户共振频率" : "963Hz - Resonancia del Portal Divino",
    vibrationalAnchor: isEn ? "A soft indigo crystal glowing gently at your third eye." : isFr ? "Un cristal indigo brillant doucement au niveau de votre troisième œil." : isZh ? "一颗柔和发光的靛蓝色水晶轻柔安放在您的眉心轮。" : "Un cristal índigo luminoso en el centro de tu entrecejo.",
    astralSafetyMantra: isEn ? "I am light, I am safe, I return with peace." : isFr ? "Je suis lumière, je suis en sécurité, je reviens en paix." : isZh ? "我是光，我是安全的，我带着平静归来。" : "Yo soy luz, estoy a salvo, regreso en paz y lucidez.",
    guidedJourney: isEn
      ? "Feel your body grow heavy and deeply relaxed. With each exhale, imagine your awareness floating lightly like mist into a quiet sanctuary of wisdom."
      : isFr
      ? "Sentez votre corps devenir agréablement lourd et détendu. À chaque expiration, imaginez votre conscience flotter doucement vers un sanctuaire de sagesse."
      : isZh
      ? "感受身体变得温暖沉稳且深层放松。随着每一次呼气，观想您的觉知如轻雾般飘升至一座宁静的智慧圣殿。"
      : "Siente tu cuerpo cálido y profundamente relajado. Con cada exhalación, imagina tu conciencia elevándose suave como una bruma plateada hacia un templo de quietud.",
    planarDestination: isEn ? "Higher Astral Plane - Sanctuary of Light" : isFr ? "Plan Astral Supérieur - Sanctuaire de Lumière" : isZh ? "高维星光层面 - 光明圣殿" : "Plano Astral Superior - Santuario de Luz",
    guardiansMessage: isEn ? "Travel with calm curiosity and boundless love." : isFr ? "Voyagez avec une curiosité paisible et un cœur serein." : isZh ? "带着平静的觉知与无限的爱展开探索。" : "Viaja con el corazón sereno, amor y pura paz interior.",
    isFallback: true
  };
}

export function handleOfflineApiRequest(pathname: string, body: any): any | null {
  const lang = body?.language || "es";
  switch (pathname) {
    case "/api/zen-advice":
      return getOfflineZenAdvice(body?.mood || "neutral", lang);
    case "/api/tarot":
      return getOfflineTarot(body?.question || "Guía general", body?.spreadType || "3-card", lang);
    case "/api/runes":
      return getOfflineRunes(body?.question || "Guía rúnica", body?.spreadType || "3-runes", lang);
    case "/api/numerology":
      return getOfflineNumerology(body?.fullName || "Buscador", body?.birthDate || "2000-01-01", lang);
    case "/api/tree-of-life":
      return getOfflineTreeOfLife(body?.birthDate || "2000-01-01", body?.focusArea || "Espiritualidad", lang);
    case "/api/affirmations":
      return {
        theme: lang === "en" ? "Anchoring in the Present" : lang === "fr" ? "Ancrage dans le Présent" : lang === "zh" ? "安住当下" : "Anclaje en el Presente",
        affirmations: lang === "en"
          ? ["I inhale peace and release worry.", "I am safe and calm in this moment.", "My mind settles with every breath."]
          : lang === "fr"
          ? ["J'inspire la paix et je relâche toute inquiétude.", "Je suis en sécurité et calme en cet instant.", "Mon esprit s'apaise à chaque respiration."]
          : lang === "zh"
          ? ["我吸入平静，释放所有忧虑。", "此时此刻，我是安全且安稳的。", "每一次呼吸，我的心都更加清澈宁静。"]
          : ["Inhalo paz y suelto toda prisa.", "Estoy a salvo y en calma en este instante.", "Mi mente se aquieta con cada respiración."],
        notificationText: lang === "en" ? "Pause and breathe gently." : lang === "fr" ? "Faites une pause et respirez doucement." : lang === "zh" ? "请停下片刻，温柔地深呼吸。" : "Haz una pausa y respira suavemente.",
        isFallback: true
      };
    case "/api/articles/expand":
      return getOfflineArticleExpansion(body?.title || "Mindfulness", lang);
    case "/api/astrology":
      return getOfflineAstrology(lang);
    case "/api/zodiac-profile":
      return getOfflineZodiac(body?.birthDate || "2000-01-01", lang);
    case "/api/angels":
      return getOfflineAngels(body?.question || "", lang);
    case "/api/akashic-records":
      return getOfflineAkashic(lang);
    case "/api/dream-interpretation":
      return getOfflineDream(lang);
    case "/api/astral-travel":
      return getOfflineAstral(lang);
    case "/api/visits":
    case "/api/visits/increment":
      return { count: 0, online: 0, offline: true };
    case "/api/monetization-config":
      return {
        mpAlias: "",
        mpLink: "https://mpago.la/1LHyBwV",
        paypalLink: "https://paypal.me/margsaft?locale.x=es_XC&country.x=AR",
        digitalKitTitle: "",
        digitalKitDescription: "",
        digitalKitPrice: "",
        digitalKitUrl: "",
      };
    case "/api/observability/report":
      return { success: true, offline: true };
    default:
      return null;
  }
}
