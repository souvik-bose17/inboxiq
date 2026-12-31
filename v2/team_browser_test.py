"""Run with a local test build pointing at https://fixture.supabase.co. All traffic intercepted."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os,shutil,time
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv("CHROME") or shutil.which("chromium"))
 for width in (1440,390):
  page=browser.new_page(viewport={'width':width,'height':900})
  page.set_default_timeout(3500)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('dialog',lambda d:d.accept())
  uid='a0000000-1111-2222-3333-444444444444'
  tid='e0000000-1111-2222-3333-444444444444'
  session=dict(access_token='mock-only',refresh_token='fake-refresh',user={'id':uid,'aud':'authenticated'},expires_at=int(time.time()+3600),token_type='bearer')
  page.add_init_script("localStorage.setItem('sb-fixture-auth-token',JSON.stringify("+json.dumps(session)+"))")
  teams=[]; versions=[]; connected=True
  def serve(route):
   req=route.request
   url=req.url.split('?')[0]
   if url=='https://inboxiq.test/':
    return route.fulfill(path=str(Path('dist/index.html').resolve()),content_type='text/html')
   if url=='https://inboxiq.test/api/sync':
    action=req.post_data_json['action']
    if action=='monitor':
     return route.fulfill(json=dict(ready=True,owner=True,operator=not req.post_data_json['team'],sources=[dict(provider='hubspot',issue='retry',mode='public')],events=[dict(id=1,event='Sync failed',provider='hubspot',happened='2026-12-01T02:00:00Z')]))
    if action=='audience':
     assert req.post_data_json['consent'] is True
     return route.fulfill(json=dict(ok=True,audience=dict(total=1,rows=[dict(id='masked',stage='lead')])))
    if action=='tickets':return route.fulfill(json=dict(result=[dict(id=tid,topic='Privacy',revision=0,created_at='2026-12-01T02:00:00Z')]))
    if action=='ticket':return route.fulfill(json=dict(result=dict(message='Fictional request',reply='tester@example.invalid')))
    if action=='updateTicket':
     assert req.post_data_json['status']=='Resolved'
     return route.fulfill(json=dict(result=True))
    if action=='list' and not req.post_data_json['team']:return route.fulfill(json=dict(items=[dict(provider='hubspot',report=dict(all=11,lead=5,customer=1))]))
    assert req.post_data_json['team']==tid
    return route.fulfill(json=dict(ready=True,owner=True,modes=dict(brevo='private',hubspot='public'),items=[] if not connected else [dict(provider='brevo',mode='private',report=dict(campaigns=[dict(name='Test newsletter',sent=18)]))]))
   if req.method=='HEAD':return route.fulfill(status=204,headers={'X-InboxIQ-Brevo':'configured'})
   if not url.startswith('https://fixture.supabase.co/rest/v1/'):return route.abort()
   table=url.split('/')[-1]
   rows=[]
   if table=='iq_teams':
    if req.method=='POST':
     teams.append(dict(id=tid,owner=uid,**req.post_data_json));rows=teams[-1]
    else:rows=teams
   if table=='iq_versions':
    if req.method=='POST':
     data=req.post_data_json
     assert data['team']==tid
     versions.append(dict(**data,saved_at="2026-12-27T10:00:00Z"))
    else:
     assert 'team=eq.'+tid in req.url
     rows=versions[0] if 'slot=eq.' in req.url else versions
   route.fulfill(json=rows,headers={'Access-Control-Allow-Origin':'*'})
  page.route('**/*',serve)
  page.goto('https://inboxiq.test/')
  def click(name):page.get_by_role('button',name=name,exact=True).first.click()
  def open_panel(prefix):page.locator('summary').filter(has_text=prefix).first.click()
  def verify():
   assert not errors,errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.get_by_text('HubSpot · Contacts',exact=True).wait_for()
  page.locator('.numbers strong').get_by_text('11',exact=True).wait_for()
  click('Audience')
  assert page.get_by_role('button',name='Sync HubSpot audience').is_disabled()
  page.get_by_label('I have permission').check()
  click('Sync HubSpot audience')
  page.get_by_text('1 matches in 1 loaded of 1 contacts').wait_for()
  verify()
  click('Sync monitor')
  page.locator('.log').get_by_text('Sync failed',exact=True).wait_for()
  verify()
  click('Tickets')
  click('Read '+tid[:8])
  page.get_by_text('Fictional request').wait_for()
  click('Mark Resolved')
  verify()
  click('Dashboard')
  open_panel('Workspaces · Personal')
  page.get_by_label('New workspace name').fill('Test studio')
  click('Create workspace')
  page.get_by_text('Workspace created.',exact=False).wait_for()
  click('Switch workspace')
  page.get_by_text('Workspaces · Test studio',exact=False).wait_for()
  page.get_by_text('Test newsletter',exact=True).wait_for()
  verify()
  click('Studio')
  page.get_by_label('Editable draft').fill('Isolated draft')
  open_panel('Saved versions')
  page.get_by_label('Version name').fill('Draft review')
  click('Save version')
  page.get_by_text('Saved to Test studio.').wait_for()
  click('Integrations')
  open_panel('Latest Brevo report')
  page.get_by_text('Test newsletter',exact=True).wait_for()
  page.get_by_role('button',name='Enable daily HubSpot reports').wait_for()
  verify()
  connected=False
  click('Reload status')
  page.get_by_role('button',name='Enable daily Brevo reports').wait_for()
  page.locator('.daily .brevo-notice').wait_for()
  verify()
  click('View Brevo')
  page.get_by_role('button',name='Connect with Brevo').wait_for()
  page.locator('#provider .brevo-notice').wait_for()
  verify()
  click('Studio')
  page.get_by_label('Editable draft').fill('Temporary')
  click('Open');click('Confirm open')
  page.get_by_text('Opened Draft review',exact=False).wait_for()
  assert page.get_by_label('Editable draft').input_value()=='Isolated draft'
  open_panel('Workspaces · Test studio')
  verify()
  page.get_by_label('Choose workspace').select_option(value='')
  click('Switch workspace')
  click('Studio')
  assert page.get_by_label('Editable draft').input_value()==''
  assert 'Draft review' not in page.locator('body').text_content()
  verify()
  print(width,'workspace lifecycle passed')
  page.close()
 browser.close()
