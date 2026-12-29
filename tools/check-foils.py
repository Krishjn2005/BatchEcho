"""Replay the foil CSV against the built offline scanner. No photos are sent to the app server."""
import argparse, csv, hashlib, os, socket, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
source = parser.add_mutually_exclusive_group(required=True)
source.add_argument('--download', action='store_true', help='Read the public URLs in the CSV')
source.add_argument('--local', type=Path, help='Use a folder with files named CASE.jpg, CASE.webp or CASE.png')
args = parser.parse_args()
with (root / 'evaluation/foil-check.csv').open(encoding='utf-8', newline='') as f:
    rows = list(csv.DictReader(f))
assert len(rows) == len({r['tested_image_sha256'] for r in rows}) == len({r['case'] for r in rows}) == 15

def photo(row):
    name = row['case'] + '.' + row['format']
    if args.local:
        data = (args.local / name).read_bytes()
    else:
        data = subprocess.check_output([
            'curl', '--disable', '-fsSL', '--proto', '=https', '--max-time', '45',
            '--max-filesize', '8388608', '--', row['public_image_url']
        ])
    if hashlib.sha256(data).hexdigest() != row['tested_image_sha256']:
        raise ValueError('source bytes changed')
    return dict(name=name, mimeType='image/' + ('jpeg' if row['format']=='jpg' else row['format']), buffer=data)

with socket.socket() as s:
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
server = subprocess.Popen(['node', 'tools/serve.mjs'], cwd=root, env={**os.environ,'PORT':str(port)})
issues = 0
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        ctx = browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        page = ctx.new_page()
        page.goto(f'http://127.0.0.1:{port}/')
        page.wait_for_selector('#cache.online')
        ctx.set_offline(True)
        page.reload()
        page.wait_for_selector('#view canvas')
        assert page.evaluate('!navigator.onLine')
        print('Chromium', browser.version)
        for row in rows:
            try:
                file = photo(row)
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                print(row['case'], 'UNTESTED', error, file=sys.stderr)
                issues += 1
                continue
            with page.expect_file_chooser() as chooser:
                page.locator('button[data-do=upload]').click()
            chooser.value.set_files(file)
            fields = page.locator('#out .packfields').inner_text(timeout=650000).splitlines()
            result = page.locator('#out .tag').inner_text()
            actual = [fields[1],fields[3],result]
            expected = [row[key] for key in ('batch_output','expiry_output','initial_offline_result')]
            print(row['case'], *actual, 'OK' if actual == expected else 'CHANGED', flush=True)
            issues += actual != expected
            page.locator('[data-do=clearphoto]').click()
            page.wait_for_selector('#out .packfields',state='detached')
        browser.close()
finally:
    server.terminate()
    server.wait()
if issues:
    sys.exit(f'{issues} changed or untested images')
