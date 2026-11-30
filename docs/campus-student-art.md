# 광장 아바타

광장과 옷장은 하나, 켄, 고양이 미소, 토끼 보미의 같은 3D 모델을 사용한다. 모델의 기본 모습을 바꾼 뒤 `node scripts/render-plaza-posters.cjs`를 실행하면 첫 화면에 쓰이는 투명 WebP 네 장을 갱신할 수 있다. [캐릭터와 의상 모델](../src/components/campus/avatar-student.ts) · [색상과 착장 저장 형식](../src/lib/campus/plaza-avatar.ts)

현재 기본 플레이어는 금발과 올리브 매듭 베레모, 하늘색 바시티 재킷을 입은 봄 캠퍼스 학생이다. 광장과 초상화, 옷장에서 같은 부품을 조합한다. [봄 학생의 3D 모델](../src/components/campus/avatar-spring.ts) · [디자인 보드와 분수 앞 전후 캡처](campus-evidence/spring-avatar/README.md)

## 소장 아바타 ‘켄 · 봄날의 소풍’ v2

켄의 상품 카드, 옷장, 프로필, 광장은 저장된 상품 버전과 착장에 따라 같은 정사영 3D 렌더러를 사용한다. v2의 메시, 리그, 무늬와 애니메이션은 이 프로젝트에서 작성했다. 사용자 제공 전신·광장 시안은 디자인과 조명 참고용으로 사용했다. 상품에 포함된 외부 모델, 이미지 텍스처, 모션 캡처 파일은 없다. [편집용 3D 원본](../src/components/campus/ken-picnic-v2/) · [배포 에셋 및 SHA-256 목록](../public/campus/avatars/ken-picnic/v2/integrity.r2.json)

`node scripts/pack-ken-picnic-v2.cjs`로 원본에서 게임 모듈과 투명 초상화를 다시 만들 수 있다. `--release`는 이미 발행한 파일의 내용이 달라지면 중단한다. DB 마이그레이션 0065는 기존 켄의 외형 버전을 올리며, 영구 개체 ID와 구매 당시 영수증 버전을 보존한다. [분수 앞 전후 비교와 영상](campus-evidence/ken-picnic-v2/index.html) · [DB 이관 검증](campus-evidence/ken-picnic-v2/migration.json)

## 초기 2D 원화 기록

Hana는 초록 베레모와 코럴 카디건을, Ken은 짧은 금발과 청색 후드를 착용한다. 두 학생 모두 솔기와 주머니가 있는 밤색 재킷을 미리 입어볼 수 있다. 낮은 해상도에서도 헤어스타일과 의상을 알아볼 수 있도록 얼굴의 윤곽과 옷깃에 명암을 주었다.

![140픽셀 높이에서 본 Hana와 Ken의 기본 착장·밤색 재킷. 각 줄은 대기, 뒤, 옆, 인사, 세 방향의 걸음을 보여 준다.](../public/campus/plaza/students/sources/poses-at-140.webp)

## 원화와 출처

기존 학교 캐릭터 시트에서 첫 번째 학생의 베레모·단발과 세 번째 학생의 금발·얼굴 비율을 참고했다. 첨부된 Campus Plaza의 의상 색과 왼쪽 위에서 들어오는 빛을 기준으로 내장 ImageGen에서 방향별 시트 두 장과 재킷을 입은 시트 두 장을 생성했다. 각 원본의 보이는 픽셀과 알파를 무손실 WebP로 보관했다. [기존 캐릭터 시트](../public/campus/characters/classmates.webp) · [기존 에셋 출처](campus-v2/05-asset-manifest.md) · [생성 지시문 전문](../public/campus/plaza/students/sources/prompts.json)

| 학생 | 봄 착장 원화 | 재킷 원화 |
| --- | --- | --- |
| Hana | [베레모와 카디건](../public/campus/plaza/students/sources/hana-spring-sheet.webp) | [갈색 재킷과 치마](../public/campus/plaza/students/sources/hana-jacket-sheet.webp) |
| Ken | [후드와 반바지](../public/campus/plaza/students/sources/ken-spring-sheet.webp) | [갈색 재킷과 반바지](../public/campus/plaza/students/sources/ken-jacket-sheet.webp) |

## 좌표와 동작

