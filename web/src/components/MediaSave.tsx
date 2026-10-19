import {useState} from 'react';
import {translate} from '../locale';
import {canShareMedia} from '../mediaSave';

export function MediaSave({file,className}:{file:File;className?:string}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const supported=canShareMedia(file);
  const share=async()=>{
    setBusy(true);setError('');
    try {await navigator.share({files:[file]});}
    catch(e) {if(!(e instanceof Error && e.name==='AbortError'))setError(translate('공유창을 열지 못했습니다. 다시 시도해 주세요.'));}
    finally {setBusy(false);}
  };
  return <div className="media-save">
    <button className={className} disabled={busy||!supported} onClick={()=>void share()}>{translate('사진 앱에 저장')}</button>
    <p>{translate(!supported?'이 브라우저에서는 사진 앱 저장을 지원하지 않습니다. HTTPS로 접속하거나 Safari에서 열어 주세요.':file.type.startsWith('video/')?'공유창에서 비디오 저장을 선택하세요.':'공유창에서 이미지 저장을 선택하세요.')}</p>
    {error && <p role="alert">{error}</p>}
  </div>;
}
