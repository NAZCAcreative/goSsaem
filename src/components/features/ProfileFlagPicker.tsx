import { UiCopy } from '@/lib/i18n/UiCopy';
import { EyeOff, Flag } from 'lucide-react';
import { type FlagMode } from '@/lib/profile-flag';
import { CountryOptions } from './CountryOptions';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import styles from './ProfileFlagPicker.module.css';

const modes = [
  ['country', '내 국가 국기'],
  ['school', '고쌤 국기'],
  ['hidden', '표시 안 함'],
] as const;

export function ProfileFlagPicker({ name, mode, country, onMode, onCountry, disabled }: {
  name: string; mode: FlagMode; country: string; onMode: (value: FlagMode) => void;
  onCountry: (code: string) => void; disabled: boolean;
}) {
  return <UiCopy><fieldset id="profile-flag" className={styles.picker} disabled={disabled}>
    <legend>국기 공개 설정</legend>
    <div className={styles.preview} aria-live="polite">
      <span>이름표 미리보기</span>
      <strong><ProfileFlag flag={mode === 'country' ? country : mode} symbolOnly /><span translate={name.trim() ? 'no' : undefined}>{name.trim() || '학생'}</span></strong>
    </div>
    <div className={styles.options}>
      {modes.map(([value, label]) => <label key={value}>
        <input type="radio" aria-label={label} name="profile-flag-mode" value={value} checked={value === mode} onChange={() => onMode(value)} />
        <span>{value === 'hidden' ? <EyeOff size={20} aria-hidden /> : value === 'school' || country
          ? <ProfileFlag flag={value === 'school' ? 'school' : country} symbolOnly /> : <Flag size={20} aria-hidden />}
          {label}</span>
      </label>)}
    </div>
    {mode === 'country' && <label className={styles.country}>
      국가·지역
      <select required value={country} onChange={event => onCountry(event.target.value)}>
        <CountryOptions />
      </select>
    </label>}
    <p>{mode === 'country' ? '광장 이름표에 선택한 국기가 닉네임 앞에 표시됩니다.' : mode === 'school'
      ? '닉네임 앞에 고쌤 매듭 마크가 보이며, 내 국가는 비공개입니다.' : '친구들에게 내 이름만 표시됩니다.'}</p>
  </fieldset></UiCopy>;
}
