"use client";

import { motion } from "framer-motion";
import { PAGE_FADE_MS } from "@/lib/motion";

export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: PAGE_FADE_MS / 1000, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.div>
  );
}
