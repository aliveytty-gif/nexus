"use client";
import { useRef, type PointerEvent } from "react";
import styles from "./nexus-core.module.css";

const nodes = Array.from({ length: 48 }, (_, i) => {
  const y = 1 - 2 * (i + .5) / 48;
  const radius = Math.sqrt(1 - y * y);
  const angle = i * 2.399963;
  return { x: 50 + 36 * radius * Math.cos(angle), y: 50 + 36 * y, z: radius * Math.sin(angle) };
});

export function NexusCore() {
  const ref = useRef<HTMLDivElement>(null);
  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    ref.current?.style.setProperty("--rx", `${(event.clientY - rect.top - rect.height / 2) / rect.height * -18}deg`);
    ref.current?.style.setProperty("--ry", `${(event.clientX - rect.left - rect.width / 2) / rect.width * 22}deg`);
  }
  return <div className={styles.stage} ref={ref} onPointerMove={move} onPointerLeave={() => { ref.current?.style.setProperty("--rx", "0deg"); ref.current?.style.setProperty("--ry", "0deg"); }}>
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.halo} />
      <div className={styles.orbit} /><div className={styles.orbit} /><div className={styles.orbit} />
      <svg className={styles.network} viewBox="0 0 100 100">
        {nodes.flatMap((a, i) => nodes.slice(i + 1).map((b, j) => Math.hypot(a.x-b.x,a.y-b.y,(a.z-b.z)*36) < 21 ? <line key={`${i}-${j}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null))}
        {nodes.map((node, i) => <circle key={i} cx={node.x} cy={node.y} r={.55 + (node.z + 1) * .32} />)}
      </svg>
      <span className={styles.mark}>N</span>
    </div>
    <div className={styles.caption}><span>NEXUS / LIVING UNIVERSE</span><strong>Всё начинается со связи.</strong></div>
  </div>;
}
