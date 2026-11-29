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

  const interpretations = drawnCards.map((card, idx) => {
    let posName = "";
    if (type === "1-card") {
      posName = isEn ? "Core Guidance" : isPt ? "Orientação Central" : "Guía Central";
    } else if (type === "3-card") {
      const positions = isEn ? ["Past", "Present", "Future"] : isPt ? ["Passado", "Presente", "Futuro"] : ["Pasado", "Presente", "Futuro"];
      posName = positions[idx] || "Aspect";
    } else {
      const positions = isEn
        ? ["Context", "Current Challenge", "Subconscious Anchor", "Practical Tool", "Spiritual Outcome"]
        : isPt
        ? ["Contexto", "Desafio Atual", "Âncora Subconsciente", "Ferramenta Prática", "Resultado Espiritual"]
        : ["Contexto Socio-emocional", "Desafío Actual", "Anclaje Subconsciente", "Herramienta Práctica", "Resultado Espiritual"];
      posName = positions[idx] || "Aspect";
    }

    const meaning = isEn
      ? `The card ${card.name} (${card.isReversed ? "reversed" : "upright"}) reflects your question "${question}". ${card.isReversed ? "Look inward to gently dissolve subtle resistance." : "The path ahead is receptive to clear, calm action."}`
      : isPt
      ? `A carta ${card.name} (${card.isReversed ? "invertida" : "direta"}) espelha sua consulta "${question}". ${card.isReversed ? "Olhe para dentro para dissolver bloqueios sutis." : "O caminho responde bem a ações claras e serenas."}`
      : `La carta ${card.name} en posición ${card.isReversed ? "invertida" : "derecha"} actúa como espejo para tu consulta "${question}". ${card.isReversed ? "El aprendizaje es interno: observa con calma dónde retienes tu energía." : "La energía fluye hacia afuera: avanza con serenidad y confianza."}`;

    return { cardName: card.name, positionName: posName, isReversed: card.isReversed, meaning };
  });

  return {
    summary: isEn
      ? "Your offline Tarot draw reveals an intimate mirror of your present process, inviting clarity, patience, and self-compassion."
      : isPt
      ? "Sua tiragem offline de Tarot revela um espelho íntimo do seu momento, convidando à clareza e serenidade."
      : "Tu tirada de Tarot (modo offline) refleja con claridad tu momento presente, invitándote a contemplar cada desafío como un paso consciente de evolución.",
    interpretations,
    advice: isEn
      ? "Trust your inner rhythm and align your next step with calm truth."
      : isPt
      ? "Confie no seu ritmo interior e alinhe o próximo passo com a verdade serena."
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

  const interpretations = drawn.map((rune, idx) => {
    const pos = type === "1-rune"
      ? (isEn ? "Active Guidance" : isPt ? "Guia Ativo" : "Guía Activa")
      : ((isEn ? ["Root", "Challenge", "Potential"] : isPt ? ["Raiz", "Desafio", "Potencial"] : ["Origen / Raíz", "Desafío Actual", "Potencial Futuro"])[idx] || "Aspect");
    const meaning = isEn
      ? `The rune ${rune.name} (${rune.symbol}) ${rune.isReversed ? "reversed" : "upright"} highlights ${rune.meaning.toLowerCase()} for "${question}".`
      : isPt
      ? `A runa ${rune.name} (${rune.symbol}) ${rune.isReversed ? "invertida" : "direta"} destaca ${rune.meaning.toLowerCase()} para "${question}".`
      : `La runa ${rune.name} (${rune.symbol}) en posición ${rune.isReversed ? "invertida" : "derecha"} señala ${rune.meaning.toLowerCase()} en relación con "${question}".`;
    return { runeName: rune.name, symbol: rune.symbol, position: pos, isReversed: rune.isReversed, meaning };
  });

  return {
    summary: isEn
      ? "The ancestral wisdom of the runes invites patience, rooted strength, and harmony with natural cycles."
      : isPt
      ? "A sabedoria ancestral das runas convida à paciência e à força enraizada."
      : "La sabiduría ancestral de las runas nórdicas te invita a sostener tu centro con paciencia, fortaleza y sincronía con los ritmos naturales.",
    interpretations,
    advice: isEn
      ? "\"The roots of Yggdrasil run deeper than any storm.\" Stay centered."
      : isPt
      ? "\"As raízes de Yggdrasil são mais profundas que qualquer tempestade.\" Mantenha-se centrado."
      : "\"No temas a la tormenta, pues las raíces de Yggdrasil se hunden más profundo que cualquier vendaval.\" Mantén tu calma interior.",
    drawn,
    isFallback: true
  };
}

