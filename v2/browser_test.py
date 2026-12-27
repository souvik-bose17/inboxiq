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
  assert t.locator('.numbers button').count()==4
  click('Sync monitor');verify()
  click('Dashboard')
  t.get_by_label('Search campaigns').fill('cold brew')
  t.get_by_label('Search campaigns').press('Enter')
  assert t.locator('tbody tr').count()==12
  for x in t.locator('tbody button').all(): x.click();verify()
  click('Cold brew guide');click('Start a new draft');click('Use template')
  assert 'Cold tea' in t.locator('textarea').input_value()
  verify()
  click('Delivery');click('Check records');assert 'Check the domain' in t.get_by_role('alert').inner_text()
  verify()
  t.get_by_text('Postmaster demo',exact=False).click()
  click('Day 1 spam 0.04%')
  assert 'Below the 0.1%' in t.locator('body').inner_text()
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
  click('Import mapped rows')
  assert t.get_by_role('alert').count()
  click('Cancel import')
  upload('Campaign Name,Send Date,Sent,Delivered,Unique Clicks,Conversions,Order Value\nWinter,2026-11-10,101,100,7,2,900')
  t.get_by_role('combobox',name='revenue *',exact=True).select_option(label='Order Value')
  click('Import mapped rows')
  assert 'Winter' in t.locator('tbody').inner_text()
  verify()
  upload('name,sent_at,sent,delivered,opens,clicks,conversions,revenue\nHello,2025-12-01,10,9,,2,1,100')
  assert '22.22%' in t.locator('tbody').inner_text()
  click('Reset')
  t.get_by_label('Status').select_option('Draft');verify()
  click('Integrations');verify()
  assert t.locator('.sources article').count()==6
  click('CRM');verify()
  assert t.locator('.sources article').count()==2
  t.get_by_label('Search integrations').fill('nonexistent')
  click('Clear filters')
  click('View Postmaster')
  assert t.locator('#demo').get_attribute('open') is not None
  click('Integrations');click('Import audience');verify()
  assert t.locator('#importBox').is_visible()
  click('Integrations');click('Check domain');verify()
  assert t.locator('#dnsCheck').is_visible()
  print(width,'passed')
 b.close()
