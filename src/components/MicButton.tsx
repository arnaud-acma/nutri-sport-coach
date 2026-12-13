"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

export { appendDictation } from "./dictation.ts";

/** Dictée (décision 28) : reconnaissance vocale du navigateur, en français.
 *  Le texte reconnu s'ajoute au champ ; Arnaud le relit avant d'envoyer.
 *  Sans reconnaissance vocale disponible (navigateur, mode appli sur
 *  l'écran d'accueil), on indique d'utiliser le micro du clavier iPhone.
 *  Prise en charge réelle sur iPhone : non vérifiée au moment de l'écriture. */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Micro refusé : autorise-le dans Réglages > Safari (ou l'appli) > Micro.",
  "service-not-allowed": "Dictée indisponible ici : utilise le micro du clavier iPhone.",
  "no-speech": "Rien entendu. Réessaie en parlant plus près.",
  network: "Dictée impossible sans réseau.",
  "audio-capture": "Aucun micro détecté.",
};

export default function MicButton({
  onText,
  className = "",
}: {
  /** Reçoit chaque morceau de texte définitif. */
  onText: (text: string) => void;
  className?: string;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);

  useEffect(() => {
    cb.current = onText;
  }, [onText]);

  useEffect(() => {
    // Détection après le premier rendu : le serveur ne connaît pas le navigateur.
    const t = setTimeout(() => setSupported(getCtor() !== null), 0);
    return () => {
      clearTimeout(t);
      rec.current?.stop();
    };
  }, []);

  function start() {
    const Ctor = getCtor();
    if (!Ctor) return;
    setError("");
    const r = new Ctor();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const txt = res[0].transcript;
        if (res.isFinal) cb.current(txt.trim());
        else live += txt;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Dictée interrompue (${e.error}).`);
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setError("Impossible de démarrer la dictée.");
    }
  }

  function stop() {
    rec.current?.stop();
  }

  if (supported === null) return null;
  if (!supported) {
    return (
      <p className={`text-xs text-muted ${className}`}>
        Pour dicter : touche le micro du clavier iPhone dans le champ.
      </p>
    );
  }

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <button
        type="button"
        onClick={listening ? stop : start}
        className={`self-start inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold border ${
          listening ? "bg-danger text-on-danger border-danger" : "border-accent text-accent bg-card"
        }`}
        aria-pressed={listening}
      >
        {listening ? <Square size={14} aria-hidden fill="currentColor" /> : <Mic size={16} aria-hidden />}
        {listening ? "Arrêter la dictée" : "Dicter"}
      </button>
      {listening && (
        <p className="text-xs text-muted">
          J&apos;écoute… {interim && <span className="italic">« {interim} »</span>}
        </p>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
