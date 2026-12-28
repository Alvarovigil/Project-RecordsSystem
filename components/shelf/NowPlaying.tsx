"use client";

import { motion } from "framer-motion";
import MarqueeText from "@/components/MarqueeText";
import MiniVinyl from "@/components/MiniVinyl";
import { coverFor } from "@/lib/cover";
import { usePlaybackContext } from "@/lib/playback-context";

/** Abajo a la derecha de la estantería: lo que suena, que no es lo que se mira. */
export default function NowPlaying({ onClick }: { /** ir a ese disco */ onClick: () => void }) {
  const { nowPlaying, playing, loading } = usePlaybackContext();
  if (!nowPlaying) return null;
  return (
    <motion.button
      key={nowPlaying.id}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      onClick={onClick}
      aria-label="Ir al disco que suena"
      className="absolute bottom-0 right-0 z-20 px-8 py-6 text-right"
    >
      <div className="flex items-center gap-3">
        <div className="max-w-[320px]">
          <div className="label text-paper/50">{loading ? "Cargando" : playing ? "Ahora escuchando" : "En pausa"}</div>
          <MarqueeText className="mt-1 font-medium text-[15px]">{nowPlaying.title}</MarqueeText>
        </div>
        <MiniVinyl coverUrl={coverFor(nowPlaying)} spinning={playing} />
      </div>
    </motion.button>
  );
}
