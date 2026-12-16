"""Run with Python Playwright against a disposable Ergflow server."""
from playwright.sync_api import sync_playwright
from shutil import which
import os

base = os.getenv('TEST_URL','http://127.0.0.1:8091')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=None if os.getenv('CI') else which('chromium'))
    for width in (390,1280):
        p=browser.new_page(viewport={'width':width,'height':844})
        p.set_default_timeout(4000)
        p.on('pageerror',lambda err: print(err))
        p.goto(base+'/#train')
        def click(label):
            p.get_by_text(label,exact=True).first.click()
        assert p.evaluate('document.body.scrollWidth<=innerWidth')
        click('Edit a copy')
        click('＋ Add block')
        click('Move down')
        click('Remove')
        p.locator('[name=rest]').fill('1')
        click('Save workout')
        p.reload()
        click('▶ Start workout')
        click('Pause')
        p.reload()
        click('Resume')
        for i in range(5):
            click('Complete distance')
            if i<4:
                p.get_by_text('Rest · Round').wait_for()
        assert p.locator('input').input_value()=='2500'
        click('Save result')
        p.get_by_text('Week of').wait_for()
        with p.expect_download() as download:
            click('Export CSV')
        assert '2500' in download.value.path().read_text()
        click('Account')
        click('Create sync account')
        click('Show private account key')
        secret=p.locator('code').inner_text()
        click('Workouts')
        click('▶ Start workout')
        click('Finish')
        click('Save result')
        p.get_by_text('Week of').wait_for()
        click('Account')
        with p.expect_response('**/api/sync'):
            click('Sync now')
        other=browser.new_page()
        other.set_default_timeout(4000)
        other.goto(base+'/#account')
        other.locator('[name=secret]').fill(secret)
        other.get_by_text('Sign in',exact=True).click()
        other.get_by_text('Sync now').wait_for()
        other.get_by_text('Logbook').click()
        other.get_by_text('Week of').wait_for()
        print(width,'passed')
    browser.close()
