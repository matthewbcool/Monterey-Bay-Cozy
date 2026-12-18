import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out='artifacts/grove';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  for(const backend of ['WebGPU','WebGL 2']) {
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    await page.clock.setFixedTime(new Date('2026-10-24T20:00:00Z'));
    await page.route('https://api.weather.gov/**',r=>r.abort());
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!/net::ERR_|weather/i.test(m.text()))errors.push(m.text());});
    const capture=async name=>page.screenshot({path:out+'/'+backend+'-'+name+'.jpg',quality:85,timeout:60000});
    await page.goto((process.env.PREVIEW_URL??'http://127.0.0.1:5191/')+'?tab=avatars'+(backend==='WebGPU'?'':'&webgl'));
    await page.evaluate(async()=>{
      window.v=(await import(document.querySelector('script[type="module"][src*="/src/main.ts"]').src)).viewer;
      await v.started;
    });
    await page.click('#av-category-face');
    await page.click('[data-design="glasses"][data-value="round"]');
    await page.click('[data-design="freckles"][data-value="bold"]');
    await page.locator('[data-color="eyeColor"]').fill('#39716a');
    await page.click('#avatar-portrait');
    await page.click('#avatar-save');
    await capture('portrait');
    await page.click('#avatar-to-gym');
    await page.waitForFunction(()=>v.avatarWorkbench?.getSnapshot().gymReady,null,{timeout:120000});
    const state=await page.evaluate(()=>v.avatarWorkbench.getSnapshot());
    assert.equal(state.backend,backend);
    assert.equal(state.design.glasses,'round');
    assert.equal(state.design.eyeColor,'#39716a');
    assert.equal(state.design.freckles,'bold');
    for(const id of ['downtown','sanctuary']) {
      await page.click('#gym-menu > summary');
      await page.selectOption('#gym-destination',id);
      await page.waitForFunction(id=>v.avatarWorkbench.getSnapshot().destination===id,id);
      await page.waitForTimeout(2300);
      const before=await page.evaluate(()=>v.avatarWorkbench.getSnapshot().position);
      await capture(id);
      await page.keyboard.down('w');
      await page.waitForTimeout(800);
      await page.keyboard.up('w');
      const result=await page.evaluate(()=>{
        const w=v.avatarWorkbench, state=w.getSnapshot();
        return {at:state.destination,position:state.position,draws:w.renderer.info.render.drawCalls,
          triangles:w.renderer.info.render.triangles,levels:w.lod.inspect(w.gym.grove.root).reduce((a,o)=>{
            a[o.level]=(a[o.level]??0)+1;return a;
          },{})};
      });
      console.log(backend,id,result);
      assert.equal(result.at,id);
      assert.ok(result.draws>0 && result.triangles>0);
      assert.ok(result.levels.far>0);
      for(const overview of [true,false]) {
        await page.click('#gym-menu > summary');
        await page.click('#gym-overview');
        assert.equal(await page.evaluate(()=>v.avatarWorkbench.getSnapshot().overview),overview);
      }
      assert(Math.hypot(result.position[0]-before[0],result.position[2]-before[2])>.1);
    }
    await page.click('#tab-map');
    await page.waitForFunction(()=>v.mapStudy?.renderedFrames>0,null,{timeout:120000});
    for(const view of ['downtown','sanctuary']) {
      await page.click('[data-view="'+view+'"]');
      assert.match(await page.locator('.map-status').innerText(),/West extension/);
      await capture('map-'+view);
    }
    await page.click('#tab-objects');
    for(const id of ['california-poppy','california-quail']) {
      await page.selectOption('#object-select',id);
      await page.evaluate(()=>v.lod.ready());
      for(const level of ['near','mid','far']) {
        await page.evaluate(level=>{v.setLodMode(level);v.lod.update(v.camera,800,0,true);},level);
        await page.waitForTimeout(150);
        await capture(id+'-'+level);
      }
    }
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(backend,'passed');
  }
} finally { await browser.close(); }
