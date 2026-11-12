import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs

import instagram_publish as p


class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'state.json'
        self.state = dict(phase='ready', container_id='123', account={'id': '456', 'username': 'wine.gis'},
                          caption='Test #wine', ai_generated=True, validation_only=False)

    def test_carousel_prepare_keeps_child_order_and_does_not_store_urls(self):
        caption = self.path.with_name('caption.txt')
        caption.write_text('Approved caption')
        images = [self.path.with_name(f'{i}.jpg') for i in range(5)]
        for i, image in enumerate(images):
            image.write_bytes(b'jpeg' + bytes([i]))
        urls = [f'https://example.test/{i}.jpg?signature=secret{i}' for i in range(5)]
        args = SimpleNamespace(state=self.path, carousel_images=images, caption_file=caption, validation_only=False)
        responses = [{'id': str(i)} for i in range(101, 107)]
        with (patch.object(p, 'recent_matches', return_value=[]),
              patch.object(p, 'post', side_effect=responses) as post,
              patch.object(p, 'wait_ready')):
            state = p.prepare_carousel(args, self.state['account'], 'secret', urls)
        sent = [parse_qs(c.args[1].decode()) for c in post.call_args_list]
        self.assertEqual([item['image_url'][0] for item in sent[:-1]], urls)
        self.assertEqual(sent[-1]['children'], ['101,102,103,104,105'])
        self.assertEqual(state['container_id'], '106')
        self.assertNotIn('signature', self.path.read_text())
        self.assertFalse(state['api_publish_called'])

    def test_carousel_verifies_expected_child_count(self):
        self.state.update(upload_method='carousel_urls', slides=[{}, {}], media_id='789', ai_generated=False)
        response = {'media_type': 'CAROUSEL_ALBUM', 'username': 'wine.gis', 'caption': self.state['caption'],
                    'children': {'data': [{'id': '1', 'media_type': 'IMAGE'}]}}
        with patch.object(p, 'graph_get', return_value=response):
            with self.assertRaises(p.PublishFailure):
                p.verify(self.state, self.path, 'secret')
            response['children']['data'].append({'id': '2', 'media_type': 'IMAGE'})
            p.verify(self.state, self.path, 'secret')
        self.assertEqual(self.state['phase'], 'published')

    def test_nested_upload_error_overrides_in_progress(self):
        with patch.object(p, 'graph_get', return_value={'status_code': 'IN_PROGRESS', 'video_status': {
                'uploading_phase': {'status': 'error', 'errors': [{'code': 1363008, 'message': 'FILE_NOT_FOUND'}]}}}):
            p.read_status(self.state, 'secret')
        self.assertEqual(self.state['phase'], 'failed')

    def test_url_status_does_not_request_resumable_only_fields(self):
        self.state['upload_method'] = 'video_url'
        with patch.object(p, 'graph_get', return_value={'status_code': 'FINISHED'}) as get:
            p.read_status(self.state, 'secret')
        self.assertEqual(get.call_args.args[1]['fields'], 'status_code,status')
        self.assertEqual(self.state['phase'], 'ready')

    def test_finished_is_ready(self):
        self.state['phase'] = 'processing'
        with patch.object(p, 'graph_get', return_value={'status_code': 'FINISHED'}):
            p.read_status(self.state, 'secret')
        self.assertEqual(self.state['phase'], 'ready')

    def test_publication_attempt_never_reopens(self):
        for phase in ('publishing', 'published'):
            self.state['phase'] = phase
            with patch.object(p, 'graph_get', return_value={'status_code': 'FINISHED'}):
                p.read_status(self.state, 'secret')
            self.assertEqual(self.state['phase'], phase)

    def test_publish_requires_confirmation(self):
        with patch.object(p, 'post') as post, self.assertRaises(p.PublishFailure):
            p.publish(self.state, self.path, 'secret', False)
        post.assert_not_called()

    def test_validation_only_never_publishes(self):
        self.state['validation_only'] = True
        with patch.object(p, 'post') as post, self.assertRaises(p.PublishFailure):
            p.publish(self.state, self.path, 'secret', True)
        post.assert_not_called()

    def test_timeout_is_journaled_and_not_retried(self):
        responses = [{'status_code': 'FINISHED'}, {'data': []},
                     {'data': [{'quota_usage': 0, 'config': {'quota_total': 100}}]}]
        with patch.object(p, 'graph_get', side_effect=responses), patch.object(
                p, 'post', side_effect=p.PublishFailure('unknown outcome')) as post:
            with self.assertRaises(p.PublishFailure):
                p.publish(self.state, self.path, 'secret', True)
            saved = json.loads(self.path.read_text())
            self.assertEqual(saved['phase'], 'publishing')
            self.assertTrue(saved['api_publish_called'])
            with self.assertRaises(p.PublishFailure):
                p.publish(saved, self.path, 'secret', True)
            post.assert_called_once()

    def test_duplicate_and_exhausted_quota_block_publish(self):
        for replies in ([{'status_code': 'FINISHED'}, {'data': [{'caption': 'Test #wine'}]}],
                        [{'status_code': 'FINISHED'}, {'data': []},
                         {'data': [{'quota_usage': 100, 'config': {'quota_total': 100}}]}]):
            with patch.object(p, 'graph_get', side_effect=replies), patch.object(p, 'post') as post:
                with self.assertRaises(p.PublishFailure):
                    p.publish(self.state, self.path, 'secret', True)
                post.assert_not_called()

    def test_ai_disclosure_verified_after_publish(self):
        self.state.update(phase='publishing', media_id='789')
        media = dict(id='789', username='wine.gis', caption='Test #wine', media_product_type='REELS',
                     is_ai_generated=True, permalink='https://www.instagram.com/reel/example/')
        with patch.object(p, 'graph_get', return_value=media):
            p.verify(self.state, self.path, 'secret')
        self.assertEqual(self.state['phase'], 'published')

    def test_prepare_uploads_but_never_publishes(self):
        video = Path(self.tmp.name) / 'video.mp4'
        video.write_bytes(b'test')
        caption = Path(self.tmp.name) / 'caption.txt'
        caption.write_text('Test #wine')
        args = SimpleNamespace(state=self.path, video=video, caption_file=caption,
                               ai_generated=True, validation_only=True)
        uri = 'https://rupload.facebook.com/ig-api-upload/' + p.GRAPH.rsplit('/', 1)[1] + '/123'
        with patch.object(p, 'validate_video', return_value={}), patch.object(p, 'recent_matches', return_value=[]), \
                patch.object(p, 'graph_get', return_value={'status_code': 'FINISHED'}), \
                patch.object(p, 'post', side_effect=[{'id': '123', 'uri': uri}, {'success': True}]) as post:
            state = p.prepare(args, self.state['account'], 'secret')
        self.assertEqual(state['phase'], 'ready')
        self.assertFalse(state['api_publish_called'])
        self.assertEqual(post.call_count, 2)
        self.assertIn(b'is_ai_generated=true', post.call_args_list[0].args[1])
        self.assertNotIn('secret', self.path.read_text())

    def test_successful_publish_is_verified(self):
        media = dict(id='789', username='wine.gis', caption='Test #wine',
                     media_product_type='REELS', is_ai_generated=True)
        replies = [{'status_code': 'FINISHED'}, {'data': []},
                   {'data': [{'quota_usage': 0, 'config': {'quota_total': 100}}]}, media]
        with patch.object(p, 'graph_get', side_effect=replies), \
                patch.object(p, 'post', return_value={'id': '789'}) as post:
            p.publish(self.state, self.path, 'secret', True)
        self.assertEqual(self.state['phase'], 'published')
        self.assertTrue(self.state['api_publish_called'])
        self.assertTrue(post.call_args.args[0].endswith('/media_publish'))

    def test_wait_stops_on_nested_error_without_sleep(self):
        self.state['phase'] = 'processing'
        with patch.object(p, 'graph_get', return_value={'status_code': 'IN_PROGRESS',
                'video_status': {'uploading_phase': {'status': 'error'}}}), \
                patch.object(p.time, 'sleep') as sleep:
            with self.assertRaises(p.PublishFailure):
                p.wait_ready(self.state, self.path, 'secret')
        sleep.assert_not_called()
        self.assertEqual(json.loads(self.path.read_text())['phase'], 'failed')

    def test_url_prepare_never_uses_rupload_or_saves_url(self):
        video = Path(self.tmp.name) / 'video.mp4'
        video.write_bytes(b'test')
        caption = Path(self.tmp.name) / 'caption.txt'
        caption.write_text('Test #wine')
        args = SimpleNamespace(state=self.path, video=video, caption_file=caption,
                               ai_generated=True, validation_only=False,
                               video_url='https://example.com/video.mp4?signature=private')
        with patch.object(p, 'validate_video', return_value={}), patch.object(p, 'recent_matches', return_value=[]), \
                patch.object(p, 'graph_get', return_value={'status_code': 'FINISHED'}), \
                patch.object(p, 'post', return_value={'id': '123'}) as post:
            state = p.prepare(args, self.state['account'], 'secret')
        self.assertEqual(state['phase'], 'ready')
        self.assertEqual(state['upload_method'], 'video_url')
        post.assert_called_once()
        self.assertIn(b'video_url=', post.call_args.args[1])
        self.assertNotIn(b'upload_type=', post.call_args.args[1])
        self.assertNotIn('signature', self.path.read_text())

    def test_mp4_layout_rejects_edit_list(self):
        import struct
        def box(kind, data=b''):
            return struct.pack('>I4s', len(data)+8, kind)+data
        path = Path(self.tmp.name) / 'video.mp4'
        path.write_bytes(box(b'moov', box(b'trak',box(b'edts',box(b'elst'))))+box(b'mdat'))
        with self.assertRaisesRegex(p.PublishFailure, 'edit lists'):
            p.validate_mp4_layout(path)
        path.write_bytes(box(b'moov')+box(b'mdat'))
        p.validate_mp4_layout(path)
        path.write_bytes(box(b'mdat')+box(b'moov'))
        with self.assertRaisesRegex(p.PublishFailure, 'moov before'):
            p.validate_mp4_layout(path)

    def test_existing_journal_is_not_overwritten(self):
        self.path.write_text('{}')
        with self.assertRaises(p.PublishFailure):
            p.prepare(SimpleNamespace(state=self.path), {}, 'secret')

    def test_untrusted_destination_rejected(self):
        with self.assertRaises(p.PublishFailure):
            p.post('https://evil.example/upload', b'data', 'secret')


if __name__ == '__main__':
    unittest.main()
