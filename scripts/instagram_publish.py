"""WineGIS Instagram API: prepare (no publication), status, publish, verify.
Credentials stay outside the repository. No browser fallback. URL uploads require an explicitly supplied HTTPS URL.
"""
import argparse
import fcntl
import hashlib
import json
from pathlib import Path
import subprocess
import struct
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener

from instagram_oauth import GRAPH, REPO, ConnectionFailure, NoRedirect, graph_get, safe_error_message


class PublishFailure(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise PublishFailure(message)


def post(url, data, token, headers=None):
    u = urlsplit(url)
    require(u.scheme == 'https' and u.hostname in ('graph.facebook.com', 'rupload.facebook.com')
            and not u.username and not u.password and not u.query and not u.fragment,
            'Unexpected API destination.')
    headers = headers or {'Authorization': 'Bearer ' + token,
                          'Content-Type': 'application/x-www-form-urlencoded'}
    try:
        with build_opener(NoRedirect).open(Request(url, data=data, headers=headers, method='POST'),
                                           timeout=180) as response:
            return json.load(response)
    except HTTPError as exc:
        message = safe_error_message(exc.read().decode('utf-8', errors='replace'), token=token)
        raise PublishFailure(f'HTTP {exc.code}: {message}. Inspect state before retrying.') from None
    except (URLError, TimeoutError, ValueError, OSError):
        raise PublishFailure('Unknown POST outcome; inspect saved state. Do not repeat automatically.') from None


def validate_mp4_layout(video):
    top = []
    edits = []
    def scan(f, end, depth=0):
        while f.tell() + 8 <= end:
            pos = f.tell()
            size, kind = struct.unpack('>I4s', f.read(8))
            header = 8
            if size == 1:
                size = struct.unpack('>Q', f.read(8))[0]
                header = 16
            if size == 0:
                size = end - pos
            require(size >= header and pos + size <= end, 'Malformed MP4 box.')
            if depth == 0:
                top.append(kind)
            if kind == b'elst':
                edits.append(pos)
            if kind in (b'moov', b'trak', b'edts'):
                scan(f, pos + size, depth + 1)
            f.seek(pos + size)
    with video.open('rb') as f:
        scan(f, video.stat().st_size)
    require(not edits, 'MP4 edit lists are not allowed; remux and verify A/V sync first.')
    require(b'moov' in top and b'mdat' in top and top.index(b'moov') < top.index(b'mdat'),
            'MP4 requires moov before mdat (+faststart).')


def validate_video(video):
    require(video.suffix.lower() == '.mp4' and 0 < video.stat().st_size <= 1_000_000_000,
            'Expected a non-empty MP4 up to 1 GB.')
    validate_mp4_layout(video)
    info = json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_format', '-show_streams', '-of', 'json', str(video)]))
    videos = [s for s in info['streams'] if s['codec_type'] == 'video']
    audios = [s for s in info['streams'] if s['codec_type'] == 'audio']
    require(len(videos) == 1 and videos[0]['codec_name'] in ('h264', 'hevc'), 'Expected H.264/HEVC video.')
    require(len(audios) == 1 and audios[0]['codec_name'] == 'aac'
            and int(audios[0]['sample_rate']) <= 48000, 'Expected AAC audio at 48 kHz or below.')
    return {'duration': float(info['format']['duration']), 'width': videos[0]['width'],
            'height': videos[0]['height'], 'audio_sample_rate': int(audios[0]['sample_rate'])}


def save(path, state):
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2) + '\n')
    tmp.replace(path)


def safe_status(raw, token):
    # Only persist diagnostics, never a response-supplied token/URL.
    phases = raw.get('video_status', {})
    result = {'status_code': raw.get('status_code'),
              'status': safe_error_message(raw.get('status', ''), token=token), 'video_status': {}}
    for key in ('uploading_phase', 'processing_phase', 'publishing_phase'):
        if key not in phases:
            continue
        p = phases[key]
        result['video_status'][key] = {k: p[k] for k in ('status', 'bytes_transferred', 'source_file_size') if k in p}
        result['video_status'][key]['errors'] = [
            {'code': e.get('code'), 'message': safe_error_message(e.get('message', ''), token=token)}
            for e in p.get('errors', [])]
    return result


