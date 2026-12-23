const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
// Run with Playwright installed: node test/sustain-probe.cjs
// Optionally set CHROME_PATH to an installed Chromium executable.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
 const f=path.join(dist,req.url==='/'?'index.html':req.url.slice(1));
 if(!f.startsWith(dist+'/')||!fs.existsSync(f)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{if(!localStorage.getItem('ear-instrument'))localStorage.setItem('ear-instrument','sine')});
 const ready=async()=>{await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>typeof fresh==='function')};
 await ready();
 assert.equal(await page.locator('#sustainTarget').isChecked(),false);
 await page.locator('details').filter({has:page.locator('#sustainTarget')}).locator('summary').click();
 assert.equal(await page.locator('#sustainVolumeLabel').isVisible(),false);
 await page.locator('#target').selectOption('60');
 await page.locator('#sustainTarget').check();
 assert.equal(await page.locator('#sustainVolumeLabel').isVisible(),true);
 assert.equal(await page.locator('#sustainChordLabel').isVisible(),false);
 await page.locator('#play').click();
 await page.waitForFunction(()=>sustainedTarget&&sustainedTarget.key==='60');
 await page.evaluate(()=>{window.savedVoice=sustainedTarget;window.sustainTime=ac.currentTime});
 await page.locator('#sustainVolume').fill('65');
 assert.equal(await page.locator('#sustainValue').innerText(),'65%');
 assert.equal(await page.evaluate(()=>window.savedVoice===sustainedTarget),true);
 await page.waitForFunction(()=>played===true,{},{timeout:25000});
 await page.locator('#auto').check();
 await page.locator('#degrees button').first().click();
 await page.waitForFunction(()=>!answered&&q&&sustainedTarget);
 assert.equal(await page.evaluate(()=>window.savedVoice===sustainedTarget),true);
 await page.locator('#auto').uncheck();
 await page.locator('#next').click();
 assert.equal(await page.evaluate(()=>window.savedVoice===sustainedTarget),true);
 await page.locator('#stop').click();
 assert.equal(await page.evaluate(()=>sustainedTarget===null),true);
 await page.locator('#degreeType').selectOption('chord');
 await page.locator('#degreeChordRoot').selectOption('48');
 await page.locator('#sustainChord').selectOption('major');
 assert.deepEqual(await page.evaluate(()=>pool()),[1,4,5]);
 const checks=await page.evaluate(()=>{const voices=[];for(let d of pool()){degree=d;voices.push(generate().targetChord)}return voices});
 assert.deepEqual(checks,[[48,52,55],[48,52,55],[48,52,55]]);
 await page.locator('#play').click();
 await page.waitForFunction(()=>sustainedTarget&&sustainedTarget.key==='48,52,55');
 await page.evaluate(()=>window.savedVoice=sustainedTarget);
 await page.locator('#next').click();
 assert.equal(await page.evaluate(()=>window.savedVoice===sustainedTarget),true);
 await page.locator('#sustainChord').selectOption('min7');
 assert.equal(await page.evaluate(()=>sustainedTarget===null),true);
 assert.deepEqual(await page.evaluate(()=>pool()),[2,3,6]);
 assert.deepEqual(await page.evaluate(()=>{let r=[];for(let d of pool()){degree=d;r.push(generate().targetChord)}return r}),[[48,51,55,58],[48,51,55,58],[48,51,55,58]]);
 await page.locator('#play').click();await page.waitForFunction(()=>sustainedTarget&&sustainedTarget.key==='48,51,55,58');
 await page.locator('#sustainTarget').uncheck();assert.equal(await page.evaluate(()=>sustainedTarget===null),true);
 await page.locator('#sustainTarget').check();
 await page.locator('#play').click();await page.waitForFunction(()=>sustainedTarget!==null);
 await page.locator('#bottomNav [data-page="ic"]').click();
 assert.equal(await page.evaluate(()=>sustainedTarget===null),true);
 await page.locator('#bottomNav [data-page="degree"]').click();
 await page.locator('#langToggle').click();
 assert.equal(await page.locator('#sustainLabel').innerText(),'Sustain target chord');
 await page.waitForTimeout(400);
 await ready();
 assert.equal(await page.locator('#sustainTarget').isChecked(),true);
 assert.equal(await page.locator('#sustainVolume').inputValue(),'65');
 assert.equal(await page.locator('#sustainChord').inputValue(),'min7');
 assert.equal(await page.evaluate(()=>sustainedTarget===null),true);
 await page.locator('details').filter({has:page.locator('#sustainTarget')}).locator('summary').click();
 await page.locator('#langToggle').click();
 await page.evaluate(()=>document.querySelector('#sustainVolumeLabel').scrollIntoView({block:'center'}));
 assert.deepEqual(errors,[]);
 console.log('PASS default off, conditional controls, real oscillator start, live volume, auto/manual next carry, stop, fixed major/min7 voicings, setting change, disabling, navigation, bilingual and restored preferences');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
