// 동네 페이지 아래 "자취 시작할 때 필요한 것" 칸
// url에 쿠팡 파트너스에서 만든 링크(https://link.coupang.com/a/...)를 넣으면 그 항목이 보임.
// url이 비어 있는 항목은 숨김. 전부 비어 있으면 칸 자체가 안 나옴.
export const STARTER_ITEMS = [
  { key: 'bedding', name: '침구 세트', note: '이불·베개·매트리스 커버. 이사 첫날 밤부터 필요해요', url: 'https://link.coupang.com/a/i9iMNLWwns' },
  { key: 'drying', name: '빨래 건조대', note: '방 안에서 빨래를 말릴 때 써요', url: 'https://link.coupang.com/a/i9iThU0PWC' },
  { key: 'powerstrip', name: '멀티탭', note: '콘센트가 모자랄 때 써요', url: 'https://link.coupang.com/a/i9iUVc2j48' },
  { key: 'storage', name: '수납함', note: '옷장이 작을 때 옷·잡동사니 정리용', url: 'https://link.coupang.com/a/i9iWg7H0Mu' },
  { key: 'cleaning', name: '청소용품', note: '밀대·청소포·욕실 세제처럼 입주 날 바로 쓰는 것', url: 'https://link.coupang.com/a/i9iYi2dBOC' },
  { key: 'kettle', name: '전기포트', note: '물 끓이기, 컵라면·차', url: 'https://link.coupang.com/a/i9iZtmx09c' },
];

// 쿠팡 파트너스가 안내하는 표시 문구 그대로 (바꾸지 말 것)
export const COUPANG_NOTICE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