def read_status(state, token):
    require(state.get('container_id'), 'No known container ID; do not blindly recreate an unknown POST.')
    fields = ('status_code,status' if state.get('upload_method') in ('video_url', 'carousel_urls')
              else 'status_code,status,video_status')
    result = safe_status(graph_get('/' + state['container_id'], {'fields': fields}, token), token)
    state['container_status'] = result
    state['checked_at'] = int(time.time())
    # Do not reset a potentially successful publication to ready (duplicate-post protection).
    if state['phase'] in ('publishing', 'published'):
        return result
    failed = result['status_code'] in ('ERROR', 'EXPIRED') or any(
        p.get('status') == 'error' or p.get('errors') for p in result['video_status'].values())
    if failed:
        state['phase'] = 'failed'
    elif result['status_code'] == 'FINISHED':
        state['phase'] = 'ready'
    elif result['status_code'] == 'PUBLISHED':
        state['phase'] = 'publishing'  # reconcile, never publish again
    return result


def wait_ready(state, path, token, attempts=5):
    for i in range(attempts):
        read_status(state, token)
        save(path, state)
        if state['phase'] == 'ready':
            return
        require(state['phase'] != 'failed', 'Container failed; see container_status. No publication attempted.')
        if i < attempts - 1:
            time.sleep(60)
    raise PublishFailure('Container is not ready. Use status later; do not recreate it automatically.')


def recent_matches(account, caption, token):
    # Recent-page safeguard complements the per-operation journal. Not an all-history search.
    rows = graph_get('/' + account + '/media', {
        'fields': 'id,caption,permalink,media_product_type,username,timestamp,is_ai_generated', 'limit': 50}, token)
    return [m for m in rows.get('data', []) if m.get('caption') == caption]


def verify(state, path, token):
    if not state.get('media_id'):
        require(state['phase'] == 'publishing', 'No publication to reconcile.')
        status = read_status(state, token)
        require(status['status_code'] == 'PUBLISHED', 'Publication outcome unresolved; no automatic repeat.')
        matches = recent_matches(state['account']['id'], state['caption'], token)
        require(len(matches) == 1, 'Cannot uniquely reconcile published media; manual investigation required.')
        state['media_id'] = matches[0]['id']
    carousel = state.get('upload_method') == 'carousel_urls'
    fields = 'id,username,caption,permalink,media_product_type,timestamp,is_ai_generated'
    if carousel:
        fields = 'id,username,caption,permalink,media_type,media_product_type,timestamp,children{id,media_type}'
    result = graph_get('/' + state['media_id'], {'fields': fields}, token)
    require(result.get('username') == state['account']['username']
            and result.get('caption') == state['caption'], 'Published account or caption does not match.')
    if carousel:
        children = result.get('children', {}).get('data', [])
        require(result.get('media_type') == 'CAROUSEL_ALBUM' and len(children) == len(state['slides'])
                and all(c.get('media_type') == 'IMAGE' for c in children),
                'Published carousel type or item count does not match; do not repost.')
    else:
        require(result.get('media_product_type') == 'REELS', 'Published media is not a reel.')
    require(not state['ai_generated'] or result.get('is_ai_generated') is True,
            'AI disclosure not confirmed; publication exists, do not repost.')
    state.update(phase='published', verified=result)
    save(path, state)
    return result


