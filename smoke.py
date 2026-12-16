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
        p.goto(base+'/')
        p.get_by_text('Try PM5 demo').click()
        p.get_by_text('Simulation · No monitor connected').wait_for()
        p.select_option('#machine','Bike')
        assert 'rpm' in p.inner_text('#rate')
        p.get_by_text('Workouts',exact=True).first.click()
        p.get_by_text('Workout library').wait_for()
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
        other.get_by_role("link",name="Account",exact=True).click()
        other.once("dialog",lambda dialog: dialog.accept())
        other.get_by_text("Delete account").click()
        other.get_by_text("Create sync account").wait_for()
        print(width,'passed')
    # Drive the same UI callbacks as the native Bluetooth bridge without hardware.
    p=browser.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(4000)
    p.add_init_script("""window.nativeApp={
      disconnect(){},
      async connect(service,ids,emit,ended){
        if(!service.startsWith('ce060030'))throw Error('Unexpected service')
        const packet=new DataView(new ArrayBuffer(20))
        packet.setUint16(3,5000,true)
        emit(ids[0],packet)
        packet.setUint16(7,12500,true)
        packet.setUint8(5,32)
        emit(ids[1],packet)
        packet.setUint16(3,240,true)
        emit(ids[2],packet)
        window.drop=ended
      }
    }""")
    p.goto(base+'/#monitor')
    for sport in ['Row','Ski','Bike']:
        p.select_option('#machine',sport)
        for attempt in range(2):
            p.click('#pair')
            p.get_by_text('240 W',exact=True).wait_for()
            assert p.inner_text('#distance')=='500.0 m'
            assert p.inner_text('#pace')==('3:20 /1000 m' if sport=='Bike' else '2:05 /500 m')
            assert p.inner_text('#rate')==('32 rpm' if sport=='Bike' else '32 spm')
            p.evaluate('window.drop()')
            assert 'Disconnected' in p.inner_text('#status')
        p.click('#stop')
        assert p.inner_text('#distance')=='—'
        print(sport,'mock monitor passed')
    browser.close()
