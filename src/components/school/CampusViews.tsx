'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BookOpen, ChevronDown, Heart, MapPin, MessageCircle, Smile, Sparkles, Users } from 'lucide-react';
import { campusRooms, type CampusRoom } from '@/lib/campus/rooms';
import type { SchoolStudent } from '@/lib/school-identity';
import { CampusEntranceButton, StudentAvatar, useSchoolLanguage } from './SchoolUI';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { SchoolIdentityBoundary } from './SchoolIdentityBoundary';
import styles from './Workspace.module.css';

export function CampusRoomCard({ room, preview, plazaOpen }: { room: CampusRoom; preview: boolean; plazaOpen: boolean }) {
  const { t } = useSchoolLanguage();
  const title = t(room.name, room.ko);
  return <UiCopy><article className={styles.roomCard}>
    <div className={styles.roomArt}><Image src={room.id === 'plaza' && plazaOpen ? '/campus/illustrations/plaza-postcard.webp' : '/campus/rooms/' + room.id + '.webp'} alt="" fill sizes="(max-width: 600px) 95vw, (max-width: 1180px) 45vw, 320px" /></div>
    <div className={styles.roomBody}>
      <p className={styles.eyebrow}>{t(room.category[0], room.category[1])}</p>
      <h2>{title}</h2><p className={styles.description}>{t(room.description[0], room.description[1])}</p>
      <div className={styles.roomMeta}><span><Users size={15} aria-hidden />{t('Capacity', room.id === 'plaza' && plazaOpen ? '정원' : '예정 정원')} {room.capacity}</span>
        {room.id === 'plaza' && plazaOpen && !preview ? <Link href="/student/campus/plaza" className={styles.textLink}>{t('Enter plaza', '광장 입장')}</Link> : <CampusEntranceButton room={room.id} available={preview} className={styles.textLink} label={t('Preview ' + room.name, room.ko + ' 미리보기')} />}
      </div>
    </div>
  </article></UiCopy>;
}

export function CampusDirectory({ preview, plazaOpen }: { preview: boolean; plazaOpen: boolean }) {
  const { t } = useSchoolLanguage();
  return <UiCopy><main className={styles.sections}>
    <header className={styles.directoryHero}>
      <div><p className={styles.eyebrow}><MapPin size={15} aria-hidden />{t('Campus directory', '학교 공간 안내')}</p>
        <h1>{t('Virtual Campus', '가상 캠퍼스')}</h1>
        <p>{plazaOpen ? t('Meet classmates in Campus Plaza, or explore the illustrations of our other school spaces.', '캠퍼스 광장에서 친구를 만나거나 다른 학교 공간의 그림을 둘러보세요.') : t('Explore six spaces around our school. The capacities below are planned limits for future live rooms.', '학교의 여섯 공간을 둘러보세요. 정원은 향후 실시간 공간을 위해 계획한 인원이에요.')}</p>
        {plazaOpen && <Link href="/student/campus/plaza" prefetch={false} className={styles.pill}><MapPin size={17} aria-hidden />{t('Enter campus', '캠퍼스 입장')}</Link>}
      </div>
      <div className={styles.directoryMap} aria-hidden="true" />
    </header>
    <div className={styles.roomGrid}>{campusRooms.map(room => <CampusRoomCard key={room.id} room={room} preview={preview} plazaOpen={plazaOpen} />)}</div>
  </main></UiCopy>;
}