월드에서 캐릭터의 위치는 두 발 사이의 지면이다. 224×280 텍스처의 아래 중앙인 `(112, 280)`을 그 지점에 맞춘다. 이름표와 그림자는 장면 렌더러가 따로 그린다. 옆모습은 왼쪽을 향한다. 오른쪽으로 걸을 때는 같은 발 중심을 축으로 좌우 반전한다.

프레임 경로는 `/campus/plaza/students/{학생}-{동작}.webp`이다. 학생은 `hana` 또는 `ken`이다. 재킷은 확장자 앞에 `-jacket`을 붙인다. [Hana의 정면 재킷 예시](../public/campus/plaza/students/hana-front-jacket.webp)

| 자세 | 프레임 |
| --- | --- |
| 대기 | `front`, `back`, `left` |
| 발을 내디딤 | `walk-front`, `walk-back`, `walk-left` |
| 인사 | `wave` |
| 바닥에 앉기 | `sit` |

실제 렌더링에 쓰는 두 학생·두 착장·일곱 자세의 스물여덟 파일은 합계 409,342바이트이다. 시트의 각 칸에서 투명 여백을 덜어낸 뒤 발목 아래의 좌우 중심에 맞췄다. 불투명도 110/255 이상인 신발의 마지막 픽셀은 모든 프레임에서 y=278이고 두 발의 가로 중심은 x=111.5~113이다. 140px 높이의 잔디색 바닥 위에서 인사하는 손, 걸음, 모자와 머리 경계, 양쪽 신발의 위치를 확인했다. [전체 자세 비교](../public/campus/plaza/students/sources/poses-at-140.webp)

## 외형 편집과 공용 렌더러

기본 모델, 피부톤, 머리 모양과 색, 상의, 하의, 신발, 액세서리의 여덟 선택을 한 학생의 `AvatarLook`에 저장한다. Hana와 Ken 모두 치마와 반바지, 로퍼와 스니커즈를 독립적으로 조합할 수 있다. 원래 헤어를 묶음머리로 바꾸면 옆모습과 뒷모습의 실루엣도 달라진다. 안경은 방향별 눈 좌표를 따르고 벚꽃 핀은 머리에 붙는다. 학교 명패의 초상화, 옷장 미리보기, 내 학생, 상대 학생과 접속자 목록이 같은 컴포넌트를 사용한다. [외형 데이터](../src/lib/campus/plaza-avatar.ts) · [렌더러](../src/components/campus/PlazaAvatar.tsx)

내장 ImageGen으로 두 모델의 묶음머리·대체 하의·신발을 그린 봄 착장과 밤색 재킷 원화 네 장을 추가했다. 수작업으로 정한 손·종아리 범위와 원화의 색을 이용해 피부, 머리, 상의의 마스크를 작성했다. 허리와 발목 높이를 맞춘 뒤 선택한 의상을 합성한다. 캔버스는 각 부위의 원래 밝기와 그림자를 살려 피부톤·머리색·민트 니트를 적용한다. [추가 원화 생성 지시문](../public/campus/plaza/students/sources/parts-prompts.json) · [원본 시트 전체](../public/campus/plaza/students/sources) · [텍스처 제작 스크립트](../scripts/prepare-plaza-students.cjs)

각 모델의 편집용 리그는 일곱 자세를 가로로 놓은 1568×1120 컬러 WebP, 같은 크기의 RGB 마스크 PNG, 포즈별 눈·허리 좌표 JSON으로 구성된다. 두 모델의 여섯 파일은 합계 1,225,147바이트다. 기본 스프라이트를 그대로 그릴 수 있는 착장은 앞서 설명한 224×280 WebP를 사용한다. 편집한 착장이 처음 보일 때 해당 모델 리그를 가져오며, 이미 합성한 프레임은 다른 학생·초상화와 공유하는 최대 128개 캐시에 둔다. [실제 리그 파일](../public/campus/plaza/students/rig) · [브라우저 합성 코드](../src/components/campus/plaza-costume.ts)

손 흔들기는 손을 올린 그림을, 목례는 발을 고정하고 몸을 앞으로 숙이는 변형을 사용한다. 춤은 인사·발 디딤 그림의 교대와 좌우 기울기로 표현한다. 화면의 학생 발 위치와 동작을 구독하면 다른 브라우저에서도 같은 의상과 자세가 보인다. 두 학생이 동시에 말하면 실제 말풍선의 사각형을 측정해 겹친 문장을 위로 올린다.