def prepare_carousel(args, account, token, urls):
    path = args.state
    require(not path.exists(), 'State already exists; use status/verify, never overwrite it.')
    images = args.carousel_images
    require(2 <= len(images) <= 10 and len(images) == len(urls) == len(set(urls)),
            'Provide 2–10 images and matching distinct URLs in slide order.')
    caption = args.caption_file.read_text().strip()
    require(0 < len(caption) <= 2200 and all(t == t.lower() for t in caption.split() if t.startswith('#')),
            'Invalid caption length or hashtag case.')
    slides = []
    for image, url in zip(images, urls):
        u = urlsplit(url)
        require(u.scheme == 'https' and u.hostname and not u.username and not u.password and not u.fragment,
                'Expected a direct HTTPS URL per slide.')
        image = image.resolve()
        require(image.suffix.lower() in ('.jpg', '.jpeg') and 0 < image.stat().st_size <= 8_000_000,
                'Expected JPEG slides up to 8 MB.')
        slides.append(dict(file=str(image), sha256=hashlib.sha256(image.read_bytes()).hexdigest()))
    require(len({s['sha256'] for s in slides}) == len(slides), 'Duplicate carousel images.')
    require(not recent_matches(account['id'], caption, token), 'This caption is already published; refusing duplicate.')
    state = dict(phase='creating', account=account, caption=caption, slides=slides, upload_method='carousel_urls',
                 ai_generated=False, validation_only=args.validation_only, api_publish_called=False,
                 created_at=int(time.time()))
    with path.open('x') as f:
        json.dump(state, f)
    endpoint = GRAPH + '/' + account['id'] + '/media'
    for slide, url in zip(slides, urls):
        response = post(endpoint, urlencode({'image_url': url, 'is_carousel_item': 'true'}).encode(), token)
        child = str(response.get('id', ''))
        require(child.isdigit(), 'Child container ID missing; inspect the journal.')
        slide['container_id'] = child
        save(path, state)
    response = post(endpoint, urlencode({'media_type': 'CAROUSEL',
        'children': ','.join(slide['container_id'] for slide in slides), 'caption': caption}).encode(), token)
    parent = str(response.get('id', ''))
    require(parent.isdigit(), 'Carousel container ID missing; inspect the journal.')
    state.update(container_id=parent, phase='processing')
    save(path, state)
    wait_ready(state, path, token)
    return state


def prepare(args, account, token):
    path = args.state
    require(not path.exists(), 'State already exists; use status/verify, never overwrite it.')
    video = args.video.resolve()
    caption = args.caption_file.read_text().strip()
    require(0 < len(caption) <= 2200, 'Caption must contain 1–2200 characters.')
    require(all(t == t.lower() for t in caption.split() if t.startswith('#')), 'Use lowercase hashtags.')
    info = validate_video(video)
    require(not recent_matches(account['id'], caption, token), 'This caption is already published; refusing duplicate.')
    state = {'phase': 'creating', 'account': account, 'caption': caption, 'video': str(video),
             'sha256': hashlib.sha256(video.read_bytes()).hexdigest(), 'bytes': video.stat().st_size,
             'video_info': info, 'ai_generated': args.ai_generated, 'validation_only': args.validation_only,
             'created_at': int(time.time()), 'api_publish_called': False}
    video_url = getattr(args, 'video_url', None)
    if video_url:
        u = urlsplit(video_url)
        require(u.scheme == 'https' and u.hostname and not u.username and not u.password and not u.fragment,
                'Expected a direct HTTPS video URL.')
    state['upload_method'] = 'video_url' if video_url else 'resumable'
    # Exclusive creation before the first side effect. Keep evidence even on timeout.
    with path.open('x') as f:
        json.dump(state, f)
    result = post(GRAPH + '/' + account['id'] + '/media', urlencode({
        'media_type': 'REELS', **({'video_url': video_url} if video_url else {'upload_type': 'resumable'}), 'caption': caption,
        'share_to_feed': 'true', 'is_ai_generated': str(args.ai_generated).lower(), 'thumb_offset': '1000',
    }).encode(), token)
    require(str(result.get('id', '')).isdigit(), 'Container ID missing; inspect unknown create outcome.')
    state.update(container_id=result['id'], phase='uploading')
    save(path, state)
    if video_url:
        state['phase'] = 'processing'
        save(path, state)
        wait_ready(state, path, token)
        return state
    expected = 'https://rupload.facebook.com/ig-api-upload/' + GRAPH.rsplit('/', 1)[1] + '/' + result['id']
    require(result.get('uri') == expected, 'Unexpected upload URI; no credentials sent.')
    try:
        result = post(expected, video.read_bytes(), token, {
            'Authorization': 'OAuth ' + token, 'offset': '0', 'file_size': str(state['bytes']),
            'Content-Type': 'application/octet-stream'})
        require(result.get('success') is True, 'Upload did not confirm success.')
    except PublishFailure as exc:
        state['upload_error'] = str(exc)
        save(path, state)
        # Top-level IN_PROGRESS can coexist with an irreversible uploading_phase error.
        read_status(state, token)
        save(path, state)
        raise
    state['phase'] = 'processing'
    save(path, state)
    wait_ready(state, path, token)
    return state


