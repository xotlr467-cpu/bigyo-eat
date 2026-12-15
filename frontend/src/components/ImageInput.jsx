// 이미지 선택(선택 사항) + 미리보기
import { useEffect, useState } from 'react';
import { illustrations } from '../food-photos.js';

export default function ImageInput({ file, onChange, current, label = '이미지 (선택)' }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) { setUrl(null); return undefined; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const shown = url || current;
  return (
    <label className="field image-input">
      <span>{label}</span>
      <div className="row gap">
        {shown ? <img src={shown} alt="미리보기" className="preview" /> : <img src={illustrations.bowl} alt="" className="img-placeholder preview" />}
        <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={(e) => onChange(e.target.files?.[0] || null)} />
      </div>
    </label>
  );
}
