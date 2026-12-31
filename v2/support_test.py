from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'))
 for w in (390,1440):
  page=b.new_page(viewport=dict(width=w,height=900))
  page.set_default_timeout(3500)
  def respond(route):
   path=route.request.url.split('/')[-1]
   if path=='support':
    return route.fulfill(status=201,json={'receipt':'example-only'})
   return route.fulfill(path='dist/'+path)
  page.route('**/*',respond)
  for name in ('terms','privacy','hubspot','support'):
   page.goto('https://inboxiq.test/'+name+'.html')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert not any(x in page.locator('body').inner_text() for x in ['@gmail','PepeJeans','[Date]','[Registered'])
  page.get_by_label('Reply email').fill('test@example.invalid')
  page.locator('textarea').fill('Synthetic support check')
  page.get_by_role('button').click()
  page.get_by_text('example-only',exact=False).wait_for()
  print(w,'legal and support passed')
 b.close()
