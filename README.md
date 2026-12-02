# 자취동네 (임시 이름)

부산 대학생을 위한 학교 근처 동네 비교 사이트. 원룸 월세 실거래가와 학교까지 통학 시간(지하철·버스)을 동네별로 보여준다.

## 데이터 다시 만들기 (순서대로)
raw/ 폴더에 공공데이터 원본을 넣고, 인증키를 환경변수에 넣은 뒤 실행한다. raw/와 cache/는 git에 올리지 않는다.

```
$env:DATA_GO_KR_KEY="공공데이터포털 일반 인증키(Decoding)"
npm run data:dongs     # 동네 중심점, 부산 대학교 목록
npm run data:rent      # 원룸 월세 시세
npm run data:bus       # 부산 버스 노선·정류장
npm run data:commute   # 학교별 통학 시간
```

## 사이트
```
npm install
npm run dev     # http://localhost:3000 에서 확인
npm run build   # out/ 폴더에 정적 페이지 생성 (Cloudflare Pages 빌드 출력 디렉터리: out)
```