function getOfflineNumerology(fullName: string, birthDate: string, language: string) {
  const scores = calculateNumerology(fullName || "Buscador", birthDate || "2000-01-01");
  const isEn = language === "en";
  const isPt = language === "pt";

  return {
    introduction: isEn
      ? `Welcome, ${fullName}. Your name and birth date (${birthDate}) weave a unique vibrational signature.`
      : isPt
      ? `Bem-vindo, ${fullName}. Seu nome e data de nascimento (${birthDate}) tecem uma vibração única.`
      : `Te damos la bienvenida, ${fullName}. La vibración de tu nombre y tu fecha sagrada (${birthDate}) conforman una arquitectura energética única.`,
    lifePathInterpretation: isEn
      ? `Life Path ${scores.lifePath} is your core spiritual coordinate, guiding growth, authenticity, and mastery.`
      : isPt
      ? `Caminho de Vida ${scores.lifePath} é sua coordenada espiritual central de evolução.`
      : `Tu Sendero de Vida ${scores.lifePath} es tu coordenada espiritual principal, marcando tu misión de aprendizaje y autenticidad.`,
    expressionInterpretation: isEn
      ? `Expression Number ${scores.expression} reflects your innate talents and constructive presence in the world.`
      : isPt
      ? `Número de Expressão ${scores.expression} reflete seus talentos inatos e legado.`
      : `Tu Número de Expresión ${scores.expression} describe tus dones innatos y la forma en que proyectas tu luz al mundo.`,
    soulUrgeInterpretation: isEn
      ? `Soul Urge ${scores.soulUrge} reveals the quiet longing of your heart and what truly nourishes your spirit.`
      : isPt
      ? `Desejo da Alma ${scores.soulUrge} revela o anseio silencioso do seu coração.`
      : `Tu Deseo del Alma ${scores.soulUrge} revela aquello que tu corazón anhela en silencio para sentirse en plenitud.`,
    personalityInterpretation: isEn
      ? `Personality Number ${scores.personality} mirrors how others first perceive your outer energy.`
      : isPt
      ? `Número de Personalidade ${scores.personality} mostra como os outros percebem sua energia.`
      : `Tu Número de Personalidad ${scores.personality} actúa como tu carta de presentación vibracional ante el mundo.`,
    cosmicAdvice: isEn
      ? `Align your daily rhythm with Life Path ${scores.lifePath} and trust your timing.`
      : isPt
      ? `Alinhe seu ritmo diário com o Caminho ${scores.lifePath} e confie no tempo divino.`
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

  return {
    alignmentExplanation: isEn
      ? `Your birth date aligns with ${activeSefirah.name} (${activeSefirah.archetype}), governing ${activeSefirah.value}. For "${area}", it opens a calm portal of clarity.`
      : isPt
      ? `Sua data alinha-se com ${activeSefirah.name} (${activeSefirah.archetype}), guiando "${area}" com serenidade.`
      : `Tu fecha de nacimiento se alinea con la Sefirá ${activeSefirah.name} (${activeSefirah.archetype}), que rige ${activeSefirah.value}. En tu enfoque "${area}", abre un portal de claridad y equilibrio.`,
    sefirotMap: [
      {
        sefirah: activeSefirah.name,
        strength: isEn ? `Anchors inner light and clarity within ${area}.` : `Ancla tu luz interior y lucidez en ${area}.`,
        shadow: isEn ? "Avoid rigidity or over-control; stay centered." : "Evita la rigidez mental y busca el equilibrio del pilar central."
      },
      {
        sefirah: "Tiferet",
        strength: isEn ? "Harmonizes heart and mind." : "Armoniza corazón, mente y propósito.",
        shadow: isEn ? "Do not carry external tension as your own." : "No absorbas tensiones ajenas perdiendo tu centro."
      },
      {
        sefirah: "Yesod",
        strength: isEn ? "Connects intuition with daily action." : "Conecta tu intuición profunda con acciones concretas.",
        shadow: isEn ? "Ground intentions into steady habits." : "Aterriza tus visiones en pasos sencillos y reales."
      }
    ],
    kabbalisticMeditation: {
      title: isEn ? `Alignment of ${activeSefirah.name}` : `Alineación de ${activeSefirah.name}`,
      practice: isEn
        ? `1. Sit in silence and picture a pillar of soft white light above your crown.\n2. Feel it illuminate ${activeSefirah.name} in your heart center.\n3. Breathe slowly, anchoring peace into "${area}".`
        : `1. Siéntate en silencio y visualiza una columna de luz serena sobre tu coronilla.\n2. Siente cómo ilumina la esfera de ${activeSefirah.name} en tu interior.\n3. Respira lento anclando armonía en "${area}".`
    },
    blessing: isEn
      ? "May the quiet light of Ein Sof guide every breath with peace."
      : isPt
      ? "Que a luz serena do Ein Sof ilumine o seu caminho."
      : "Que la luz serena del Ein Sof ilumine cada uno de tus pasos y colme de paz tu templo interior.",
    activeSefirah,
    isFallback: true
  };
}

function getOfflineArticleExpansion(title: string, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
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
  const labels: Record<string, { es: string; en: string; elEs: string; elEn: string; plEs: string; plEn: string }> = {
    aries: { es: "Aries ♈", en: "Aries ♈", elEs: "Fuego", elEn: "Fire", plEs: "Marte", plEn: "Mars" },
    taurus: { es: "Tauro ♉", en: "Taurus ♉", elEs: "Tierra", elEn: "Earth", plEs: "Venus", plEn: "Venus" },
    gemini: { es: "Géminis ♊", en: "Gemini ♊", elEs: "Aire", elEn: "Air", plEs: "Mercurio", plEn: "Mercury" },
    cancer: { es: "Cáncer ♋", en: "Cancer ♋", elEs: "Agua", elEn: "Water", plEs: "Luna", plEn: "Moon" },
    leo: { es: "Leo ♌", en: "Leo ♌", elEs: "Fuego", elEn: "Fire", plEs: "Sol", plEn: "Sun" },
    virgo: { es: "Virgo ♍", en: "Virgo ♍", elEs: "Tierra", elEn: "Earth", plEs: "Mercurio", plEn: "Mercury" },
    libra: { es: "Libra ♎", en: "Libra ♎", elEs: "Aire", elEn: "Air", plEs: "Venus", plEn: "Venus" },
    scorpio: { es: "Escorpio ♏", en: "Scorpio ♏", elEs: "Agua", elEn: "Water", plEs: "Plutón", plEn: "Pluto" },
    sagittarius: { es: "Sagitario ♐", en: "Sagittarius ♐", elEs: "Fuego", elEn: "Fire", plEs: "Júpiter", plEn: "Jupiter" },
    capricorn: { es: "Capricornio ♑", en: "Capricorn ♑", elEs: "Tierra", elEn: "Earth", plEs: "Saturno", plEn: "Saturn" },
    aquarius: { es: "Acuario ♒", en: "Aquarius ♒", elEs: "Aire", elEn: "Air", plEs: "Urano", plEn: "Uranus" },
    pisces: { es: "Piscis ♓", en: "Pisces ♓", elEs: "Agua", elEn: "Water", plEs: "Neptuno", plEn: "Neptune" },
  };
  const info = labels[sign] || labels.aries;
  return {
    sign,
    signName: isEn ? info.en : info.es,
    element: isEn ? info.elEn : info.elEs,
    rulingPlanet: isEn ? info.plEn : info.plEs,
    personality: isEn
      ? `Your solar archetype ${info.en} carries the timeless rhythm of ${info.elEn}, inviting you to balance strength with mindful stillness.`
      : `Tu arquetipo solar ${info.es} porta la vibración de ${info.elEs}, guiándote a equilibrar tu fuerza vital con la quietud consciente.`,
    strengths: isEn ? ["Inner intuition", "Resilient spirit", "Mindful clarity"] : ["Intuición serena", "Resiliencia espiritual", "Claridad interior"],
    challenges: isEn ? ["Mental haste", "Over-attachment to outcomes"] : ["Prisa mental", "Apego al resultado inmediato"],
    advice: isEn ? "Return to your breath whenever the mind wanders." : "Vuelve a tu respiración consciente cada vez que la mente se disperse.",
    isFallback: true
  };
}

function getOfflineAngels(question: string, language: string) {
  const angel = ANGELS_LIST[Math.floor(Math.random() * ANGELS_LIST.length)];
  const isEn = language === "en";
  return {
    angelName: angel.name,
    angelTitle: angel.title,
    coreMessage: isEn
      ? `${angel.name} surrounds you with peaceful ${angel.virtue} regarding "${question || "your path"}". Breathe gently and trust that you are guided.`
      : `${angel.name} envuelve tu momento presente con la luz de ${angel.virtue} ante tu consulta "${question || "tu camino"}". Respira con calma y confía en tu guía interior.`,
    crystal: angel.crystal,
    affirmation: isEn
      ? `I rest in calm light and open my heart to ${angel.virtue}.`
      : `Descanso en la luz serena y abro mi corazón a la vibración de ${angel.virtue}.`,
    practicalAction: isEn
      ? "Close your eyes for two minutes and breathe smoothly into your heart center."
      : "Cierra los ojos durante dos minutos y respira suavemente llevando paz a tu pecho.",
    isFallback: true
  };
}

function getOfflineAkashic(language: string) {
  const isEn = language === "en";
  return {
    vibration: isEn ? "528Hz - Soul Transformation Frequency" : "528Hz - Frecuencia de la Transformación del Ser",
    akashicKey: isEn ? "Gateway of Divine Remembrance" : "Portal del Recuerdo Divino",
    soulOrigin: isEn ? "Andromedan Empath Soul Group" : "Grupo de Almas Empáticas de Andrómeda",
    pastLifeLesson: isEn ? "Balancing personal autonomy with compassionate connection." : "Equilibrar la autonomía interior con relaciones amorosas sin miedo.",
    presentBlockage: isEn ? "Hesitation to express your authentic spiritual calm." : "Dudosa contención al expresar tu verdadera paz espiritual.",
    futurePotential: isEn ? "Expanding serene spaces of clarity and healing presence." : "Expandir espacios de alta serenidad y presencia sanadora.",
    advice: isEn ? "Breathe into your heart center and speak your truth gently." : "Respira en tu centro cardíaco y camina con verdad y compasión.",
    mantra: isEn ? "I AM the light that illuminates all stillness within." : "YO SOY la luz serena que ilumina mi templo interior.",
    isFallback: true
  };
}

function getOfflineDream(language: string) {
  const isEn = language === "en";
  return {
    symbols: isEn
      ? [{ name: "Deep Water", meaning: "Depth of your subconscious and emotional flow." }, { name: "Soft Light", meaning: "Inner clarity awakening during rest." }]
      : [{ name: "Agua Profunda", meaning: "Inmensidad de tu inconsciente y corrientes emocionales." }, { name: "Luz Serena", meaning: "Claridad interior despertando durante el descanso." }],
    psychologicalMeaning: isEn ? "Your psyche is gently integrating recent emotions into calm insight." : "Tu psique está integrando emociones recientes en calma y comprensión.",
    mysticalMeaning: isEn ? "You are crossing a peaceful threshold of inner renewal." : "Estás atravesando un umbral sutil de renovación espiritual.",
    message: isEn ? "Flow with change instead of resisting it." : "Fluye con los cambios en lugar de resistirlos.",
    advice: isEn ? "Sit quietly for three minutes after waking to anchor the calm insight." : "Dedica tres minutos en silencio al despertar para integrar el mensaje.",
    isFallback: true
  };
}

function getOfflineAstral(language: string) {
  const isEn = language === "en";
  return {
    frequency: isEn ? "963Hz - Divine Gateway Resonance" : "963Hz - Resonancia del Portal Divino",
    vibrationalAnchor: isEn ? "A soft indigo crystal glowing gently at your third eye." : "Un cristal índigo luminoso en el centro de tu entrecejo.",
    astralSafetyMantra: isEn ? "I am light, I am safe, I return with peace." : "Yo soy luz, estoy a salvo, regreso en paz y lucidez.",
    guidedJourney: isEn
      ? "Feel your body grow heavy and deeply relaxed. With each exhale, imagine your awareness floating lightly like mist into a quiet sanctuary of wisdom."
      : "Siente tu cuerpo cálido y profundamente relajado. Con cada exhalación, imagina tu conciencia elevándose suave como una bruma plateada hacia un templo de quietud.",
    planarDestination: isEn ? "Higher Astral Plane - Sanctuary of Light" : "Plano Astral Superior - Santuario de Luz",
    guardiansMessage: isEn ? "Travel with calm curiosity and boundless love." : "Viaja con el corazón sereno, amor y pura paz interior.",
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
        theme: lang === "en" ? "Anchoring in the Present" : "Anclaje en el Presente",
        affirmations: lang === "en"
          ? ["I inhale peace and release worry.", "I am safe and calm in this moment.", "My mind settles with every breath."]
          : ["Inhalo paz y suelto toda prisa.", "Estoy a salvo y en calma en este instante.", "Mi mente se aquieta con cada respiración."],
        notificationText: lang === "en" ? "Pause and breathe gently." : "Haz una pausa y respira suavemente.",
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
