# /// script
# requires-python = ">=3.10"
# dependencies = ["google-auth==2.38.0", "requests==2.32.3"]
# ///
"""Read-only WineGIS reporting pack: Data API reports, funnel, cohort and segments.
Run with --key <outside-repo service-account.json> --out .tmp/ga/reports.
No scheduling or BigQuery queries; output is a private local snapshot, not saved GA explorations.
"""
import argparse
import csv
import json
import pathlib
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

PROPERTY = "properties/559437537"

def absolute_date(value):
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    if value == "today": return str(today)
    if value == "yesterday": return str(today - timedelta(days=1))
    if value.endswith("daysAgo"): return str(today - timedelta(days=int(value[:-7])))
    return value


def reports(start, end):
    dates = {"dateRanges": [{"startDate": start, "endDate": end}]}
    def report(dimensions, metrics, **extra):
        return {**dates, "dimensions": [{"name": n} for n in dimensions], "metrics": [{"name": n} for n in metrics], "limit": 10000, **extra}
    return {
        "events": ("v1beta", "runReport", report(["eventName"], ["eventCount", "totalUsers", "sessions"])),
        "region_content": ("v1beta", "runReport", report(["eventName", "customEvent:region", "customEvent:feature_kind"], ["eventCount", "totalUsers"])),
        "acquisition": ("v1beta", "runReport", report(["sessionSourceMedium", "deviceCategory"], ["sessions", "engagedSessions", "sessionKeyEventRate:detail_open", "sessionKeyEventRate:contact_sent", "keyEvents"])),
        "new_returning_device": ("v1beta", "runReport", report(["newVsReturning", "deviceCategory"], ["activeUsers", "sessions", "engagedSessions"])),
        "search_vs_detail": ("v1beta", "runReport", report(["eventName", "deviceCategory"], ["totalUsers", "sessions"], dimensionFilter={"filter": {"fieldName": "eventName", "inListFilter": {"values": ["search_results", "search_result_select", "select_climat", "select_feature", "detail_open"]}}})),
        "search_funnel": ("v1alpha", "runFunnelReport", {**dates, "funnel": {"isOpenFunnel": False, "steps": [{"name": name, "filterExpression": {"funnelEventFilter": {"eventName": event}}} for name,event in [("검색 결과 표시", "search_results"), ("검색 결과 선택", "search_result_select"), ("상세 열기", "detail_open")]]}, "funnelBreakdown": {"breakdownDimension": {"name": "deviceCategory"}}}),
        "retention_cohort": ("v1beta", "runReport", {"dimensions": [{"name": "cohort"}, {"name": "cohortNthDay"}], "metrics": [{"name": "cohortActiveUsers"}, {"name": "cohortTotalUsers"}], "cohortSpec": {"cohorts": [{"name": "First_visit", "dimension": "firstSessionDate", "dateRange": {"startDate": absolute_date(start), "endDate": absolute_date(end)}}], "cohortsRange": {"granularity": "DAILY", "startOffset": 0, "endOffset": 7}}}),
    }

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--key',required=True);ap.add_argument('--out',required=True,type=pathlib.Path)
    ap.add_argument('--start',default='28daysAgo');ap.add_argument('--end',default='yesterday')
    a=ap.parse_args();key=pathlib.Path(a.key).expanduser().resolve()
    if key.is_relative_to(pathlib.Path(__file__).resolve().parent.parent):
        ap.error('keep the key outside the repository')
    session=AuthorizedSession(service_account.Credentials.from_service_account_file(str(key),scopes=['https://www.googleapis.com/auth/analytics.readonly']))
    a.out.mkdir(parents=True,exist_ok=True)
    results={}
    for name,(version,method,request) in reports(a.start,a.end).items():
        response=session.post(f'https://analyticsdata.googleapis.com/{version}/{PROPERTY}:{method}',json=request,timeout=60)
        result={'status':response.status_code,'request':request,'response':response.json()}
        (a.out/f'{name}.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
        if response.status_code == 200 and method == "runReport":
            data = result['response']
            headers = [h['name'] for h in data.get('dimensionHeaders', []) + data.get('metricHeaders', [])]
            with (a.out/f'{name}.csv').open('w', newline='') as f:
                writer=csv.writer(f); writer.writerow(headers)
                for row in data.get('rows', []):
                    writer.writerow([c['value'] for c in row.get('dimensionValues', []) + row.get('metricValues', [])])
        results[name]={'status' :response.status_code,'rows':result['response'].get('rowCount')}
        print(name,results[name])
        if response.status_code!=200: print(result['response'].get('error',{}).get('message'))
    (a.out/'manifest.json').write_text(json.dumps(results,indent=2))
    return 0 if all(r['status']==200 for r in results.values()) else 1

if __name__=='__main__':raise SystemExit(main())
