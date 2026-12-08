/**
 * Avatar for a daily leaderboard row: your own picture, a rival's icon, or initials.
 * Shared by the Rank view board (DailyLeaderboard) and the rank slam overlay (FriendsRankUp).
 */
import {
  BedDouble,
  CalendarClock,
  Flame,
  GraduationCap,
  Hourglass,
  Moon,
  Skull,
  Smartphone,
  Swords,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { initials, type FriendStanding, type RivalBadge } from '../lib/friends-leaderboard';
import { AvatarFrameOverlay } from './ProfileLayers';

const BADGE_ICONS: Record<RivalBadge, LucideIcon> = {
  boss: Skull,
  swords: Swords,
  timer: Timer,
  flame: Flame,
  hourglass: Hourglass,
  moon: Moon,
  cap: GraduationCap,
  bed: BedDouble,
  phone: Smartphone,
  calendar: CalendarClock,
};

export function RivalAvatar({
  friend,
  meAvatar,
  meFrame,
  className,
  size = 16,
}: {
  friend: FriendStanding;
  meAvatar?: string | null;
  meFrame?: string;
  className: string;
  size?: number;
}) {
  const picture = friend.isMe ? meAvatar || friend.avatarUrl : friend.avatarUrl;
  const Icon = friend.badge ? BADGE_ICONS[friend.badge] : null;
  return (
    <span className={className} data-boss={friend.boss ? 'true' : undefined} aria-hidden="true">
      {picture ? (
        <img src={picture} alt="" width={64} height={64} decoding="async" />
      ) : Icon ? (
        <Icon size={size} strokeWidth={2.1} />
      ) : (
        initials(friend.name)
      )}
      {friend.isMe && meFrame && <AvatarFrameOverlay frame={meFrame} />}
    </span>
  );
}
