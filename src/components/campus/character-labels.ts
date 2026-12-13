/** Names shown for each character part, in the reader's language. A part without a name here shows its key. */
type Say = (english: string, korean: string) => string;

export function characterLabels(t: Say): Record<string, Record<string, string>> {
  return {
    // A build is a height and a frame together; the slim frame is the finer, longer one.
    body: { 'cute/m': t('Cute', '귀여움'), 'cute/f': t('Cute slim', '귀여움 슬림'), 'idol/m': t('Tall', '길쭉함'), 'idol/f': t('Tall slim', '길쭉함 슬림') },
    face: { round: t('Round', '둥근'), peach: t('Chubby', '볼살'), soft: t('Soft', '부드러운'), oval: t('Oval', '계란형'), heart: t('Heart', '하트형'), square: t('Square', '각진'),
      slim: t('Slim', '갸름한'), egg: t('Egg', '달걀형'), long: t('Long', '긴 얼굴'), diamond: t('Diamond', '다이아몬드'), vline: t('V-line', '브이라인'), tallRound: t('Tall round', '길쭉 둥근') },
    hair: { bob: t('Bob', '단발'), wave: t('Wavy', '웨이브'), long: t('Long', '긴 머리'), bowl: t('Bowl cut', '바가지'), short: t('Short', '짧은 머리'), curls: t('Curls', '곱슬'),
      pigtails: t('Pigtails', '양갈래'), bun: t('Bun', '똥머리'), ponytail: t('Ponytail', '포니테일'), twinBuns: t('Twin buns', '양쪽 똥머리'), sidePart: t('Side part', '옆가르마'),
      spiky: t('Spiky', '뾰족머리'), comma: t('Comma hair', '쉼표머리'), twoBlock: t('Two-block', '투블록'), wolf: t('Wolf cut', '울프컷'), highPony: t('High ponytail', '하이 포니테일'), braids: t('Braids', '땋은 머리'),
      leafCut: t('Leaf cut', '리프컷'), ivyLeague: t('Ivy League', '아이비리그컷'), frenchCrop: t('French crop', '프렌치 크롭컷'),
      sheerDandy: t('See-through dandy', '시스루 댄디컷'), stageSweep: t('Side-swept quiff', '볼륨 가르마펌'), layeredMullet: t('Layered mullet', '레이어드 멀릿') },
    eyes: { dot: t('Dot', '점눈'), bean: t('Bean', '콩눈'), twinkle: t('Twinkle', '반짝눈'), smile: t('Smiling', '웃는 눈'), round: t('Round', '동그란 눈'), big: t('Big', '큰 눈'),
      sleepy: t('Sleepy', '졸린 눈'), lash: t('Lashes', '속눈썹 눈'), cat: t('Cat', '고양이 눈'), droopy: t('Droopy', '처진 눈'), tiny: t('Small pupil', '작은 눈동자'), oval: t('Tall', '길쭉한 눈'),
      wide: t('Wide', '가로로 긴 눈'), ring: t('Colour only', '색 눈'), jumbo: t('Jumbo', '왕눈'), dewy: t('Dewy', '촉촉 왕눈'), doll: t('Doll', '인형 왕눈'), puppy: t('Puppy', '강아지 왕눈'), starry: t('Starry', '별빛 왕눈') },
    brows: { soft: t('Soft', '순한'), straight: t('Straight', '일자'), arched: t('Arched', '아치'), thick: t('Thick', '두꺼운'), thin: t('Thin', '가는'), bold: t('Bold', '당찬'),
      gentle: t('Gentle', '순둥'), dot: t('Dot', '점 눈썹'), high: t('High', '높은'), long: t('Long', '긴'), bushy: t('Bushy', '숱 많은'), rainbow: t('Rainbow', '무지개'), slit: t('Slit', '스크래치'), none: t('None', '없음') },
    outfit: { lotusHwarot: t('Lotus hwarot', '연화 활옷'), jadeDangui: t('Jade dangui', '비취 당의'), craneDallyeong: t('Twin-crane dallyeong', '쌍학 단령'),
      dobok: t('Taekwondo uniform', '태권도복'), saekdongChima: t('Saekdong skirt set', '색동 치마 설빔'), saekdongBaji: t('Saekdong trouser set', '색동 바지 설빔'),
      pungmul: t('Pungmul drummer', '풍물 상모꾼'), haenyeo: t('Jeju haenyeo', '제주 해녀 물옷'), chwita: t('Chwita musician', '취타수 황철릭'), seungmu: t('Seungmu dancer', '승무 장삼'),
      apothecary: t('Herbal apothecary', '약방 약사'), banquetGisaeng: t('Banquet gisaeng', '연회 기생'), courtConductor: t('Court music director', '궁중 전악'),
      courtMudong: t('Court dance attendant', '궁중 무동'), villageTutor: t('Village schoolmaster', '서당 훈장'), packMerchant: t('Travelling merchant', '장터 보부상'),
      needleworker: t('Needlework artisan', '침선장'), courtPainter: t('Court painter', '도화서 화원'), tavernKeeper: t('Tavern keeper', '주막 주모'), porcelainPotter: t('Porcelain artisan', '백자 사기장'),
      sillaWarrior: t('Silla warrior', '신라 무사'), joseonWarrior: t('Joseon officer', '조선 무사'), gumiho: t('Fox spirit', '구미호'), reaper: t('Afterlife messenger', '저승사자'),
      seonnyeo: t('Heavenly maiden', '선녀'), king: t('King', '왕'), prince: t('Crown prince', '세자'), queen: t('Queen', '왕비'), dopo: t("Scholar's coat", '선비 도포'),
      cropTee: t('Crop tee', '크롭티'), modelTee: t('Fitted tee', '모델핏 티'), idolShort: t('Idol shorts', '아이돌 숏팬츠'), suit: t('Suit', '정장'), leather: t('Leather jacket', '가죽 재킷'),
      sailor: t('Sailor', '세일러'), overalls: t('Overalls', '멜빵바지'), cardigan: t('Cardigan', '가디건'), jersey: t('Jersey', '농구 저지'), modernHanbok: t('Everyday hanbok', '생활한복'),
      oversize: t('Oversized hoodie', '오버핏 후드'), crop: t('Crop top', '크롭탑'), varsity: t('Varsity jacket', '바시티 재킷'), stage: t('Stage outfit', '무대 의상'),
      hanbokSkirt: t('Hanbok skirt', '한복 치마'), hanbokLong: t('Long hanbok', '긴 한복'), hanbokBaji: t('Hanbok trousers', '한복 바지'), hoodie: t('Hoodie', '후드티'), dress: t('Dress', '원피스'),
      uniform: t('School uniform', '교복'), tracksuit: t('Tracksuit', '트레이닝복'), padding: t('Puffer', '패딩') },
    hat: { bokdu: t('Bokdu', '복두'), hwagwan: t('Flower coronet', '화관'), samo: t('Official’s hat', '사모'), beret: t('Beret', '베레모'), cap: t('Cap', '야구모자'), beanie: t('Beanie', '비니'), bucket: t('Bucket hat', '버킷햇'), headphones: t('Headphones', '헤드폰'), gat: t('Gat', '갓'),
      sangmo: t('Sangmo ribbon hat', '채상모'), mulsugeon: t('Diving headscarf', '물수건'), chorip: t('Chorip straw hat', '초립'), gokkal: t('Seungmu hood', '승무 고깔'),
      ikseongwan: t("King's cap", '익선관'), gache: t("Queen's wig", '가체'), sillaHelm: t('Silla helmet', '신라 투구'), jeonrip: t("Officer's hat", '전립'), foxEars: t('Fox ears', '여우 귀'),
      catEars: t('Cat ears', '고양이 귀'), bunnyEars: t('Bunny ears', '토끼 귀'), bearEars: t('Bear ears', '곰 귀'), ribbon: t('Ribbon', '리본'), flowerCrown: t('Flower crown', '꽃 화관'),
      strawHat: t('Straw hat', '밀짚모자'), pompom: t('Pom-pom beanie', '방울 비니'), frog: t('Frog hat', '개구리 모자'), crown: t('Crown', '왕관'), partyHat: t('Party hat', '고깔모자'),
      tigerCap: t('Tiger cap', '호건'), jokduri: t('Jokduri', '족두리'), sprout: t('Sprout', '새싹'), halo: t('Halo', '천사 고리'), witch: t('Witch hat', '마녀 모자'), santa: t('Santa hat', '산타 모자'),
      earmuffs: t('Earmuffs', '귀마개'), sailorCap: t('Sailor cap', '세일러 모자'), strawberry: t('Strawberry hat', '딸기 모자'), duck: t('Duck hat', '오리 모자') },
    glasses: { round: t('Round glasses', '동그란 안경'), sunglasses: t('Sunglasses', '선글라스'), aviator: t('Gold sunglasses', '금테 선글라스') },
    bag: { backpack: t('Backpack', '백팩'), crossbag: t('Cross bag', '크로스백'), sword: t('Sword', '칼') },
  };
}
