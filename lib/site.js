// 사이트 공통 설정
export const SITE_NAME = '자취동네'; // 2026-12-02 확정
// 사이트 주소. 도메인이 정해지면 Cloudflare Pages 환경변수 NEXT_PUBLIC_SITE_URL에 넣으면 됨 (공유 미리보기 이미지 주소에 쓰임)
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://room-service-5mt.pages.dev';
export const BLOG_URL = 'https://blog.naver.com/jachwidongne'; // 2026-12-03 만든 네이버 블로그 (학교별 자취 동네 글)
export const CONTACT_EMAIL = 'kjhproject.contact@gmail.com'; // 2026-12-02 만든 사이트 문의용 메일 (돈소리와 같이 씀)
export const SITE_DESC = '부산 대학생을 위한 학교 근처 동네 비교. 원룸 월세 실거래가와 학교까지 통학 시간을 동네별로 한눈에 봐요.';

// 학교 주소(URL)용 짧은 이름. 목록에 없는 학교는 교육부 학교코드로 만듦
export const SCHOOL_SLUGS = {
  '동의대학교': 'deu',
  '부산대학교': 'pnu',
  '국립부경대학교': 'pknu',
  '동아대학교': 'donga',
  '경성대학교': 'ks',
  '국립한국해양대학교': 'kmou',
  '동명대학교': 'tu',
  '동서대학교': 'dongseo',
  '신라대학교': 'silla',
  '부산외국어대학교': 'bufs',
  '고신대학교': 'kosin',
  '부산가톨릭대학교': 'cup',
  '부산교육대학교': 'bnue',
  '영산대학교(해운대)': 'ysu',
  '인제대학교 (제2캠퍼스)': 'inje-busan',
  '경남정보대학교': 'kit',
  '대동대학교': 'daedong',
  '동의과학대학교': 'dit',
  '부산경상대학교': 'bsks',
  '부산과학기술대학교': 'bist',
  '부산보건대학교': 'bhu',
  '부산여자대학교': 'bwc',
  '부산예술대학교': 'busanarts',
  '한국폴리텍 VII 대학 동부산캠퍼스': 'kopo-dongbusan',
  '한국폴리텍 VII 대학 부산캠퍼스': 'kopo-busan',
};

// 검색엔진 소유권 확인 값 (구글 서치콘솔·네이버 서치어드바이저의 "HTML 태그" 방식). 비어 있으면 태그를 안 넣음
// 주소(도메인)가 바뀌면 새로 등록하고 값도 새로 받아야 함
export const SITE_VERIFICATION = {
  google: '93TezHsXeooiuBg9Jn0UhAxANJx-GSeEieGP3fEnCjo', // room-service-5mt.pages.dev, 2026-12-02
  naver: 'ed7afd6a117d5138295ed57669bf08928c958d9a', // room-service-5mt.pages.dev, 2026-12-02
};
