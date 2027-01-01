"use client";

import LayerLink from "@/components/ui/LayerLink";
import Avatar from "@/components/ui/Avatar";
import FollowButton, { FollowsYouBadge } from "./FollowButton";
import Verified from "@/components/ui/Verified";
import { isOfficial } from "@/lib/official";
import type { Profile } from "@/lib/data/types";

/**
 * A person, in a list of people.
 *
 * The same row in search results, followers, "quién colecciona esto" and
 * suggestions — because a person should not look like four different things
 * depending on where you met them, and because the follow button then behaves
 * identically everywhere without anyone re-deciding.
 *
 * The whole row is the link and the button sits on top of it. On a phone that
 * is the difference between a 44px target and a 12px one: you aim at the name,
 * you get the profile.
 */
export default function PersonRow({
  profile,
  subtitle,
  action = true,
  compact = false,
  pick,
  onNavigate,
  trailing,
}: {
  profile: Pick<Profile, "id" | "username" | "displayName" | "avatarUrl"> & {
    verified?: boolean;
  };
  /** overrides the handle line — "añadió 4 discos", "vía Sonido de sótano" */
  subtitle?: React.ReactNode;
  action?: boolean;
  /** lo que va donde «Seguir», cuando aquí se le hace otra cosa (invitar) */
  trailing?: React.ReactNode;
  /** se va a su perfil: cierra la capa en la que está la fila */
  onNavigate?: () => void;
  compact?: boolean;
  /**
   * La misma persona, cuando se está eligiendo a quién: la fila entera marca y
   * desmarca, y donde iba «Seguir» va la marca.
   */
  pick?: { selected: boolean; disabled?: boolean; onToggle: () => void };
}) {
  if (pick) {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={pick.selected}
        disabled={pick.disabled}
        onClick={pick.onToggle}
        className="pressable flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-35"
      >
        <Avatar name={profile.displayName} handle={profile.username} src={profile.avatarUrl} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-medium text-paper">{profile.displayName}</span>
          <span className="mt-0.5 block truncate text-sub text-content-muted">
            {subtitle ?? `@${profile.username}`}
          </span>
        </span>
        <span
          aria-hidden
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
            pick.selected ? "border-paper bg-paper text-ink" : "border-line-strong text-transparent"
          }`}
        >
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
            <path d="M3 7.4 L5.9 10.2 L11 4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
    );
  }

  const official = isOfficial(profile.id);
  return (
    <div className="relative flex items-center gap-3">
      {/* the group is the link, not the row: the follow button sits in the same
          row and hovering it should not light up a face it does not lead to */}
      <LayerLink
        href={`/u/${profile.username}`}
          known={{ profile }}
        onNavigate={onNavigate}
        className="group pressable flex min-w-0 flex-1 items-center gap-3 py-2.5"
      >
        <Avatar
          name={profile.displayName}
          handle={profile.username}
          src={profile.avatarUrl}
          size={compact ? "sm" : "md"}
          interactive
        />
        <span className="min-w-0 flex-1">
          {/* The name gets the line to itself.
              "Te sigue" used to sit beside it as a chip, and on a phone there
              is not room for a name, a chip and a button: the chip wrapped to
              two lines and the name truncated to make space for it. It belongs
              on the second line anyway — it is a fact about the relationship,
              like the handle, not part of who they are. */}
          <span className="flex items-center gap-1.5">
            <span className="truncate text-body font-medium text-paper">
              {profile.displayName}
            </span>
            {(profile.verified || official) && (
              <span className="text-accent">
                <Verified size={13} />
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sub text-content-muted">
            <span className="truncate">{subtitle ?? (official ? "Cuenta oficial" : `@${profile.username}`)}</span>
            <FollowsYouBadge profileId={profile.id} />
          </span>
        </span>
      </LayerLink>
      {trailing ? (
        <div className="relative z-10 shrink-0">{trailing}</div>
      ) : action && !official && (
        <div className="relative z-10 shrink-0">
          <FollowButton icon profileId={profile.id} displayName={profile.displayName} size="sm" />
        </div>
      )}
    </div>
  );
}
