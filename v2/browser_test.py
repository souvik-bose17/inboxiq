from playwright.sync_api import sync_playwright
from pathlib import Path
import shutil,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv("CHROME") or shutil.which("chromium"))
 for width in [1440,390]:
  errors=[]
  t=b.new_page(viewport={'width':width,'height':900})
  t.on("pageerror",lambda e:errors.append(str(e)))
  t.set_default_timeout(3000)
  t.goto(Path('dist/index.html').resolve().as_uri())
  def click(name):t.get_by_role('button',name=name,exact=True).first.click()
  def verify():
   assert not errors,errors
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),t.evaluate('document.documentElement.scrollWidth')
  t.wait_for_timeout(400)
  verify()
  assert t.locator('tbody tr').count()==12
  for x in t.locator('tbody button').all(): x.click();verify()
  click('Cold brew guide');click('Start a new draft');click('Use template')
  assert 'Cold tea' in t.locator('textarea').input_value()
  verify()
  click('Delivery');click('Check records');assert 'Check the domain' in t.get_by_role('alert').inner_text()
  verify()
  click('Audience');click('Excluded');assert 'active' not in t.locator('tbody').inner_text()
  verify()
  click('Growth')
  t.get_by_label('Stage').first.select_option('Accepted')
  with t.expect_download() as dl:click('Export report')
  assert 'Accepted' in dl.value.path().read_text()
  verify()
  click('Campaigns')
  def upload(csv):t.locator('input[type=file]').set_input_files({'name':'sample.csv','mimeType':'text/csv','buffer':csv.encode()});t.wait_for_timeout(150);verify()
  upload('a,b\n1,2')
  assert t.get_by_role('alert').count()
  upload('name,sent_at,sent,delivered,opens,clicks,conversions,revenue\nHello,2025-12-01,10,9,,2,1,100')
  assert '22.22%' in t.locator('tbody').inner_text()
  click('Reset')
  t.get_by_label('Status').select_option('Draft');verify()
  print(width,'passed')
 b.close()
