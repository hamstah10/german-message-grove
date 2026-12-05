"""Live security regression checks; run with a fresh Lovable auth session.

Run once with --owner after auth-session --self, then without --owner after
auth-session --create-test-user. Temporary state stays in /tmp/browser.
"""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

STATE = Path('/tmp/browser/admin-security')

async def main():
    STATE.mkdir(parents=True, exist_ok=True)
    owner = '--owner' in sys.argv
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto('http://localhost:8080/admin', wait_until='networkidle')
        # Use the actual authenticated browser client; never log the session.
        result = await page.evaluate('''async () => {
          const { supabase } = await import('/src/integrations/supabase/client.ts');
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Authenticated session required');
          const own = await supabase.rpc('has_role', {_user_id: user.id, _role: 'admin'});
          const claim = await supabase.rpc('claim_first_admin');
          if (own.error || claim.error) throw new Error('Role check failed');
          return {id: user.id, own: own.data, claim: claim.data};
        }''')
        assert result['own'] is owner, 'Existing owner only can have admin access'
        assert result['claim'] is owner, 'Compatibility call must not grant admin'
        if owner:
            STATE.joinpath('owner-id').write_text(result['id'])
            await page.get_by_role('navigation', name='Verwaltung').first.wait_for()
            await page.get_by_role('navigation', name='Verwaltung').first.screenshot(path=str(STATE / 'owner-menu.png'))
            print('PASS: existing owner still reaches administration')
        else:
            owner_id = STATE.joinpath('owner-id').read_text().strip()
            foreign = await page.evaluate('''async id => {
              const { supabase } = await import('/src/integrations/supabase/client.ts');
              const role = await supabase.rpc('has_role', {_user_id: id, _role: 'admin'});
              const orders = await supabase.from('orders').select('id').limit(1);
              const { data: { user } } = await supabase.auth.getUser();
              if (!user) throw new Error('Authenticated session required');
              const promotion = await supabase.from('user_roles').insert({user_id: user.id, role: 'admin'});
              const roles = await supabase.from('user_roles').select('role');
              return {role: role.data, error: Boolean(role.error),
                ordersDenied: Boolean(orders.error) || orders.data.length === 0,
                promotionDenied: Boolean(promotion.error),
                hasAdmin: roles.data?.some(r => r.role === 'admin') ?? false};
            }''', owner_id)
            assert foreign['role'] is False and not foreign['error'], 'Known foreign admin role must stay private'
            assert foreign['ordersDenied'], 'Non-owner must not read orders'
            assert foreign['promotionDenied'], 'Non-owner must not grant themselves admin'
            assert foreign['hasAdmin'] is False, 'Claim must not create an admin row'
            endpoints = await page.evaluate('''async () => {
              const { getAdminDashboard, setOfferPriceFn } = await import('/src/lib/admin.functions.ts');
              async function denied(call) {
                try { await call(); return false; }
                catch (error) { return error.message.includes('Forbidden'); }
              }
              return {
                dashboardDenied: await denied(() => getAdminDashboard()),
                priceDenied: await denied(() => setOfferPriceFn({data: {
                  offerId: '00000000-0000-0000-0000-000000000000', priceCents: 100
                }}))
              };
            }''')
            assert endpoints['dashboardDenied'], 'Server must deny dashboard reads independently of the page'
            assert endpoints['priceDenied'], 'Server must deny price changes before accessing any offer'
            await page.get_by_role('heading', name='Kein Zugriff').wait_for()
            await page.get_by_role('heading', name='Kein Zugriff').screenshot(path=str(STATE / 'access-denied.png'))
            print('PASS: no self-promotion, foreign-role disclosure or order access')
        await browser.close()

asyncio.run(main())