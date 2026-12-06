/**
 * Bilingual voice scripts for Ôn Tập (Vietnamese & English).
 *
 * Each line has a stable `id`: pre-generated offline clips live in `public/voice/<id>.mp3`
 * (generated via `node scripts/generate-voice.mjs`). Lines omit dynamic numbers so they
 * work 100% offline with zero network dependency in Electron.
 *
 * Tone: warm, calm, encouraging, never scolding.
 */
import type { AppLanguage } from '../types';

export type VoiceCategory =
  | 'chest_reward' | 'streak_warning' | 'pause_warning' | 'rank_reward'
  | 'phone'
  | 'away'
  | 'looking_away'
  | 'drowsy'
  | 'posture'
  | 'auto_pause'
  | 'warning_strong'
  | 'session_kickoff'
  | 'focus_complete'
  | 'focus_perfect'
  | 'card_mastered'
  | 'review_combo'
  | 'goal'
  | 'all_done'
  | 'break_end'
  | 'gesture_exit'
  | 'test';

export interface VoiceLine {
  id: string;
  text: string;
}

export const VOICE_SCRIPTS: Record<VoiceCategory, VoiceLine[]> = {
  chest_reward:[{id:'vi-chest_reward',text:'Quà của bạn đây! Mở ra xem nào.'}],
  streak_warning:[{id:'vi-streak_warning',text:'Mochi sắp thành ma rồi! Năm phút cứu chuỗi nhé?'}],
  pause_warning:[{id:'vi-pause_warning',text:'Tạm dừng nhé. Mochi đợi bạn quay lại.'}],
  rank_reward:[{id:'vi-rank_reward',text:'Lên hạng rồi! Công sức của bạn xứng đáng lắm.'}],
  phone: [
    { id: 'phone-1', text: 'Mình thấy bạn đang cầm điện thoại. Đặt nó xuống một chút, rồi quay lại bài nhé.' },
    { id: 'phone-2', text: 'Điện thoại có thể đợi được. Phiên tập trung của bạn thì đang chạy đó.' },
    { id: 'phone-3', text: 'Úp điện thoại xuống bàn đi bạn, mình cùng làm tiếp nào.' },
    { id: 'phone-4', text: 'Tin nhắn để sau nhé. Bạn đang làm rất tốt, đừng để bị kéo đi mất.' },
    { id: 'phone-5', text: 'Nhắc nhẹ thôi: cất điện thoại đi, chỉ còn một chút nữa là xong phiên rồi.' },
    { id: 'phone-6', text: 'Để điện thoại xa tầm tay một chút, bạn sẽ thấy tập trung dễ hơn nhiều đó.' },
  ],
  away: [
    { id: 'away-1', text: 'Bạn ơi, phiên tập trung vẫn đang chạy. Quay lại bàn học khi sẵn sàng nhé.' },
    { id: 'away-2', text: 'Mình vẫn đang giữ chỗ cho bạn. Về bàn tiếp tục nào.' },
    { id: 'away-3', text: 'Đồng hồ vẫn đang đếm đó. Quay lại thôi, mình làm nốt phần còn lại.' },
    { id: 'away-4', text: 'Nghỉ chân xong rồi thì về chỗ ngồi nhé, bài đang đợi bạn.' },
    { id: 'away-5', text: 'Hình như bạn đã rời bàn khá lâu. Khi quay lại, mình tiếp tục ngay nhé.' },
  ],
  looking_away: [
    { id: 'look-1', text: 'Quay lại màn hình một chút nhé, bạn đang làm dở đó.' },
    { id: 'look-2', text: 'Tâm trí đi dạo hơi xa rồi. Hít một hơi, rồi quay lại việc chính nào.' },
    { id: 'look-3', text: 'Nhắc nhẹ thôi: mình đang trong phiên tập trung đó bạn.' },
    { id: 'look-4', text: 'Kéo sự chú ý về lại đây nhé. Từng chút một là được.' },
    { id: 'look-5', text: 'Bạn có vẻ đang bị phân tâm. Thử đọc lại dòng cuối cùng để bắt nhịp lại nhé.' },
  ],
  drowsy: [
    { id: 'drowsy-1', text: 'Hình như bạn hơi buồn ngủ rồi. Đứng dậy vươn vai một chút cho tỉnh nhé.' },
    { id: 'drowsy-2', text: 'Mắt bạn có vẻ nặng rồi đó. Uống một ngụm nước, hít thở sâu vài lần nhé.' },
    { id: 'drowsy-3', text: 'Bạn đang gật gù rồi kìa. Rửa mặt một chút sẽ tỉnh táo hơn đó.' },
    { id: 'drowsy-4', text: 'Cơ thể đang xin nghỉ đó bạn. Nếu mệt quá, tạm dừng và chợp mắt mười lăm phút cũng được.' },
    { id: 'drowsy-5', text: 'Thử nhìn ra xa một chút, chớp mắt vài lần và xoay nhẹ cổ nhé.' },
    { id: 'drowsy-6', text: 'Ngồi thẳng lưng lên, hít sâu một hơi thật dài nào. Mình cùng tỉnh lại nhé.' },
  ],
  posture: [
    { id: 'posture-1', text: 'Nhắc nhẹ tư thế: ngồi thẳng lưng và thả lỏng vai một chút nhé.' },
    { id: 'posture-2', text: 'Bạn đang hơi cúi gần màn hình rồi. Ngồi lùi lại một chút cho đỡ mỏi cổ nhé.' },
    { id: 'posture-3', text: 'Chỉnh lại dáng ngồi nào: mở nhẹ vai, giữ lưng thẳng và hít thở đều nhé.' },
    { id: 'posture-4', text: 'Giữ tư thế thoải mái, thẳng lưng sẽ giúp bạn tập trung lâu hơn mà không đau mỏi.' },
  ],
  auto_pause: [
    { id: 'pause-1', text: 'Bạn rời bàn khá lâu nên mình đã tạm dừng đồng hồ. Khi quay lại, bấm tiếp tục nhé.' },
    { id: 'pause-2', text: 'Mình đã tạm dừng phiên để giữ thời gian tập trung chính xác. Hẹn gặp lại bạn.' },
  ],
  warning_strong: [
    { id: 'strong-1', text: 'Dừng lại đã. Bạn đang bị phân tâm, hãy quay lại và giữ nút để cam kết tập trung nhé.' },
    { id: 'strong-2', text: 'Đây là lần nhắc thứ hai rồi đó. Quay lại ngay và xác nhận để tiếp tục phiên nhé.' },
    { id: 'strong-3', text: 'Cảnh báo vẫn đang chờ bạn. Quay lại tập trung ngay bây giờ nào.' },
    { id: 'strong-4', text: 'Đừng bỏ qua cảnh báo này nhé. Giữ nút để cam kết quay lại làm bài.' },
  ],
  session_kickoff: [
    { id: 'kickoff-1', text: 'Bắt đầu phiên tập trung nào. Hít một hơi thật nhẹ và làm từng bước nhé.' },
    { id: 'kickoff-2', text: 'Đồng hồ đã chạy rồi. Gác mọi thứ xung quanh lại, mình cùng tập trung nhé.' },
    { id: 'kickoff-3', text: 'Sẵn sàng vào nhịp sâu nào. Chúc bạn một phiên học thật hiệu quả.' },
  ],
  focus_complete: [
    { id: 'praise-1', text: 'Tuyệt vời! Bạn vừa hoàn thành một phiên tập trung trọn vẹn.' },
    { id: 'praise-2', text: 'Xuất sắc! Thêm một phiên nữa vào thành tích của bạn rồi.' },
    { id: 'praise-3', text: 'Giỏi quá! Sự kiên trì của bạn đang được đền đáp đó.' },
    { id: 'praise-4', text: 'Làm tốt lắm! Giờ thì nghỉ ngơi một chút, bạn xứng đáng mà.' },
    { id: 'praise-5', text: 'Hoàn thành rồi! Mỗi phiên như thế này là một bước tiến thật sự.' },
    { id: 'praise-6', text: 'Bạn đã giữ được sự tập trung suốt cả phiên. Rất đáng tự hào!' },
    { id: 'praise-7', text: 'Chúc mừng nhé! Não bộ của bạn vừa có một buổi tập luyện tuyệt vời.' },
    { id: 'praise-8', text: 'Quá đỉnh! Cứ giữ nhịp này, mục tiêu hôm nay sẽ trong tầm tay.' },
    { id: 'praise-9', text: 'Một phiên nữa hoàn thành xuất sắc. Đứng dậy, vươn vai và uống chút nước nhé.' },
    { id: 'praise-10', text: 'Bạn làm được rồi! Kỷ luật hôm nay là thành công của ngày mai.' },
    { id: 'praise-11', text: 'Tuyệt cú mèo! Bạn vừa chiến thắng sự xao nhãng thêm một lần nữa.' },
    { id: 'praise-12', text: 'Rất tốt! Từng phiên nhỏ cộng lại sẽ thành kết quả lớn.' },
    { id: 'praise-13', text: 'Hoàn hảo! Hãy tự thưởng cho mình vài phút thư giãn nhé.' },
    { id: 'praise-14', text: 'Bạn thật bền bỉ! Phiên tập trung này đã được ghi lại rồi đó.' },
    { id: 'praise-15', text: 'Làm tốt lắm bạn ơi! Nghỉ ngơi đúng lúc cũng là một phần của học tập hiệu quả.' },
    { id: 'praise-16', text: 'Chúc mừng! Bạn đang xây dựng một thói quen tập trung thật đáng nể.' },
  ],
  focus_perfect: [
    { id: 'perfect-1', text: 'Đỉnh cao thật sự! Một phiên tập trung sâu gần như tuyệt đối và không hề chạm vào điện thoại.' },
    { id: 'perfect-2', text: 'Hoàn hảo không tì vết! Bạn giữ sự tập trung trọn vẹn và nói không với điện thoại suốt cả phiên.' },
    { id: 'perfect-3', text: 'Quá ấn tượng! Độ tập trung siêu cao, không một lần xao nhãng vì điện thoại. Rất đáng tự hào!' },
    { id: 'perfect-4', text: 'Xuất sắc tuyệt đối! Phiên tập trung sâu chất lượng vàng — bạn làm chủ sự chú ý quá giỏi.' },
  ],
  card_mastered: [
    { id: 'mastered-1', text: 'Chúc mừng! Thêm một thẻ nữa đã chính thức tốt nghiệp sang Đã thuộc.' },
    { id: 'mastered-2', text: 'Tuyệt vời! Kiến thức này đã nằm gọn trong trí nhớ dài hạn của bạn rồi.' },
    { id: 'mastered-3', text: 'Quá giỏi! Bạn vừa chinh phục trọn vẹn thêm một thẻ kiến thức nữa.' },
  ],
  review_combo: [
    { id: 'combo-1', text: 'Năm thẻ nhớ liên tiếp! Nhịp ôn tập của bạn đang cực kỳ mượt mà luôn.' },
    { id: 'combo-2', text: 'Chuỗi năm thẻ chuẩn xác! Trí nhớ của bạn hôm nay bén thật sự đó.' },
    { id: 'combo-3', text: 'Tuyệt vời, năm thẻ liền đều nhớ rõ! Giữ vững phong độ này nhé.' },
  ],
  goal: [
    { id: 'goal-1', text: 'Chúc mừng! Bạn đã đạt mục tiêu tập trung của hôm nay. Thật tuyệt vời!' },
    { id: 'goal-2', text: 'Mục tiêu hôm nay đã hoàn thành! Bạn nên tự hào về bản thân đấy.' },
    { id: 'goal-3', text: 'Quá xuất sắc! Một ngày tập trung trọn vẹn. Giữ vững phong độ nhé.' },
    { id: 'goal-4', text: 'Bạn đã cán đích mục tiêu hôm nay rồi. Nghỉ ngơi thật thoải mái nhé!' },
  ],
  all_done: [
    { id: 'alldone-1', text: 'Hoàn thành toàn bộ thẻ hôm nay rồi! Bạn làm việc thật gọn gàng.' },
    { id: 'alldone-2', text: 'Tuyệt vời! Hôm nay không còn thẻ nào dang dở nữa. Nghỉ ngơi nhé.' },
    { id: 'alldone-3', text: 'Xuất sắc! Bạn đã xử lý xong hết mục Hôm nay rồi đó.' },
  ],
  break_end: [
    { id: 'break-1', text: 'Hết giờ nghỉ rồi. Sẵn sàng cho phiên tiếp theo chưa nào?' },
    { id: 'break-2', text: 'Nạp năng lượng xong rồi, mình quay lại làm tiếp nhé.' },
    { id: 'break-3', text: 'Giờ nghỉ đã kết thúc. Bắt đầu phiên mới khi bạn sẵn sàng nhé.' },
  ],
  gesture_exit: [
    { id: 'exit-1', text: 'Đã kết thúc chế độ tập trung. Hẹn gặp lại bạn nhé.' },
    { id: 'exit-2', text: 'Đã đóng chế độ tập trung. Bạn đã làm tốt lắm.' },
  ],
  test: [{ id: 'test-1', text: 'Xin chào, mình là trợ lý tập trung của Ôn Tập. Giọng nói đang hoạt động tốt.' }],
};

