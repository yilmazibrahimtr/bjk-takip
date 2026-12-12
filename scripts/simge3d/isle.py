import asyncio, base64, sys
from playwright.async_api import async_playwright
names = sys.argv[1].split(',')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':512,'height':512})
        pg.on('console', lambda m: print('LOG', m.text) if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: print('ERR', e))
        await pg.goto('http://localhost:8799/index.html'); await pg.wait_for_function('window.ready===true', timeout=30000)
        for n in names:
            d = await pg.evaluate(f"render('{n}')")
            open(f'/tmp/r3/out/{n}.png','wb').write(base64.b64decode(d.split(',')[1]))
            print('ok', n)
        await b.close()
asyncio.run(main())