export function CampusPreview({ room, student, profileError }: { room: CampusRoom; student: SchoolStudent | null; profileError: boolean }) {
  const { t, lang } = useSchoolLanguage();
  const router = useRouter();
  const title = t(room.name, room.ko);
  const art = room.id === 'plaza' ? '/campus/maps/plaza.webp' : '/campus/rooms/' + room.id + '.webp';
  return <UiCopy><main className={styles.preview}>
      <header className={styles.previewHead}>
        <div><p className={styles.eyebrow}>{t('Development preview', '개발 프리뷰')}</p><h1>{title}</h1></div>
        {room.id === 'plaza' && <Link className={styles.pill} href="/student/campus/plaza" prefetch={false}>{t('Enter campus', '캠퍼스 입장')}</Link>}
        <Link className={styles.outline} href="/student/campus"><ArrowLeft size={16} aria-hidden />{t('Leave campus', '캠퍼스 나가기')}</Link>
      </header>
      <div className={styles.previewLayout}>
        <div className={styles.previewLeft}>
          <figure className={styles.stage}>
            <Image src={art} alt={t('Illustration of ' + room.name, room.ko + ' 공간 일러스트')} fill sizes="(max-width: 850px) 100vw, 72vw" priority />
            {room.id === 'plaza' && <Image className={styles.stageMascot} src="/campus/characters/mascot.webp" width={90} height={90} alt={t('School mascot', '학교 마스코트')} />}
            <figcaption><MapPin size={15} aria-hidden />{title}</figcaption>
          </figure>
          <section className={styles.helper}>
            <BookOpen aria-hidden size={22} /><div><h2>{t('Korean practice', '한국어 학습 도우미')}</h2>
              <p lang="ko" translate="no">{room.phrase[0]}</p><details key={room.id}><summary>{t('Show meaning', '뜻 보기')}<ChevronDown aria-hidden size={14} /></summary><p lang="en">{room.phrase[1]}</p></details>
            </div>
          </section>
        </div>
        <aside className={styles.previewAside} aria-label={t('Campus tools', '캠퍼스 도구')}>
          <section className={styles.tool}><h2>{t('Student profile', '학생 프로필')}</h2>
            {student ? <SchoolIdentityBoundary owner={student.id}><div className={styles.profile}><StudentAvatar name={student.name} imageUrl={student.avatarUrl} /><span translate="no">{student.name}</span><ProfileFlag flag={student.displayFlag} locale={lang} /></div></SchoolIdentityBoundary>
              : profileError ? <div role="alert"><p>{t('Your profile could not be loaded.', '프로필을 불러오지 못했어요.')}</p><button type="button" className={styles.textLink} onClick={() => router.refresh()}>{t('Try again', '다시 확인')}</button></div>
              : <p>{t('Browsing as a visitor.', '방문자로 둘러보는 중이에요.')}</p>}
          </section>
          <section className={styles.tool}><h2><Users size={17} aria-hidden />{t('People in this space', '이 공간의 접속자')}</h2><p>{room.id === 'plaza' ? t('Enter Campus Plaza to see who is here.', '광장에 입장하면 접속한 학생을 볼 수 있어요.') : t('Live presence will be available when rooms open.', '실제 접속자 목록은 실시간 공간이 열리면 표시돼요.')}</p></section>
          <section className={styles.tool}><h2><MessageCircle size={17} aria-hidden />{t('Group chat', '그룹 채팅')}</h2><p>{room.id === 'plaza' ? t('Say hello in Korean from the plaza chat.', '광장 채팅에서 한국어로 인사를 건네세요.') : t('Group messaging is planned for a later phase.', '단체 메시지는 후속 단계에서 열려요.')}</p></section>
          {room.id === 'plaza' ? <section className={styles.tool}><h2>{t('Expressions', '감정 표현')}</h2><p>{t('Wave, bow or dance with your avatar in the plaza.', '광장에서 손을 흔들고, 고개 숙여 인사하거나 춤출 수 있어요.')}</p></section> :
          <section className={styles.tool}><h2>{t('Expressions', '감정 표현')}</h2><div className={styles.emotes}>
            {[{ icon: Smile, name: t('Smile', '미소') }, { icon: Heart, name: t('Heart', '하트') }, { icon: Sparkles, name: t('Celebrate', '축하') }].map(({ icon: Icon, name }) =>
              <button key={name} disabled type="button" aria-label={name}><Icon size={19} aria-hidden /></button>)}
          </div><p>{t('Available with campus characters in a later phase.', '캐릭터 감정 표현은 후속 단계에서 열려요.')}</p></section>}
        </aside>
      </div>
  </main></UiCopy>;
}
