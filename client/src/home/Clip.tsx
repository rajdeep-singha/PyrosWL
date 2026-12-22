import { useEffect, useRef } from "react";

/** A silent, looping recording of the app. It plays only while it's on screen, and not at all for reduced motion. */
export function Clip({ name, w, h, label, className }: { name: string; w: number; h: number; label: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.controls = true; return; }
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.15 });
    seen.observe(v);
    return () => seen.disconnect();
  }, []);
  return (
    <video ref={ref} className={className} src={`/media/${name}.mp4`} poster={`/media/${name}.webp`} width={w} height={h}
      muted loop playsInline preload="metadata" aria-label={label} />
  );
}