## 바닥에 앉기

Hana와 Ken은 가던 방향에서 정면으로 돌아앉아 두 손을 모은다. 무릎은 바깥으로 접히고, 정면에서 양쪽 신발과 발목이 보인다. 각 모델의 기존 봄 착장·갈색 재킷·두 헤어스타일 정면을 2×2 시트로 모아 내장 ImageGen으로 앉은 원화를 제작했다. 접힌 정강이와 신발의 겹침을 보존할 수 있도록 같은 자세에서 신발만 바꾼 시트도 한 장씩 제작했다. [네 장의 원본·생성 지시문](../public/campus/plaza/students/sources/seated-prompts.json) · [Hana 착석 원화](../public/campus/plaza/students/sources/hana-sit-sheet.webp) · [Ken 착석 원화](../public/campus/plaza/students/sources/ken-sit-sheet.webp)

앉은 그림도 아래 중앙 `(112, 280)`을 지면에 둔다. 불투명도 128/255를 넘는 머리 꼭대기는 같은 착장의 선 자세보다 52px 낮고, 신발의 마지막 픽셀은 두 자세 모두 y=278이다. 광장 캐릭터 높이 167.5 월드 px에서는 이름표와 말풍선을 `52 × 167.5 / 280 = 31.1071` 월드 px 내린다. 원화의 정면 눈 간격을 Hana 38px, Ken 41px에 맞춰 얼굴과 안경 크기를 유지한다.

기본 착장과 재킷에는 모델별로 224×280 투명 WebP 두 장을 사용한다. 앉은 상태에서 편집한 외형을 처음 그릴 때만 해당 모델의 448×1120 리그를 가져온다. 이 시트의 네 줄은 머리·상의 조합, 두 칸은 교차한 발에 신는 로퍼와 스니커즈 조합이다. 상체와 무릎은 y=228, 교차한 신발은 y=250에서 연결한다. 금발·묶은 머리의 가장자리는 눈 위치와 원화의 이마·귀 윤곽에 맞춘 마스크를 사용한다. [앉기 리그 제작 코드](../scripts/prepare-plaza-seats.cjs) · [공용 착장 렌더러](../src/components/campus/plaza-costume.ts) · [발 위치가 같은 두 자세 비교](../public/campus/plaza/students/sources/seated-at-140.webp)

### 검수

두 모델의 여섯 조합을 일곱 자세씩 Chrome 158에서 직접 그렸다. 42개에서 신발이 바닥 기준에 닿고 프레임 양옆에 여백이 남았다. 얼굴·손·치마를 확대해 피부가 의상으로 번지던 영역을 수정했고, 묶음머리로 뒤돌아 걸을 때의 허리 높이도 맞췄다. 광장 크기인 140px에서 의상, 신발, 꽃핀, 안경을 비교할 수 있다. [브라우저 렌더 비교](../public/campus/plaza/students/sources/customization-at-140.webp) · [검수 스크립트](../tests/plaza-avatar.browser.cjs)

Chrome 158에서 두 학생의 여섯 착장을 서기·앉기 쌍으로 캡처했다. y=245에서 측정한 무릎 폭은 서기 51~62px, 앉기 139~150px였다. 두 모델에서 여덟 부위의 선택을 각각 한 번씩 바꿔 보이는 픽셀이 실제로 달라지는지 확인했다. 하의를 바꿀 때는 y=228부터, 신발만 바꿀 때는 y=250부터 그림이 달라졌다. 처음 앉기 전 착석 리소스 요청은 0건이었다. [앉은 여섯 착장 비교](../public/campus/plaza/students/sources/seated-at-140.webp) · [두 계정 데스크톱 실측](campus-evidence/seat-desktop.webp) · [모바일 실측](campus-evidence/seat-mobile.webp)

현재 걸음은 방향마다 두 발 디딤 상태를 교대한다. 오른쪽 옆모습은 왼쪽 원화를 거울 반전하므로 의상에 그려진 하이라이트도 반전된다. 목례와 춤은 기존 포즈 변형을 사용한다. 실물처럼 팔꿈치·머리카락이 따로 움직이는 근접 연출에는 추가 원화가 필요하다.

```sh
node scripts/prepare-plaza-students.cjs
node scripts/prepare-plaza-seats.cjs
node tests/plaza-avatar.browser.cjs
```
