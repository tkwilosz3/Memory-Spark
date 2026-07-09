"use client";
import { speak } from "@/lib/speech";

export default function BigButton(props: {
  label: string;
  onPress: () => void;
  className?: string;
}) {
  return (
    <button
      className={`min-h-[96px] px-10 rounded-3xl bg-emerald-700 text-white text-4xl font-bold shadow-lg transition-transform duration-150 active:scale-95 ${props.className ?? ""}`}
      onClick={() => {
        speak(props.label);
        props.onPress();
      }}
    >
      {props.label}
    </button>
  );
}
