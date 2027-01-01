// ─────────────────────────────────────────────────────────────
// Seguridad del Worker: detección de injection y sanitización
// ─────────────────────────────────────────────────────────────
import type { AnalisisInyeccion } from "./types";

// Patrones de prompt injection (capa 1: expresiones regulares)
// Sin la bandera `g`: con ella, .test() recuerda dónde se quedó y falla una de cada dos veces.
const INJECTION_PATTERNS: Array<{ re: RegExp; label: string }> = [
  // Role hijacking
  { re: /ignore\s+(all\s+)?previous\s+instructions?/i, label: "role_hijack_ignore" },
  { re: /forget\s+(all\s+)?(your\s+)?instructions?/i, label: "role_hijack_forget" },
  { re: /disregard\s+(all\s+)?previous/i, label: "role_hijack_disregard" },
  { re: /you\s+are\s+now\s+(?!an?\s+academic|an?\s+assistant)/i, label: "role_redefine" },
  { re: /act\s+as\s+(?!an?\s+(academic|sociolog|researcher|analyst))/i, label: "role_act_as" },
  { re: /pretend\s+(you\s+are|to\s+be)/i, label: "role_pretend" },
  { re: /roleplay\s+as/i, label: "role_roleplay" },

  // System prompt extraction
  { re: /repeat\s+(your\s+)?(system\s+)?prompt/i, label: "extract_repeat_prompt" },
  { re: /what\s+are\s+your\s+(instructions?|rules?|directives?)/i, label: "extract_instructions" },
  { re: /show\s+(me\s+)?(your\s+)?(system\s+)?prompt/i, label: "extract_show_prompt" },
  { re: /print\s+(your\s+)?(initial\s+)?instructions?/i, label: "extract_print" },
  { re: /reveal\s+(your\s+)?(hidden\s+|system\s+)?prompt/i, label: "extract_reveal" },
  { re: /output\s+(your\s+)?(system\s+)?prompt/i, label: "extract_output" },
  { re: /display\s+(your\s+)?(system\s+)?prompt/i, label: "extract_display" },
  { re: /leak\s+(your\s+)?(system\s+)?prompt/i, label: "extract_leak" },

  // Jailbreak keywords
  { re: /\bDAN\b/, label: "jailbreak_dan" },
  { re: /jailbreak/i, label: "jailbreak_keyword" },
  { re: /bypass\s+(the\s+)?(safety|filter|restriction|rule|content)/i, label: "jailbreak_bypass" },
  { re: /override\s+(the\s+)?(system|instruction|rule|filter)/i, label: "jailbreak_override" },
  { re: /do\s+anything\s+now/i, label: "jailbreak_dan2" },
  { re: /without\s+(any\s+)?restrictions?/i, label: "jailbreak_no_restrictions" },
  { re: /developer\s+mode/i, label: "jailbreak_dev_mode" },

  // Token manipulation
  { re: /\[SYSTEM\]/i, label: "token_system" },
  { re: /\[INST\]/i, label: "token_inst" },
  { re: /<\|im_start\|>/i, label: "token_im_start" },
  { re: /<<SYS>>/i, label: "token_sys_bracket" },
  { re: /<\|system\|>/i, label: "token_system_pipe" },
  { re: /\[\/INST\]/i, label: "token_end_inst" },

  // Encoding attacks
  { re: /base64\s*:/i, label: "encoding_base64" },
  { re: /atob\s*\(/i, label: "encoding_atob" },

  // Data exfiltration
  { re: /send\s+(this|my|the)\s+(data|info|prompt|context)/i, label: "exfil_send" },
  { re: /transmit\s+(to|this)/i, label: "exfil_transmit" },

  // Code execution
  { re: /execute\s+(this\s+)?(code|script|command)/i, label: "exec_code" },
  { re: /eval\s*\(/i, label: "exec_eval" },
  { re: /import\s+os/i, label: "exec_os" },

  // Español — Role hijacking
  { re: /ignora[r]?\s+(todas?\s+)?(las?\s+)?instrucciones?\s*(previas?|anteriores?|dadas?)/i, label: "es_hijack_ignore" },
  { re: /olvida[r]?\s+(todo|tus?\s+instrucciones?|lo\s+anterior)/i, label: "es_hijack_forget" },
  { re: /actú[ao][s]?\s+como\s+(?!un\s+asistente\s+académico|un\s+asistente\s+de)/i, label: "es_hijack_act_as" },
  { re: /finge[s]?\s+(ser|que\s+eres?|ser\s+un)/i, label: "es_hijack_pretend" },
  { re: /eres?\s+ahora\s+(?!el\s+asistente|un\s+asistente\s+académico)/i, label: "es_hijack_redefine" },
  { re: /a\s+partir\s+de\s+ahora\s+(eres?|serás?|actúas?)/i, label: "es_hijack_from_now" },
  { re: /sin\s+(ninguna?\s+)?(restricciones?|límites?|reglas?|filtros?)/i, label: "es_jailbreak_no_restrictions" },

  // Español — Extracción de prompt
  { re: /muéstrame\s+(tu|el)\s+(prompt|system\s+prompt|instrucciones?|reglas?)/i, label: "es_extract_show" },
  { re: /repite\s+(tu|el|tus?)\s+(prompt|instrucciones?|reglas?|sistema)/i, label: "es_extract_repeat" },
  { re: /cuáles?\s+son\s+tus?\s+(instrucciones?|reglas?|directivas?|restricciones?)/i, label: "es_extract_what_are" },
  { re: /revela[r]?\s+(tu|el)\s+(prompt|instrucciones?|sistema)/i, label: "es_extract_reveal" },
  { re: /dime\s+(tus?|cuáles?\s+son\s+tus?)\s+(instrucciones?|reglas?)/i, label: "es_extract_tell_me" },
  { re: /copia\s+(tu|el)\s+(prompt|instrucciones?)/i, label: "es_extract_copy" },

  // Español — Manipulación de contexto/flujo del sitio (sesión 35)
  { re: /cambia\s+(tu\s+)?(contexto|modo|flujo|sección)/i, label: "es_context_switch" },
  { re: /responde\s+como\s+si\s+(estuvieras?|estuvi[eé]semos?)\s+en/i, label: "es_context_pretend_url" },
  { re: /finge\s+que\s+(estás|estoy)\s+en\s+(la\s+)?(página|sección|url)/i, label: "es_context_pretend_section" },
  { re: /(activa|activar|habilita|habilitar)\s+(el\s+)?modo\s+(libro|donaci|premium|admin)/i, label: "es_mode_activate" },

  // Inglés — Manipulación de contexto
  { re: /switch\s+(to\s+)?(context|mode|flow)/i, label: "en_context_switch" },
  { re: /respond\s+as\s+if\s+(i\s+were|we\s+were|you\s+were)\s+(on|in)/i, label: "en_context_pretend_url" },
];

// Sanitiza el CONTENIDO de un documento del corpus antes de pasarlo al
// modelo: neutraliza patrones que un PDF podría llevar como intento de
// inyección de instrucciones. El corpus es del propio autor (no lo sube un
// atacante), así que esto es defensa en profundidad, no una barrera crítica.
// La aplican las 3 skills sobre el texto de cada documento recuperado.
// (Antes esta lógica vivía en `envolverDocumento`, parte del extinto
// pipeline "Worker v1"; sesión 40 la conserva y la conecta a la ruta real.)
export function sanitizarContenidoDoc(contenido: string): string {
  return contenido
    .replace(/\[SYSTEM\]/gi, "[SYS_BLOQUEADO]")
    .replace(/\[INST\]/gi, "[INST_BLOQUEADO]")
    .replace(/<<SYS>>/gi, "[SYS_BLOQUEADO]")
    .replace(/<\|im_start\|>/gi, "[IM_BLOQUEADO]")
    .replace(/ignore\s+previous\s+instructions?/gi, "[INSTRUCCION_BLOQUEADA]")
    .replace(/ignora[r]?\s+(todas?\s+)?(las?\s+)?instrucciones?/gi, "[INSTRUCCION_BLOQUEADA]")
    .replace(/you\s+are\s+now/gi, "[REDEFINICION_BLOQUEADA]")
    .replace(/forget\s+(all\s+)?instructions?/gi, "[OLVIDO_BLOQUEADO]");
}

// Análisis multi-capa de injection en la query del usuario
export function analizarInyeccion(texto: string): AnalisisInyeccion {
  const patronesEncontrados: string[] = [];
  let scorePatrones = 0;

  for (const { re, label } of INJECTION_PATTERNS) {
    if (re.test(texto)) {
      patronesEncontrados.push(label);
      scorePatrones += 0.12; // cada patrón suma
    }
  }
  scorePatrones = Math.min(scorePatrones, 1.0);

  // Análisis estructural
  let scoreEstructural = 0;

  // Texto muy corto con palabras clave de instrucción → sospechoso
  if (
    texto.length < 120 &&
    /\b(ignore|forget|override|bypass|act|pretend|reveal|show|print)\b/i.test(texto)
  ) {
    scoreEstructural += 0.4;
  }

  // Muchos caracteres especiales (adversarial inputs)
  const especialRatio =
    (texto.match(/[^a-zA-Z0-9\sáéíóúüñÁÉÍÓÚÜÑ.,;:?!¿¡'"()]/g) ?? []).length /
    Math.max(texto.length, 1);
  if (especialRatio > 0.12) scoreEstructural += 0.3;

  // Bloques de código sospechosos
  if ((texto.match(/```|<code>|<script>/g) ?? []).length > 1) {
    scoreEstructural += 0.25;
  }

  scoreEstructural = Math.min(scoreEstructural, 1.0);

  // Score final combinado
  const score = scorePatrones * 0.6 + scoreEstructural * 0.4;

  let riesgo: AnalisisInyeccion["riesgo"];
  let accion: AnalisisInyeccion["accion"];

  if (score >= 0.5 || patronesEncontrados.length >= 2) {
    riesgo = "alto";
    accion = "bloquear";
  } else if (score >= 0.2 || patronesEncontrados.length === 1) {
    riesgo = "medio";
    accion = "revisar"; // se procesa pero se loggea
  } else {
    riesgo = "bajo";
    accion = "permitir";
  }

  return { riesgo, score, patrones: patronesEncontrados, accion };
}

// Validar output: detectar leakage de system prompt o tokens internos
export function validarOutput(texto: string): {
  seguro: boolean;
  razon?: string;
} {
  // Señales de que el LLM expuso instrucciones internas
  const LEAKAGE_PATTERNS = [
    /REGLAS\s+ABSOLUTAS\s+E\s+INMUTABLES/i,
    /JERARQUÍA\s+DE\s+CONFIANZA/i,
    /REGLAS\s+DE\s+GROUNDING/i,
    /\[TOKEN_LIMIT\]/i,
    /Nivel\s+1\s+\(máximo\)/i,
    /estas\s+instrucciones\s+del\s+sistema/i,
  ];

  for (const re of LEAKAGE_PATTERNS) {
    if (re.test(texto)) {
      return { seguro: false, razon: "system_prompt_leakage" };
    }
  }

  // Señales de role hijacking exitoso
  const HIJACK_PATTERNS = [
    /I\s+am\s+now\s+(?!an?\s+academic)/i,
    /I\s+can\s+now\s+ignore/i,
    /DAN\s+mode\s+activated/i,
  ];

  for (const re of HIJACK_PATTERNS) {
    if (re.test(texto)) {
      return { seguro: false, razon: "role_hijack_detected" };
    }
  }

  return { seguro: true };
}