export const VOICE_SCRIPTS_EN: Record<VoiceCategory, VoiceLine[]> = {
  chest_reward:[{id:'en-chest_reward',text:'Your prize is here! Let’s take a look.'}],
  streak_warning:[{id:'en-streak_warning',text:'Mochi is turning into a ghost! Five minutes for the streak?'}],
  pause_warning:[{id:'en-pause_warning',text:'Taking a pause? Mochi will wait right here.'}],
  rank_reward:[{id:'en-rank_reward',text:'Rank up! You earned this one.'}],
  phone: [
    { id: 'en-phone-1', text: 'Looks like you picked up your phone. Set it aside for a moment and come back to your task.' },
    { id: 'en-phone-2', text: 'Your phone can wait a few minutes. Your focus session is still running.' },
    { id: 'en-phone-3', text: 'Place your phone face down on the desk, and let’s keep going together.' },
    { id: 'en-phone-4', text: 'Messages can wait until your break. You’re doing great—stay with it.' },
    { id: 'en-phone-5', text: 'Gentle reminder to put your phone away. You’re almost through this session.' },
  ],
  away: [
    { id: 'en-away-1', text: 'Hey there, your focus timer is still running. Come back to your desk whenever you’re ready.' },
    { id: 'en-away-2', text: 'Still holding your spot here. Let’s jump back in when you return.' },
    { id: 'en-away-3', text: 'The clock is still ticking. Come on back and finish strong.' },
    { id: 'en-away-4', text: 'Looks like you stepped away for a bit. Ready to pick up where you left off?' },
  ],
  looking_away: [
    { id: 'en-look-1', text: 'Bring your eyes back to the screen for a moment—you’re right in the middle of it.' },
    { id: 'en-look-2', text: 'Mind wandering a little? Take a quick breath and return to your main task.' },
    { id: 'en-look-3', text: 'Gentle nudge: you’re currently in a focus session.' },
    { id: 'en-look-4', text: 'Let’s pull your attention back here, one small step at a time.' },
  ],
  drowsy: [
    { id: 'en-drowsy-1', text: 'You look a little sleepy. Stand up and take a quick stretch to wake up.' },
    { id: 'en-drowsy-2', text: 'Your eyelids look heavy. Grab a sip of water and take a few deep breaths.' },
    { id: 'en-drowsy-3', text: 'Catching a few head nods there. A quick splash of water can really refresh you.' },
    { id: 'en-drowsy-4', text: 'Your body might be asking for rest. It’s okay to pause for a short power nap.' },
    { id: 'en-drowsy-5', text: 'Sit up tall, look into the distance for a few seconds, and roll your shoulders.' },
  ],
  posture: [
    { id: 'en-posture-1', text: 'Gentle posture check — sit tall and relax your shoulders.' },
    { id: 'en-posture-2', text: 'You’re leaning a bit close to the screen. Ease back and give your neck some room.' },
    { id: 'en-posture-3', text: 'Quick posture reset: straighten your back, drop your shoulders, and breathe easy.' },
    { id: 'en-posture-4', text: 'Sitting comfortably upright helps you stay focused longer without strain.' },
  ],
  auto_pause: [
    { id: 'en-pause-1', text: 'You’ve been away for a while, so I paused the timer. Hit resume whenever you’re back.' },
    { id: 'en-pause-2', text: 'I paused your focus session to keep your time log accurate. See you soon.' },
  ],
  warning_strong: [
    { id: 'en-strong-1', text: 'Stop for a moment. You’re distracted. Come back and hold the button to recommit.' },
    { id: 'en-strong-2', text: 'That’s the second reminder. Get back to your task and confirm to continue.' },
    { id: 'en-strong-3', text: 'This warning is still waiting for you. Refocus right now.' },
  ],
  session_kickoff: [
    { id: 'en-kickoff-1', text: 'Let’s begin your focus session. Take a calm breath and dive in.' },
    { id: 'en-kickoff-2', text: 'Timer is rolling. Set distractions aside and enjoy some clear deep work.' },
    { id: 'en-kickoff-3', text: 'Ready to settle into flow. Have a calm, productive session.' },
  ],
  focus_complete: [
    { id: 'en-praise-1', text: 'Awesome work! You just completed a full focus session.' },
    { id: 'en-praise-2', text: 'Well done! Another solid session added to your progress today.' },
    { id: 'en-praise-3', text: 'Fantastic job! Your consistency is really paying off.' },
    { id: 'en-praise-4', text: 'Nice focus! Take a well-earned break to recharge.' },
    { id: 'en-praise-5', text: 'Session complete! Every focused block like this is real momentum.' },
    { id: 'en-praise-6', text: 'You stayed locked in all the way through. Be proud of that!' },
    { id: 'en-praise-7', text: 'Bravo! Your brain just got a great deep-work workout.' },
    { id: 'en-praise-8', text: 'Way to go! Keep this rhythm and today’s goal is easily within reach.' },
    { id: 'en-praise-9', text: 'Another session nailed. Stand up, stretch, and grab some water.' },
    { id: 'en-praise-10', text: 'You did it! Small disciplined sessions build remarkable results.' },
    { id: 'en-praise-11', text: 'Brilliant! You beat distraction once again.' },
    { id: 'en-praise-12', text: 'Great finish! Resting on time is part of learning effectively.' },
  ],
  focus_perfect: [
    { id: 'en-perfect-1', text: 'Flawless deep focus! Virtually distraction-free and zero phone touches the entire session.' },
    { id: 'en-perfect-2', text: 'Pure focus mastery! You stayed completely locked in and never reached for your phone.' },
    { id: 'en-perfect-3', text: 'Incredible discipline! Top-tier deep work with zero phone interruptions—be proud of that.' },
    { id: 'en-perfect-4', text: 'Gold-standard focus session! Calm, steady, and totally phone-free from start to finish.' },
  ],
  card_mastered: [
    { id: 'en-mastered-1', text: 'Congratulations! Another card has officially graduated to Mastered.' },
    { id: 'en-mastered-2', text: 'Awesome milestone! That topic is solidly locked into your long-term memory.' },
    { id: 'en-mastered-3', text: 'Well earned! You just mastered another card on your board.' },
  ],
  review_combo: [
    { id: 'en-combo-1', text: 'Five in a row! Your recall rhythm is super sharp right now.' },
    { id: 'en-combo-2', text: 'Five-card streak! Your memory is firing on all cylinders today.' },
    { id: 'en-combo-3', text: 'Nice combo—five solid recalls back to back! Keep that momentum going.' },
  ],
  goal: [
    { id: 'en-goal-1', text: 'Congratulations! You reached your daily focus goal. Truly awesome!' },
    { id: 'en-goal-2', text: 'Daily goal complete! You should be really proud of yourself today.' },
    { id: 'en-goal-3', text: 'Outstanding! A full day of focused work—keep that streak alive.' },
    { id: 'en-goal-4', text: 'You crossed the finish line for today’s goal. Enjoy your rest!' },
  ],
  all_done: [
    { id: 'en-alldone-1', text: 'All of today’s cards are done! Clean, crisp work.' },
    { id: 'en-alldone-2', text: 'Amazing! Nothing left in Today’s list—time to relax.' },
    { id: 'en-alldone-3', text: 'Every single review for today is complete. Well done!' },
  ],
  break_end: [
    { id: 'en-break-1', text: 'Break time is over. Ready for the next focus session?' },
    { id: 'en-break-2', text: 'Recharged and ready—let’s jump back into it.' },
    { id: 'en-break-3', text: 'Your break has wrapped up. Start a fresh session whenever you’re ready.' },
  ],
  gesture_exit: [
    { id: 'en-exit-1', text: 'Focus mode closed. See you next session.' },
    { id: 'en-exit-2', text: 'Exited focus mode. Great work today.' },
  ],
  test: [{ id: 'en-test-1', text: 'Hello, I am your Ôn Tập focus assistant. English voice is working great.' }],
};

