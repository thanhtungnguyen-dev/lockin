import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Grab, Hand } from 'lucide-react';
import type { AppLanguage } from '../types';

interface Rule {
  key: string;
  icon: ReactNode;
  title: string;
  detail: string;
}

export function gestureRules(lang: AppLanguage): Rule[] {
  const en = lang === 'en';
  return [
    {
      key: 'forward',
      icon: (
        <span className="gesture-rule-art" aria-hidden="true">
          <Hand size={16} strokeWidth={2} />
          <ArrowRight size={15} strokeWidth={2.4} />
        </span>
      ),
      title: en ? 'Move hand to the right' : 'Đưa tay sang phải',
      detail: en ? 'Go forward to the next screen' : 'Tiến tới màn hình kế tiếp',
    },
    {
      key: 'back',
      icon: (
        <span className="gesture-rule-art" aria-hidden="true">
          <ArrowLeft size={15} strokeWidth={2.4} />
          <Hand size={16} strokeWidth={2} />
        </span>
      ),
      title: en ? 'Move hand to the left' : 'Đưa tay sang trái',
      detail: en ? 'Go back to the previous screen' : 'Lùi lại màn hình trước',
    },
    {
      key: 'exit',
      icon: (
        <span className="gesture-rule-art" aria-hidden="true">
          <Hand size={16} strokeWidth={2} />
          <span className="gesture-rule-arrow">→</span>
          <Grab size={16} strokeWidth={2} />
        </span>
      ),
      title: en ? 'Raise open palm, hold, then make a fist' : 'Giơ bàn tay mở, giữ yên rồi nắm lại',
      detail: en ? 'End the Focus session' : 'Kết thúc phiên Focus',
    },
  ];
}

export function gestureTips(lang: AppLanguage): string {
  return lang === 'en'
    ? 'Either hand works. Make a quick wave at chest-to-face height, about a third of the camera view wide. Bringing your hand back is ignored.'
    : 'Tay nào cũng được. Phẩy nhanh ngang ngực–mặt, quãng chừng 1/3 khung hình camera. Đưa tay về chỗ cũ sẽ không bị tính.';
}

/** Static list (Settings page). */
