import type { ReactNode } from "react";
import { Orbit, MessagesSquare, Music2, UsersRound, Users, Heart, Map, Sparkles } from "lucide-react";
const worlds = {
 profile: {name:"IDENTITY", icon:Orbit}, messages:{name:"CONNECT",icon:MessagesSquare},
 music:{name:"WAVE",icon:Music2}, communities:{name:"CONSTELLATIONS",icon:UsersRound},
 people:{name:"GALAXY",icon:Users}, dating:{name:"CHEMISTRY",icon:Heart},
 map:{name:"ATLAS",icon:Map}, ai:{name:"INTELLIGENCE",icon:Sparkles},
};
export function WorldHeading({world,title,description,children}:{world:keyof typeof worlds;title:string;description:string;children?:ReactNode}){
 const {name,icon:Icon}=worlds[world];
 return <header className={`world-heading world-${world}`}><div className="world-art" aria-hidden="true"><i/><i/><i/><span><Icon size={42}/></span></div><div className="world-copy"><span className="world-kicker">NEXUS / {name}</span><h1>{title}</h1><p>{description}</p>{children&&<div className="world-actions">{children}</div>}</div></header>;
}
