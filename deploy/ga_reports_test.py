"""Run: uv run --with google-auth --with requests python -m unittest discover -s deploy -p ga_reports_test.py"""
import datetime
import unittest
from ga_reports import absolute_date, reports

class ReportContractTest(unittest.TestCase):
    def test_funnel_is_ordered_and_closed(self):
        req=reports('2026-10-18','2026-10-18')['search_funnel'][2]
        self.assertFalse(req['funnel']['isOpenFunnel'])
        self.assertEqual([s['filterExpression']['funnelEventFilter']['eventName'] for s in req['funnel']['steps']],['search_results','search_result_select','detail_open'])
    def test_cohort_dates_are_absolute(self):
        spec=reports('28daysAgo','yesterday')['retention_cohort'][2]['cohortSpec']
        for v in spec['cohorts'][0]['dateRange'].values(): datetime.date.fromisoformat(v)
        self.assertEqual(absolute_date('2026-10-18'),'2026-10-18')
    def test_requests_do_not_contain_identifiers(self):
        import json
        self.assertNotIn('userId',json.dumps(reports('28daysAgo','yesterday')))

if __name__=='__main__':unittest.main()
