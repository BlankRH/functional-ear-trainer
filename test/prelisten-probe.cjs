const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
// With Playwright installed: node test/prelisten-probe.cjs
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const f=path.join(root,url.pathname==='/'?'index.html':url.pathname.slice(1));
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{if(!localStorage.getItem('ear-instrument'))localStorage.setItem('ear-instrument','sine')});
  const ready=async()=>{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>typeof fresh==='function')};
  await ready();
  assert.equal(await page.locator('#back').inputValue(),'memory');
  assert.equal(await page.locator('#prelistenTarget').isChecked(),false);
  assert.equal(await page.locator('#sustainTarget').count(),0);
  await page.locator('details').filter({has:page.locator('#prelistenTarget')}).locator('summary').click();
  assert.equal(await page.locator('#degreeChordQualityLabel').isVisible(),false);
  await page.locator('#target').selectOption('60');
  // Inspect the real scheduling functions without altering the question or playing sound.
  const inspect=()=>page.evaluate(()=>{
    const originals=[tone,chord,playStack],capture=(enabled,resolve=false)=>{
      const events=[];
      tone=(n,t,d,v,style=0)=>events.push({kind:'note',notes:[n],t,d,v,style});
      chord=(n,t,d,style,spread)=>events.push({kind:'progression',notes:n,t,d,style,spread});
      playStack=(n,t,d,v,style=0)=>events.push({kind:'stack',notes:n,t,d,v,style});
      const prior=$('prelistenTarget').checked;
      try{$('prelistenTarget').checked=enabled;schedule(q,10,resolve);return events}
      finally{[tone,chord,playStack]=originals;$('prelistenTarget').checked=prior}
    };
    return {off:capture(false),on:capture(true),resolved:capture(true,true),resolvedOff:capture(false,true),target:q.degreeChord?q.targetChord:[target]};
  });
  const verify=(r,kind)=>{
    const first=r.on[0],last=r.on.at(-1),baseline=r.off.at(-1);
    assert.equal(first.kind,kind);assert.equal(last.kind,kind);
    assert.deepEqual(first.notes,r.target);assert.deepEqual(last.notes,r.target);
    assert.equal(first.d,last.d);assert.equal(first.v,last.v);assert.equal(first.style,last.style);
    assert.ok(r.on[1].t-first.t-first.d>=.299);
    assert.equal(r.on.length,r.off.length+1);
    assert.deepEqual(last.notes,baseline.notes);
    assert.deepEqual(r.resolved,r.resolvedOff);
    assert.equal(r.off[0].t,10);
  };
  verify(await inspect(),'note');
  await page.locator('#prelistenTarget').check();
  await page.locator('#play').click();
  await page.waitForFunction(()=>nodes.length>0);
  assert.equal(await page.evaluate(()=>played),false);
  await page.waitForFunction(()=>played,{},{timeout:35000});
  await page.locator('#auto').check();
  await page.locator('#degrees button').first().click();
  await page.waitForFunction(()=>!answered&&nodes.length>0);
  await page.locator('#stop').click();
  assert.equal(await page.evaluate(()=>nodes.length),0);
  await page.locator('#auto').uncheck();
  await page.locator('#degreeType').selectOption('chord');
  await page.locator('#degreeChordRoot').selectOption('48');
  await page.locator('#degreeChordQuality').selectOption('maj7');
  assert.deepEqual(await page.evaluate(()=>pool()),[1,4]);
  verify(await inspect(),'stack');
  await page.locator('#langToggle').click();
  assert.equal(await page.locator('#prelistenLabel').innerText(),'Preview target chord first');
  await page.reload();
  assert.equal(await page.locator('#prelistenTarget').isChecked(),true);
  assert.equal(await page.locator('#degreeChordQuality').inputValue(),'maj7');
  assert.equal(await page.locator('#back').inputValue(),'memory');
  assert.equal(await page.evaluate(()=>nodes.length),0);
  // Retain activated fixed-quality choice but do not auto-enable new preview from old sustain.
  const migrated=await browser.newPage();
  migrated.on('pageerror',e=>errors.push(String(e)));
  await migrated.addInitScript(()=>{localStorage.setItem('ear-instrument','sine');localStorage.setItem('ear-preferences-v1',JSON.stringify({selects:{degreeType:'chord',back:'drone',sustainChord:'min7'},checks:{sustainTarget:true},chordRootVersion:2}))});
  await migrated.goto('http://127.0.0.1:'+server.address().port);
  assert.equal(await migrated.locator('#prelistenTarget').isChecked(),false);
  assert.equal(await migrated.locator('#degreeChordQuality').inputValue(),'min7');
  assert.equal(await migrated.locator('#back').inputValue(),'drone');
  await migrated.close();
  assert.deepEqual(errors,[]);
  console.log('PASS default no background, optional preview, identical opening/closing notes and chords, timing, resolution, actual playback, auto-next, stop, bilingual, saved and migrated preferences');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
