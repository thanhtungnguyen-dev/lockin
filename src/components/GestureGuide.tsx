import type { AppLanguage } from '../types';
import { gestureRules } from './gesture-rules';

export function GestureRuleList({ language }: { language: AppLanguage }) {
  return (
    <ul className="gesture-rule-list">
      {gestureRules(language).map((r) => (
        <li key={r.key} className="gesture-rule">
          {r.icon}
          <span className="gesture-rule-text">
            <strong>{r.title}</strong>
            <span>{r.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
