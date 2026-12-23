import { useEffect, useRef, useState } from "react";
import { scene } from "./glide";

// Every clip is the real app being used, filmed at 2880×1800. Phones get their own cut, close enough to read.
const CLIPS = {
  ask: { wide: "2160 / 1350", phone: "720 / 1470" },
  inside: { wide: "1260 / 1100", phone: "900 / 836" },
  sim: { wide: "2160 / 1350", phone: "900 / 836" },
  fix: { wide: "1710 / 1350", phone: "900 / 890" },
  live: { wide: "2160 / 1350", phone: "900 / 890" },
};
const PHONE = "(max-aspect-ratio: 4/5)";

/** A silent loop of the app. It loads when it's nearly on screen and plays only while it's on it. */
export function Clip({ name, label }: { name: keyof typeof CLIPS; label: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [phone, setPhone] = useState(() => matchMedia(PHONE).matches);
  const [near, setNear] = useState(false);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const el = video.current!, m = matchMedia(PHONE);
    const turned = () => setPhone(m.matches);
    m.addEventListener("change", turned);
    const load = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: "90% 0px" });
    const play = new IntersectionObserver(([e]) => {
      if (still) return;
      if (e.isIntersecting) el.play().catch(() => {}); else el.pause();
    }, { threshold: 0.2 });
    load.observe(el);
    play.observe(el);
    const leave = scene(el);
    return () => { leave?.(); m.removeEventListener("change", turned); load.disconnect(); play.disconnect(); };
  }, [still]);

  const file = `/app/${name}${phone ? "-phone" : ""}`;
  return (
    <video ref={video} className="clip" muted loop playsInline autoPlay={near && !still} controls={still} preload={near ? "auto" : "none"} aria-label={label}
      poster={near ? `${file}.webp` : undefined} src={near ? `${file}.mp4` : undefined} style={{ aspectRatio: CLIPS[name][phone ? "phone" : "wide"] }} />
  );
}
