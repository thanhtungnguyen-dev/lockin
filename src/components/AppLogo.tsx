import { getAppLogoAssetUrl, type AppLogoMood } from '../lib/app-logo-mood';

interface AppLogoProps {
  size?: number;
  className?: string;
  title?: string;
  mood?: AppLogoMood;
}

export function AppLogo({ size = 24, className = '', title, mood = 'neutral' }: AppLogoProps) {
  return (
    <img
      src={getAppLogoAssetUrl(mood)}
      width={size}
      height={size}
      alt={title ?? ''}
      title={title}
      className={className}
      draggable={false}
      decoding="async"
      aria-hidden={title ? undefined : true}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block' }}
    />
  );
}
