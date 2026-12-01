export function decodeUnicodeEscapes(text) {
  return String(text ?? "")
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

export function formatJsonInput(raw, { compact = false } = {}) {
  const input = String(raw ?? "");
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: true, text: "", mode: "empty", message: "Вставьте JSON или текст с \\uXXXX" };
  }

  try {
    const parsed = JSON.parse(trimmed);
    const text = compact ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
    return { ok: true, text, mode: "json", message: compact ? "JSON · компактно" : "JSON · с отступами" };
  } catch {
    // не JSON - пробуем расшифровать \uXXXX как обычный текст
  }

  const decoded = decodeUnicodeEscapes(trimmed);
  if (decoded !== trimmed) {
    try {
      const parsed = JSON.parse(decoded);
      const text = compact ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
      return {
        ok: true,
        text,
        mode: "json",
        message: compact ? "JSON после расшифровки · компактно" : "JSON после расшифровки · с отступами",
      };
    } catch {
      return { ok: true, text: decoded, mode: "unicode", message: "Расшифрованы \\uXXXX" };
    }
  }

  return {
    ok: false,
    text: "",
    mode: "error",
    message: "Это не JSON и нет последовательностей \\uXXXX для расшифровки",
  };
}