def publish(state, path, token, confirmed):
    require(confirmed, 'Publishing requires --confirm-publish and explicit user approval.')
    require(not state.get('validation_only'), 'Validation-only container must never be published.')
    require(state['phase'] == 'ready', 'Use status/verify; publication is not ready or already attempted.')
    read_status(state, token)
    save(path, state)
    require(state['phase'] == 'ready' and state['container_status']['status_code'] == 'FINISHED',
            'Container not FINISHED; no publication attempted.')
    account = state['account']['id']
    require(not recent_matches(account, state['caption'], token), 'Caption already published; refusing duplicate.')
    limits = graph_get('/' + account + '/content_publishing_limit',
                       {'fields': 'quota_usage,config'}, token)['data'][0]
    require(limits['quota_usage'] < limits['config']['quota_total'], 'API publishing quota exhausted.')
    state.update(phase='publishing', api_publish_called=True, publish_attempt_at=int(time.time()))
    save(path, state)  # Never repeat a POST with an unknown response, even after restart.
    result = post(GRAPH + '/' + account + '/media_publish',
                  urlencode({'creation_id': state['container_id']}).encode(), token)
    require(str(result.get('id', '')).isdigit(), 'Unknown publication result; run verify, do not repeat.')
    state['media_id'] = result['id']
    save(path, state)
    return verify(state, path, token)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('command', choices=['prepare', 'status', 'publish', 'verify'])
    p.add_argument('--credentials', type=Path, default=Path('~/.winegis/instagram-oauth.json'))
    p.add_argument('--state', required=True, type=Path)
    p.add_argument('--video', type=Path)
    p.add_argument('--caption-file', type=Path)
    p.add_argument('--video-url-stdin', action='store_true', help='Read an approved HTTPS video URL from stdin; never save it.')
    p.add_argument('--carousel-images', type=Path, nargs='+', help='Ordered local JPEGs; read matching HTTPS URLs one per line from stdin.')
    p.add_argument('--ai-generated', action='store_true')
    p.add_argument('--validation-only', action='store_true')
    p.add_argument('--confirm-publish', action='store_true')
    args = p.parse_args()
    try:
        cred_path = args.credentials.expanduser().resolve()
        require(not cred_path.is_relative_to(REPO), 'Credentials must remain outside the repository.')
        require((cred_path.stat().st_mode & 0o077) == 0, 'Credentials must have private permissions (0600).')
        c = json.loads(cred_path.read_text())
        token = c['access_token']
        account = graph_get('/' + c['instagram_account_id'], {'fields': 'id,username'}, token)
        require(account['username'] == 'wine.gis', 'Expected @wine.gis; no write performed.')
        args.state.parent.mkdir(parents=True, exist_ok=True)
        with args.state.with_suffix(args.state.suffix + '.lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            if args.command == 'prepare':
                require(args.caption_file and bool(args.video) != bool(args.carousel_images),
                        'prepare needs --caption-file and either --video or --carousel-images.')
                if args.carousel_images:
                    require(not args.video_url_stdin and not args.ai_generated, 'Video options do not apply to this carousel.')
                    result = prepare_carousel(args, account, token, sys.stdin.read().splitlines())
                else:
                    args.video_url = sys.stdin.read().strip() if args.video_url_stdin else None
                    require(not args.video_url_stdin or args.video_url, 'Missing video URL on stdin.')
                    result = prepare(args, account, token)
            else:
                state = json.loads(args.state.read_text())
                require(state['account'] == account, 'State account mismatch.')
                if args.command == 'status':
                    result = read_status(state, token)
                    save(args.state, state)
                elif args.command == 'publish':
                    result = publish(state, args.state, token, args.confirm_publish)
                else:
                    result = verify(state, args.state, token)
            print(json.dumps({k: result[k] for k in ('phase', 'container_id', 'status_code', 'id', 'permalink')
                              if k in result}, ensure_ascii=False))
    except (PublishFailure, ConnectionFailure) as exc:
        p.exit(1, str(exc) + '\n')
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError):
        p.exit(1, 'Local state, credential, media, or response error. No automatic retry; inspect journal.\n')


if __name__ == '__main__':
    main()
