import { useEffect, useState } from "react";

export default function StartScreen({ onStart }: { onStart: () => void }) {
  useEffect(() => {
    const handleKeyDown = () => {
      onStart();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onStart]);

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center cursor-pointer select-none overflow-hidden"
      style={{
        backgroundColor: "#0a0f1a",
        backgroundImage: "radial-gradient(circle at center, #1a0f0a 0%, #0a0f1a 100%)",
      }}
      onClick={onStart}
    >
      <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "repeating-linear-gradient(45deg, #000 0, #000 2px, transparent 2px, transparent 10px)" }}></div>
      <div className="z-10 text-center flex flex-col items-center gap-6 p-8 border-4 border-red-600 bg-black/50 backdrop-blur-sm transform -skew-x-6">
        <h1 className="text-6xl md:text-8xl font-black text-red-600 uppercase tracking-tighter shadow-black drop-shadow-lg">
          YAKUTSK
        </h1>
        <h2 className="text-2xl md:text-4xl font-bold text-white uppercase tracking-widest bg-red-600 px-4 py-1 skew-x-6">
          PORTAL TO TON 618
        </h2>
        <div className="mt-12 text-gray-400 font-mono uppercase tracking-widest animate-pulse">
          PRESS ANY KEY TO COMMENCE
        </div>
      </div>
    </div>
  );
}
