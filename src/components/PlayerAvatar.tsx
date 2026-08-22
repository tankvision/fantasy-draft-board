"use client";

import { useEffect, useState } from "react";
import type { Player } from "@/lib/types";
import { POSITION_STYLES } from "@/lib/ui";

// Player headshot from Sleeper's free CDN, team logo for defenses, and a
// position-colored initials fallback when there's no id or the image 404s.
export default function PlayerAvatar({
  player,
  size = 28,
}: {
  player: Player;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);

  // Reset the error state if this component instance gets a different player.
  useEffect(() => setFailed(false), [player.sleeperId, player.team]);

  const isDef = player.position === "DEF";
  const src = isDef
    ? player.team
      ? `https://sleepercdn.com/images/team_logos/nfl/${player.team.toLowerCase()}.png`
      : null
    : player.sleeperId
      ? `https://sleepercdn.com/content/nfl/players/${player.sleeperId}.jpg`
      : null;

  const dimension = { width: size, height: size };

  if (!src || failed) {
    const initials = player.name
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("");
    return (
      <span
        style={dimension}
        className={`flex shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${POSITION_STYLES[player.position].dot}`}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      width={size}
      height={size}
      style={dimension}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-full bg-zinc-100 dark:bg-zinc-800 ${isDef ? "object-contain" : "object-cover"}`}
    />
  );
}
