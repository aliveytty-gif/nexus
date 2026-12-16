"use client";
import {useId} from "react";
import styles from "./nix.module.css";

export function NixModel({thinking=false}:{thinking?:boolean}){
 const id=useId();
 return <svg viewBox="0 0 100 110" className={styles.mascot} data-thinking={thinking} aria-hidden="true">
  <defs>
   <radialGradient id={id+"body"} cx="32%" cy="20%" r="83%">
    <stop stopColor="#fdf5ff" stopOpacity=".96"/><stop offset=".28" stopColor="#d9c9ff" stopOpacity=".88"/><stop offset=".67" stopColor="#a88bf3" stopOpacity=".72"/><stop offset="1" stopColor="#8760d9" stopOpacity=".35"/>
   </radialGradient>
   <radialGradient id={id+"light"}><stop stopColor="#f9d5ff" stopOpacity=".8"/><stop offset="1" stopColor="#f9d5ff" stopOpacity="0"/></radialGradient>
   <radialGradient id={id+"shadow"}><stop stopColor="#ab86ff" stopOpacity=".26"/><stop offset="1" stopColor="#ab86ff" stopOpacity="0"/></radialGradient>
  </defs>
  <ellipse cx="50" cy="99" rx="33" ry="6" fill={`url(#${id}shadow)`}/>
  <g className={styles.jellyFloat}>
   <g className={styles.jellyBody}>
    <path d="M50 12 C73 11 89 29 89 51 C89 70 76 88 60 87 C55 87 53 83 48 84 C39 88 29 88 20 78 C9 67 8 49 14 34 C20 20 33 12 50 12Z" fill={`url(#${id}body)`}/>
    <ellipse cx="35" cy="29" rx="22" ry="12" fill={`url(#${id}light)`} transform="rotate(-25 35 29)"/>
    <ellipse cx="28" cy="59" rx="14" ry="9" fill={`url(#${id}light)`}/>
    <ellipse cx="72" cy="59" rx="14" ry="9" fill={`url(#${id}light)`}/>
    <g className={styles.jellyEyes} fill="#49336f"><ellipse cx="38" cy="48" rx="4.3" ry="7"/><ellipse cx="62" cy="48" rx="4.3" ry="7"/><circle cx="37" cy="45" r="1.5" fill="#fff"/><circle cx="61" cy="45" r="1.5" fill="#fff"/></g>
    <path d="M46 59 Q50 63 54 59" fill="none" stroke="#674a91" strokeWidth="2" strokeLinecap="round"/>
    <circle className={styles.jellyCore} cx="50" cy="73" r="9" fill={`url(#${id}light)`}/>
   </g>
  </g>
 </svg>;
}
