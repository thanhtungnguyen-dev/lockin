import type { AppLogoMood } from './app-logo-mood';
import type { AppLanguage } from './i18n';

export interface MochiNotificationCopy {
  title: string;
  body: string;
  mood: AppLogoMood;
}

function pickVariant<T>(items: readonly T[], seed: number): T {
  const idx = Math.abs(Math.floor(seed)) % items.length;
  return items[idx];
}

/**
 * Personal numbers that make a reminder feel written for you (the Duolingo trick): how close the
 * daily goal is, what is waiting in the Leisure bank, how many cards are due, the streak at stake.
 */
export interface MochiNudgeContext {
  /** Minutes still missing to today's focus goal (0 or less = reached). */
  goalLeftMin?: number;
  /** Minutes sitting in the Leisure bank. */
  leisureMin?: number;
  /** Cards due for review today. */
  dueCount?: number;
  /** Current day streak (days in a row with focus). */
  streakDays?: number;
}

/** Stable per day + stage, so the copy rotates day to day but never flickers within a day. */
export function notificationSeed(dayKey: string, stage: string): number {
  let h = 2166136261;
  const text = `${dayKey}|${stage}`;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** One concrete line built from the user's own numbers, most motivating first. Null when none applies. */
export function buildMochiHookLine(ctx: MochiNudgeContext | undefined, language: AppLanguage): string | null {
  if (!ctx) return null;
  const vi = language !== 'en';
  const goal = Math.round(ctx.goalLeftMin ?? 0);
  if (goal > 0 && goal <= 45) {
    return vi ? `Chỉ còn ${goal} phút nữa là chạm mục tiêu hôm nay.` : `Just ${goal} min left to hit today's goal.`;
  }
  const bank = Math.floor(ctx.leisureMin ?? 0);
  if (bank >= 10) {
    return vi ? `Quỹ giải trí đang giữ ${bank} phút cho bạn.` : `Your Leisure bank is holding ${bank} min for you.`;
  }
  const due = Math.floor(ctx.dueCount ?? 0);
  if (due > 0) {
    const mins = Math.max(1, Math.ceil(due * 0.4));
    return vi ? `${due} thẻ đang đợi ôn, chưa tới ${mins} phút là xong.` : `${due} cards are waiting, about ${mins} min of review.`;
  }
  return null;
}

function withHook(copy: MochiNotificationCopy, ctx: MochiNudgeContext | undefined, language: AppLanguage): MochiNotificationCopy {
  const hook = buildMochiHookLine(ctx, language);
  return hook ? { ...copy, body: `${copy.body} ${hook}` } : copy;
}

export function buildMochiStreakNotification(opts: {
  mood: AppLogoMood;
  consecutiveFocusDays: number;
  consecutiveMissedDays: number;
  stage: string;
  language: AppLanguage;
  seed?: number;
  context?: MochiNudgeContext;
}): MochiNotificationCopy {
  return withHook(buildBaseCopy(opts), opts.context, opts.language);
}

function buildBaseCopy(opts: {
  mood: AppLogoMood;
  consecutiveFocusDays: number;
  consecutiveMissedDays: number;
  stage: string;
  language: AppLanguage;
  seed?: number;
  context?: MochiNudgeContext;
}): MochiNotificationCopy {
  const { mood, consecutiveFocusDays, consecutiveMissedDays, stage, language, seed = 0 } = opts;
  const streak = Math.floor(opts.context?.streakDays ?? 0);
  const vi = language !== 'en';
  const daysMissed = Math.max(1, consecutiveMissedDays);
  const daysFocus = Math.max(1, consecutiveFocusDays);

  if (stage === 'red' && streak >= 2) {
    const variants: MochiNotificationCopy[] = vi
      ? [
          {
            title: `🔥 Chuỗi ${streak} ngày sắp tắt!`,
            body: 'Chưa tới 2 tiếng nữa là sang ngày mới. 5 phút Focus là giữ được lửa, Mochi canh giờ cho.',
            mood,
          },
          {
            title: `${streak} ngày công sức, đừng để mất trong đêm nay 😰`,
            body: 'Mochi đã chuẩn bị sẵn phiên 5 phút. Một cú bấm thôi là chuỗi an toàn.',
            mood,
          },
          {
            title: 'Mochi đang ôm ngọn lửa chạy vòng vòng 🔥',
            body: `Chuỗi ${streak} ngày còn cứu được! Vào Focus 5 phút trước nửa đêm nhé.`,
            mood,
          },
        ]
      : [
          {
            title: `🔥 Your ${streak}-day streak is about to go out!`,
            body: "Less than 2 hours until midnight. 5 minutes of Focus keeps the flame alive, Mochi's got the timer.",
            mood,
          },
          {
            title: `${streak} days of work. Don't lose it tonight 😰`,
            body: "Mochi already set up a 5-minute session. One tap and your streak is safe.",
            mood,
          },
          {
            title: 'Mochi is running around holding your flame 🔥',
            body: `Your ${streak}-day streak can still be saved! Do 5 minutes of Focus before midnight.`,
            mood,
          },
        ];
    return pickVariant(variants, seed);
  }

  if (stage === 'red' && mood !== 'miss-7' && mood !== 'miss-5') {
    const variants: MochiNotificationCopy[] = vi
      ? [
          {
            title: 'Báo động đỏ! Sắp qua ngày mới rồi! 🚨',
            body: 'Mochi đang cầm bình cứu hỏa đứng đợi. Vào Focus đúng 5 phút để cứu chuỗi ngay kẻo bay màu!',
            mood,
          },
          {
            title: 'Nửa đêm tới nơi rồi bạn ơi! ⏰',
            body: 'Đừng để ngày hôm nay trôi qua trắng tay. Bấm vào đây làm 1 phiên Focus chớp nhoáng nào!',
            mood,
          },
        ]
      : [
          {
            title: 'Code Red! Midnight is almost here! 🚨',
            body: 'Mochi is holding a fire extinguisher waiting for you. Jump in for a quick 5-minute Focus before your streak vanishes!',
            mood,
          },
          {
            title: 'Last call before midnight! ⏰',
            body: "Don't let today end with zero focus. Tap here for a lightning 5-minute session!",
            mood,
          },
        ];
    return pickVariant(variants, seed);
  }

  switch (mood) {
    case 'miss-7': {
      if (daysMissed >= 14) {
        return pickVariant<MochiNotificationCopy>(
          vi
            ? [
                {
                  title: 'Mochi không giận đâu, chỉ hơi buồn 🥲',
                  body: `${daysMissed} ngày rồi. Có vẻ lời nhắc không hiệu quả lắm... Quay lại 5 phút thôi, Mochi vẫn giữ chỗ cho bạn.`,
                  mood,
                },
                {
                  title: 'Lời nhắc này có vẻ không ăn thua 😶',
                  body: `Mochi đã đếm ${daysMissed} ngày. Không cần làm lại từ đầu đâu, chỉ cần 5 phút hôm nay.`,
                  mood,
                },
              ]
            : [
                {
                  title: "Mochi isn't mad, just a little sad 🥲",
                  body: `${daysMissed} days now. These reminders don't seem to be working... Come back for 5 minutes, Mochi saved your seat.`,
                  mood,
                },
                {
                  title: "These reminders don't seem to be working 😶",
                  body: `Mochi counted ${daysMissed} days. No need to start over, just 5 minutes today.`,
                  mood,
                },
              ],
          seed,
        );
      }
      const variants: MochiNotificationCopy[] = vi
        ? [
            {
              title: `Chúc mừng ${daysMissed} ngày không Focus gì hết! 👻`,
              body: `Hay thật, không ngờ cũng có người cả ${daysMissed} ngày mà không focus gì hết! Thoải mái lười biếng luôn ha — bấm vào đây 5 phút hồi sinh Mochi đi!`,
              mood,
            },
            {
              title: `Mochi đã hóa hồn ma sau ${daysMissed} ngày bị bỏ rơi 👻`,
              body: `${daysMissed} ngày chill hết nấc không mở phiên Focus nào luôn. Ghé lại 5 phút không là Mochi ám bàn học thật đấy!`,
              mood,
            },
          ]
        : [
            {
              title: `Congrats on ${daysMissed} days of zero Focus! 👻`,
              body: `Honestly impressive — didn't think anyone could dodge focusing for ${daysMissed} whole days! Enjoying the lazy life? Tap to revive Ghost Mochi with 5 mins!`,
              mood,
            },
            {
              title: `Mochi officially became a ghost after ${daysMissed} days 👻`,
              body: `${daysMissed} straight days of pure procrastination. Come back for 5 minutes before Mochi haunts your desk!`,
              mood,
            },
          ];
      return pickVariant(variants, seed);
    }

    case 'miss-5': {
      const variants: MochiNotificationCopy[] = vi
        ? [
            {
              title: `${daysMissed} ngày đóng băng rồi bạn ơi! 🥶`,
              body: 'Mochi sắp hóa đá thành cục nước đá luôn rồi. Vào Focus 5 phút rã đông gấp không là mai thành hồn ma đấy!',
              mood,
            },
            {
              title: `Cấp cứu! Mochi đang rét run sau ${daysMissed} ngày mất tích 🧊`,
              body: 'Nghỉ hơi sâu rồi nha! Bấm vào đây làm nhẹ 1 phiên Focus sưởi ấm lại đi nào.',
              mood,
            },
          ]
        : [
            {
              title: `Frozen solid after ${daysMissed} days away! 🥶`,
              body: "Mochi is one day away from turning into a popsicle ghost. Tap for a 5-minute Focus to thaw out!",
              mood,
            },
            {
              title: `SOS! ${daysMissed} days without Focus 🧊`,
              body: "That's a pretty deep hibernation! Jump back in for one quick Focus session to warm Mochi up.",
              mood,
            },
          ];
      return pickVariant(variants, seed);
    }

    case 'miss-3': {
      const variants: MochiNotificationCopy[] = vi
        ? [
            {
              title: `Khóc thành 2 dòng sông luôn rồi (${daysMissed} ngày)! 😭`,
              body: `Mochi nhớ bạn muốn ngập cả bàn phím sau ${daysMissed} ngày không Focus. Vào học 5 phút lau nước mắt cho bé đi!`,
              mood,
            },
            {
              title: `${daysMissed} ngày rồi không thèm ngó Mochi luôn 😭`,
              body: 'Nước mắt Mochi sắp tràn màn hình Windows rồi. Bấm vào đây Focus một xíu nha!',
              mood,
            },
          ]
        : [
            {
              title: `Crying two waterfalls after ${daysMissed} days! 😭`,
              body: `Mochi missed you so much for ${daysMissed} days straight. Tap here for 5 minutes of Focus to dry these tears!`,
              mood,
            },
            {
              title: `${daysMissed} days of ghosting Mochi 😭`,
              body: "Mochi's tears are flooding the taskbar. Click to start a quick Focus session!",
              mood,
            },
          ];
      return pickVariant(variants, seed);
    }

    case 'miss-1': {
      const variants: MochiNotificationCopy[] = vi
        ? [
            {
              title: 'Liếc xéo nhẹ... Hôm nay chưa Focus phút nào 👀',
              body: 'Mochi đang giả vờ không để ý, nhưng thật ra đang chấm điểm sự lười biếng của bạn đấy. Vào làm 5 phút cho ngầu nào!',
              mood,
            },
            {
              title: 'Ủa alo, hôm nay tính nghỉ luôn hả? 👀',
              body: 'Mới vắng 1 hôm mà Mochi đã toát mồ hôi hột rồi. Bấm vào đây mở phiên Focus 5 phút giữ nhịp ngay!',
              mood,
            },
            {
              title: 'Mochi ngồi chờ ở bàn học nãy giờ 🪑',
              body: 'Không cần cả buổi đâu. 5 phút đầu tiên là phần khó nhất, Mochi đếm giờ giúp bạn.',
              mood,
            },
          ]
        : [
            {
              title: 'Side-eyeing you... zero Focus today 👀',
              body: 'Mochi is pretending not to notice, yet silently judging. Tap here for a quick 5-minute Focus!',
              mood,
            },
            {
              title: 'Wait, are we skipping today? 👀',
              body: 'Just 1 day off and Mochi is already sweating. Jump in for 5 minutes to keep the momentum alive!',
              mood,
            },
            {
              title: 'Mochi has been waiting at your desk 🪑',
              body: "No need for a whole session. The first 5 minutes are the hardest, Mochi will keep time.",
              mood,
            },
          ];
      return pickVariant(variants, seed);
    }

    case 'focus-7':
      return vi
        ? {
            title: `Vua Focus ${daysFocus} ngày liên tiếp! 👑`,
            body: 'Mochi đội vương miện lấp lánh luôn rồi! Ghé vào làm thêm 1 phiên nhẹ giữ vững ngôi vương nhé.',
            mood,
          }
        : {
            title: `Focus Royalty: ${daysFocus}-day streak! 👑`,
            body: 'Mochi is rocking the golden crown! Drop in for another crisp session to defend the throne.',
            mood,
          };

    case 'focus-5':
      return vi
        ? {
            title: `Đang cháy máy ${daysFocus} ngày liền! 🔥`,
            body: 'Mắt Mochi bốc lửa rồi đây! Giữ phong độ đỉnh cao này bằng 1 phiên Focus nữa nào.',
            mood,
          }
        : {
            title: `On fire for ${daysFocus} days straight! 🔥`,
            body: "Mochi's eyes are literally blazing! Keep this unstoppable streak rolling.",
            mood,
          };

    case 'focus-3':
      return vi
        ? {
            title: `Chuỗi ${daysFocus} ngày cực ngầu! ⚡`,
            body: 'Mochi lên mode siêu năng lượng rồi! Mở LockIn làm tiếp 1 hiệp nữa cho đã.',
            mood,
          }
        : {
            title: `Charged up: ${daysFocus}-day streak! ⚡`,
            body: 'Mochi is locked in and electrified! Tap to keep the streak surging.',
            mood,
          };

    case 'focus-1':
      return vi
        ? {
            title: 'Khởi động mượt mà rồi đó! ✨',
            body: 'Hôm nay bạn đã có điểm Focus đầu tiên. Làm thêm chút nữa là Mochi vui hết nấc!',
            mood,
          }
        : {
            title: 'Smooth start today! ✨',
            body: 'First Focus session logged! Ready for one more round with Mochi?',
            mood,
          };

    case 'neutral':
    default:
      return pickVariant<MochiNotificationCopy>(
        vi
          ? [
              {
                title: 'Mochi sẵn sàng lên đồ học bài! 🍊',
                body: 'Mở LockIn làm nhẹ 1 phiên Focus 25 phút cho tỉnh táo cả ngày nào!',
                mood,
              },
              {
                title: 'Một phiên nhỏ thôi, được không? 🍊',
                body: '25 phút Focus bây giờ, tối nay bạn sẽ cảm ơn chính mình.',
                mood,
              },
              {
                title: 'Mochi đã pha sẵn ly trà 🍵',
                body: 'Bàn học gọn rồi, chỉ thiếu bạn. Vào Focus một hiệp nhé.',
                mood,
              },
            ]
          : [
              {
                title: 'Mochi is ready to lock in! 🍊',
                body: 'Open LockIn for a crisp 25-minute Focus sprint and kick off your streak!',
                mood,
              },
              {
                title: 'Just one small session? 🍊',
                body: "25 minutes of Focus now, and tonight-you will say thanks.",
                mood,
              },
              {
                title: 'Mochi made you some tea 🍵',
                body: 'The desk is tidy, only you are missing. One Focus round?',
                mood,
              },
            ],
        seed,
      );
  }
}

export function buildMochiTestNotification(opts: {
  mood: AppLogoMood;
  consecutiveFocusDays: number;
  consecutiveMissedDays: number;
  language: AppLanguage;
  timeText: string;
  dueCount: number;
  seed?: number;
  context?: MochiNudgeContext;
}): MochiNotificationCopy {
  const base = buildMochiStreakNotification({
    context: opts.context,
    mood: opts.mood,
    consecutiveFocusDays: opts.consecutiveFocusDays,
    consecutiveMissedDays: opts.consecutiveMissedDays,
    stage: 'watch',
    language: opts.language,
    seed: opts.seed,
  });
  const suffix =
    opts.language === 'en'
      ? ` (${opts.timeText} · ${opts.dueCount} cards due)`
      : ` (${opts.timeText} · ${opts.dueCount} thẻ cần ôn)`;
  return {
    title: base.title,
    body: `${base.body}${suffix}`,
    mood: base.mood,
  };
}
