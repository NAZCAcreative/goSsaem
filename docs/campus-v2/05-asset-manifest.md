# 캠퍼스 그래픽 목록

요청에 첨부된 캐릭터 시트, 도구가 있는 광장, 광장 일러스트, 로그인 화면은 디자인 레퍼런스다. 앱에는 아래의 별도 제작 자산을 사용한다. 입력창, 로고 글자, 이름과 국기, 가격, 메뉴, 좌석·학생 정보는 React와 HTML로 표시한다.

| 서비스 자산 | 용도와 제작 방식 |
|---|---|
| [welcome.webp](../../public/campus/illustrations/welcome.webp) | 인물 없는 한국 학교 정문과 시계탑. 새로 생성한 장면을 WebP로 변환해 랜딩·인증에 사용한다. |
| [classmates.webp](../../public/campus/characters/classmates.webp) | Lily(미국, 녹색 베레모), Yuki(일본, 헤드폰), Lucas(브라질, 녹색 후드), Emma(영국, 크림색 모자), Sofia(프랑스, 안경·노란 모자), 학사모 고양이의 투명 일러스트. 배경 위에 독립 레이어로 배치한다. |
| [classmate-flags.svg](../../public/campus/icons/classmate-flags.svg) | 이름표에 사용하는 다섯 국가의 작은 벡터 국기. 운영체제의 이모지 글꼴 없이 표시한다. |
| [mascot.webp](../../public/campus/characters/mascot.webp) | 학사모를 쓴 흰 고양이를 별도 생성해 투명 WebP로 저장했다. 인증 패널 위의 마스코트다. |
| [plaza.webp](../../public/campus/maps/plaza.webp) | 캐릭터와 UI가 없는 광장 전경. 분수, 벚나무, 학교 건물을 포함한다. 그려진 길에는 아직 충돌 정보가 없다. |
| [공간별 이미지](../../public/campus/rooms) | 별도 제작한 여섯 칸의 환경 시트를 각 칸으로 잘라 `plaza`, `cafe`, `kpop`, `library`, `rooftop`, `lounge` WebP로 저장했다. 각 장소마다 다른 삽화를 제공한다. |

기존 `public/img`의 교사·수업 이미지와 실제 프로필 업로드는 기존 교육 화면이 사용한다. 운영 저장소의 개인 이미지를 신규 제작에 사용하지 않았다. 후속 개발에는 캐릭터별 방향·걷기·정지·감정 스프라이트, 독립적인 건물·가구, 앞가림·깊이 레이어, 이동 가능 구역과 출입구 좌표가 필요하다. 현재 공간 이미지는 장면을 보여주는 용도다.
