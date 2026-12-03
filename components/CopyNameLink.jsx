'use client';
// 누르면 동네 이름을 복사하고 새 탭으로 사이트를 엶 (주소에 위치를 넣을 수 없는 직방용)
import { useState } from 'react';

export default function CopyNameLink({ href, text, name, note }) {
  const [copied, setCopied] = useState(false);
  const onClick = () => {
    try {
      navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {});
    } catch {
      // 복사가 막힌 브라우저에서도 링크는 그대로 열림
    }
  };
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick}>
      <b>{name}</b>
      <span aria-live="polite">{copied ? `'${text}'을 복사했어요. 직방 검색창에 붙여넣어 주세요` : note}</span>
    </a>
  );
}
