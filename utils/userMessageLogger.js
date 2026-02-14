import { Alert } from "react-native";

let installed = false;

const TITLE_MAP = {
  error: "Fejl",
  success: "Succes",
  warning: "Advarsel",
  info: "Info",
  ok: "OK",
};

function normalizeTitle(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "Info";

  const mapped = TITLE_MAP[raw.toLowerCase()];
  return mapped || raw;
}

function normalizeMessage(input) {
  if (input == null) return input;
  const msg = String(input).trim();
  if (!msg) return msg;

  // Fanger de mest almindelige engelske standardtekster.
  return msg
    .replaceAll("Something went wrong", "Noget gik galt")
    .replaceAll("Please try again", "Prøv igen")
    .replaceAll("Try again", "Prøv igen")
    .replaceAll("Not logged in", "Ikke logget ind");
}

function inferLevel(title) {
  const t = String(title || "").toLowerCase();
  if (t === "fejl") return "FEJL";
  if (t === "advarsel") return "ADVARSEL";
  if (t === "succes") return "SUCCES";
  return "INFO";
}

export function setupUserMessageLogging() {
  if (installed) return;
  installed = true;

  const originalAlert = Alert.alert.bind(Alert);

  Alert.alert = (title, message, buttons, options) => {
    // Understøt kald hvor 2. argument bruges som buttons.
    let nextMessage = message;
    let nextButtons = buttons;
    let nextOptions = options;

    if (Array.isArray(message)) {
      nextButtons = message;
      nextMessage = undefined;
    } else if (message && typeof message === "object") {
      nextOptions = buttons;
      nextButtons = undefined;
      nextMessage = undefined;
    }

    const normalizedTitle = normalizeTitle(title);
    const normalizedMessage = normalizeMessage(nextMessage);
    const level = inferLevel(normalizedTitle);

    const line = `[Brugerbesked][${level}] ${normalizedTitle}${
      normalizedMessage ? `: ${normalizedMessage}` : ""
    }`;

    if (level === "FEJL") {
      console.error(line);
    } else {
      console.info(line);
    }

    return originalAlert(normalizedTitle, normalizedMessage, nextButtons, nextOptions);
  };
}