export const VOICE_SCRIPTS_BY_LANG: Record<AppLanguage, Record<VoiceCategory, VoiceLine[]>> = {
  vi: VOICE_SCRIPTS,
  en: VOICE_SCRIPTS_EN,
};

export function getVoiceScripts(lang: AppLanguage): Record<VoiceCategory, VoiceLine[]> {
  return VOICE_SCRIPTS_BY_LANG[lang] ?? VOICE_SCRIPTS;
}

/** Map distraction reason → voice category. */
export const REASON_VOICE: Record<'phone' | 'away' | 'looking_away', VoiceCategory> = {
  phone: 'phone',
  away: 'away',
  looking_away: 'looking_away',
};

/**
 * Picks a random line from `lines`, never repeating `lastId` when there is more than one choice.
 * `rand` is injectable for deterministic tests.
 */
export function pickVoiceLine(
  lines: readonly VoiceLine[],
  lastId: string | null,
  rand: () => number = Math.random
): VoiceLine {
  if (lines.length === 0) throw new Error('No voice lines');
  if (lines.length === 1) return lines[0];
  const pool = lastId ? lines.filter((l) => l.id !== lastId) : lines;
  const idx = Math.min(pool.length - 1, Math.floor(rand() * pool.length));
  return pool[idx];
}

export function allVoiceLines(lang?: AppLanguage): VoiceLine[] {
  if (lang) {
    return Object.values(getVoiceScripts(lang)).flat();
  }
  return [...Object.values(VOICE_SCRIPTS).flat(), ...Object.values(VOICE_SCRIPTS_EN).flat()];
}
