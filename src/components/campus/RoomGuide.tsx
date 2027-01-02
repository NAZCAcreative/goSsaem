'use client';

import { useState, type ReactNode } from 'react';
import { BookHeart, CircleHelp, Home, Mail, Maximize2, Move, Presentation, Shirt, UserRound, Waves } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { SheetDialog } from './CampusLessonCall';
import world from './CampusWorld.module.css';
import styles from './RoomGuide.module.css';

/**
 * The question mark at the top of a room: a sheet that says what each button does and how to move one's character.
 * It lists only what this room shows: one's own room has more buttons than a friend's.
 */
export function RoomGuide({ mine, closer, classroom, className, caption }: {
  /** A word shown under the picture where the button has no room for its name. */ caption?: string;
  /** One's own room, or a friend's. */ mine: boolean;
  /** Whether this screen has the near and whole views (a phone). */ closer: boolean;
  /** Whether the room was reached from a classroom. */ classroom?: boolean; className?: string;
}) {
  const { t } = useSchoolLanguage();
  const [open, setOpen] = useState(false);
  const buttons: [ReactNode, string, string][] = [
    ...(closer ? [[<Maximize2 key="i" size={18} aria-hidden />, t('Whole room / closer', '방 전체 보기 · 가까이 보기'), t('Switches between seeing the whole room and a close view that follows your character.', '방 전체를 보거나, 캐릭터를 따라가는 가까운 화면으로 바꿔요.')] as [ReactNode, string, string]] : []),
    ...(mine ? [
      ...(classroom ? [[<Presentation key="i" size={18} aria-hidden />, t('To the classroom', '교실로 가기'), t('Goes to your lesson’s classroom. With several lessons you choose which one.', '내 수업의 교실로 가요. 수업이 여러 개면 어느 교실로 갈지 골라요.')] as [ReactNode, string, string]] : []),
      [<Move key="i" size={18} aria-hidden />, t('Arrange', '배치 바꾸기'), t('Move and turn the furniture, and make the rug larger or smaller. Save when you are done.', '가구를 옮기고 돌리고, 러그 크기를 바꿔요. 다 되면 저장해요.')],
      [<Shirt key="i" size={18} aria-hidden />, t('Dress up', '아바타 꾸미기'), t('Change your character’s hair, face and clothes.', '캐릭터의 머리, 얼굴, 옷을 바꿔요.')],
      [<UserRound key="i" size={18} aria-hidden />, t('My things', '내 정보·기록'), t('Your lesson record, profile, coupons and settings.', '수업 기록, 내 정보, 쿠폰, 설정으로 가요.')],
      [<Mail key="i" size={18} aria-hidden />, t('Letter box', '편지함'), t('The red letter box at the edge of the room. Letters from your teachers arrive here, and only you can read them.', '방 끝의 빨간 우체통이에요. 선생님이 보낸 편지가 도착하고, 나만 읽을 수 있어요.')],
    ] as [ReactNode, string, string][] : [
      [<Home key="i" size={18} aria-hidden />, t('My Dorm', '기숙사로'), t('Goes back to your own room.', '기숙사로 돌아가요.')],
    ] as [ReactNode, string, string][]),
    [<UserRound key="p" size={18} aria-hidden />, t('Profile photo', '프로필 사진'), t('Opens the profile: a few words, hobbies, and today’s and all visits.', '소개, 취미, 오늘·전체 방문 수가 담긴 프로필을 열어요.')],
    [<Waves key="i" size={18} aria-hidden />, t('FRIEND WAVE', '파도타기'), t('Hops to the rooms of classmates and of friends who came by.', '같은 반 친구나 다녀간 친구의 방으로 건너가요.')],
    [<BookHeart key="i" size={18} aria-hidden />, t('Guestbook', '방명록'), t('The board at the bottom. Type a line and press Leave; drag down to read more.', '아래쪽 게시판이에요. 한 줄 적고 남기기를 누르고, 아래로 끌면 더 볼 수 있어요.')],
  ];
  const moves: [string, string][] = [
    [t('Press the floor', '바닥 누르기'), t('Your character walks there.', '캐릭터가 그곳으로 걸어가요.')],
    [t('Arrow keys', '방향키'), t('Walk with the keyboard.', '키보드로 걸어요.')],
    [t('Press a cushion', '방석 누르기'), t('Sit down on it. Press “Get up” to stand.', '그 방석에 앉아요. “일어나기”를 누르면 일어나요.')],
    ['C', t('Sit down on the nearest cushion, or get up.', '가까운 방석에 앉거나 일어나요.')],
    ['1 · 2 · 3', t('Wave, bow and dance.', '인사하기, 절하기, 춤추기.')],
    ...(mine ? [[t('Press your character', '내 캐릭터 누르기'), t('Wave hello.', '손을 흔들어 인사해요.')] as [string, string]] : []),
  ];
  const title = t('How this room works', '방 사용법');
  return <>
    <button type="button" className={world.back + (className ? ' ' + className : '')} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={title} title={title} data-cap={caption} data-room-guide=""><CircleHelp size={17} aria-hidden /></button>
    {open && <SheetDialog title={title} onClose={() => setOpen(false)}>
      <div className={styles.guide} data-room-guide-sheet="">
        <section aria-labelledby="room-guide-moves">
          <h4 id="room-guide-moves">{t('Moving your character', '캐릭터 움직이기')}</h4>
          <dl className={styles.moves}>{moves.map(([key, what]) => <div key={key}><dt>{key}</dt><dd>{what}</dd></div>)}</dl>
        </section>
        <section aria-labelledby="room-guide-buttons">
          <h4 id="room-guide-buttons">{t('What the buttons do', '버튼 설명')}</h4>
          <ul className={styles.buttons}>{buttons.map(([icon, name, what]) => <li key={name}><i aria-hidden="true">{icon}</i><span><b>{name}</b><small>{what}</small></span></li>)}</ul>
        </section>
      </div>
    </SheetDialog>}
  </>;
}
